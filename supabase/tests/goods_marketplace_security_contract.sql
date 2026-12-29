-- Run after applying the goods migrations to a disposable test database.
-- These assertions validate grants/RLS/function exposure; lifecycle integration
-- tests with authenticated users and seeded wallets are listed in the PR docs.
DO $$
DECLARE
  v_table text;
  v_signature text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'public.goods_listings',
    'public.goods_orders',
    'public.goods_order_items',
    'public.goods_deliveries',
    'public.goods_disputes',
    'private.goods_order_escrow_holds'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c
      WHERE c.oid=to_regclass(v_table) AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RLS is not enabled on %',v_table;
    END IF;
  END LOOP;

  IF to_regprocedure('public.create_goods_order(uuid,integer,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy four-argument goods order RPC must be removed';
  END IF;

  FOREACH v_signature IN ARRAY ARRAY[
    'public.get_goods_moderation_queue()',
    'public.update_goods_listing(uuid,text,text,text,text,numeric,integer,text,text[],boolean,boolean)',
    'public.moderate_goods_listing(uuid,text,text)',
    'public.create_goods_order(uuid,integer,text,text,text)',
    'public.fund_goods_order(uuid,text)',
    'public.cancel_unpaid_goods_order(uuid)',
    'public.accept_goods_order(uuid)',
    'public.dispatch_goods_order(uuid,text,text,jsonb)',
    'public.mark_goods_order_delivered(uuid,jsonb)',
    'public.confirm_goods_order_receipt(uuid,jsonb)',
    'public.open_goods_dispute(uuid,text,text,jsonb)',
    'public.admin_resolve_goods_dispute(uuid,text,text)'
  ] LOOP
    IF to_regprocedure(v_signature) IS NULL THEN
      RAISE EXCEPTION 'Required goods RPC is missing: %',v_signature;
    END IF;
    IF NOT has_function_privilege('authenticated',to_regprocedure(v_signature),'EXECUTE') THEN
      RAISE EXCEPTION 'authenticated cannot execute %',v_signature;
    END IF;
    IF has_function_privilege('anon',to_regprocedure(v_signature),'EXECUTE') THEN
      RAISE EXCEPTION 'anon can execute privileged goods RPC %',v_signature;
    END IF;
    IF NOT (
      SELECT p.prosecdef
      FROM pg_proc p WHERE p.oid=to_regprocedure(v_signature)
    ) THEN
      RAISE EXCEPTION 'Goods RPC must be SECURITY DEFINER: %',v_signature;
    END IF;
  END LOOP;

  IF has_table_privilege('anon','public.goods_orders','SELECT')
     OR has_table_privilege('anon','public.goods_disputes','SELECT')
     OR has_table_privilege('authenticated','public.goods_orders','INSERT')
     OR has_table_privilege('authenticated','public.goods_orders','UPDATE')
     OR has_table_privilege('authenticated','public.goods_orders','DELETE')
     OR has_table_privilege('authenticated','public.goods_deliveries','INSERT')
     OR has_table_privilege('authenticated','public.goods_deliveries','UPDATE')
     OR has_table_privilege('authenticated','public.goods_disputes','INSERT')
     OR has_table_privilege('authenticated','public.goods_disputes','UPDATE')
     OR has_table_privilege('authenticated','public.goods_listings','UPDATE')
     OR has_table_privilege('authenticated','private.goods_order_escrow_holds','SELECT')
     OR has_table_privilege('authenticated','private.goods_order_escrow_holds','INSERT')
     OR has_table_privilege('authenticated','private.goods_order_escrow_holds','UPDATE') THEN
    RAISE EXCEPTION 'Goods order/dispute/escrow table privileges are too broad';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_class c ON c.oid=t.tgrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='safepay_transactions'
      AND t.tgname='guard_goods_safepay_lifecycle' AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'Generic SafePay lifecycle guard trigger is missing';
  END IF;

  IF NOT (
    SELECT p.prosecdef FROM pg_proc p
    WHERE p.oid=to_regprocedure('private.guard_goods_safepay_lifecycle()')
  ) THEN
    RAISE EXCEPTION 'Goods SafePay guard must be SECURITY DEFINER';
  END IF;
  IF has_function_privilege('authenticated','private.guard_goods_safepay_lifecycle()','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated users must not call the private SafePay trigger function';
  END IF;
  IF has_table_privilege('service_role','private.goods_order_escrow_holds','SELECT')
     OR has_table_privilege('service_role','private.goods_order_escrow_holds','INSERT')
     OR has_table_privilege('service_role','private.goods_order_escrow_holds','UPDATE') THEN
    RAISE EXCEPTION 'service_role has direct access to the private goods escrow ledger';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.goods_listings'::regclass
      AND conname='goods_listings_currency_check'
      AND pg_get_constraintdef(oid) LIKE '%NC%'
  ) THEN
    RAISE EXCEPTION 'Goods listings are not constrained to NC';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.goods_orders'::regclass
      AND conname='goods_orders_currency_check'
      AND pg_get_constraintdef(oid) LIKE '%NC%'
  ) THEN
    RAISE EXCEPTION 'Goods orders are not constrained to NC';
  END IF;
END;
$$;


-- SafePay transaction PIN verification must call pgcrypto from the schema
-- used by the active Supabase project. A SECURITY DEFINER function with an
-- empty search_path must schema-qualify this dependency.
DO $$
DECLARE
  v_definition text;
BEGIN
  IF to_regprocedure('extensions.crypt(text,text)') IS NULL THEN
    RAISE EXCEPTION 'Expected pgcrypto extensions.crypt(text,text) is missing';
  END IF;
  SELECT pg_get_functiondef(to_regprocedure('public.fund_goods_order(uuid,text)'))
  INTO v_definition;
  IF position('extensions.crypt(p_pin,v_pin_hash)' IN v_definition) = 0
     OR position('public.crypt' IN v_definition) > 0 THEN
    RAISE EXCEPTION 'Goods PIN verification does not use extensions.crypt';
  END IF;
END;
$$;


DO $$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef(to_regprocedure('public.get_goods_moderation_queue()'))
  INTO v_definition;
  IF position('public.is_admin_user()' IN v_definition) = 0
     OR position('auth.uid()' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Goods moderation queue is missing its server-side admin and auth checks';
  END IF;
  SELECT pg_get_functiondef(to_regprocedure('public.update_goods_listing(uuid,text,text,text,text,numeric,integer,text,text[],boolean,boolean)'))
  INTO v_definition;
  IF position('moderation_status=''rejected''' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Rejected seller listings cannot be corrected and resubmitted';
  END IF;
END;
$$;
