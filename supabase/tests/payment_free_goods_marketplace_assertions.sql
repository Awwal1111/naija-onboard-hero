DO $$
BEGIN
 IF to_regclass('public.goods_listings') IS NULL OR to_regclass('public.goods_orders') IS NULL
    OR to_regclass('public.goods_order_items') IS NULL OR to_regclass('public.goods_deliveries') IS NULL
    OR to_regclass('public.goods_disputes') IS NULL THEN
  RAISE EXCEPTION 'Payment-free marketplace tables missing';
 END IF;
 IF to_regprocedure('public.create_goods_order(uuid,integer,text,text,text)') IS NULL
    OR to_regprocedure('public.goods_order_action(uuid,text,text,text)') IS NULL
    OR to_regprocedure('public.open_goods_dispute(uuid,text,text)') IS NULL
    OR to_regprocedure('public.moderate_goods_listing(uuid,text,text)') IS NULL
    OR to_regprocedure('public.get_goods_dispute_queue()') IS NULL
    OR to_regprocedure('public.admin_update_goods_dispute(uuid,text,text)') IS NULL THEN
  RAISE EXCEPTION 'Payment-free marketplace RPCs missing';
 END IF;
 IF EXISTS (SELECT 1 FROM information_schema.columns
   WHERE table_schema='public' AND table_name='goods_orders'
     AND column_name IN ('total_amount','currency','safepay_id','payment_expires_at')) THEN
  RAISE EXCEPTION 'Payment fields must not exist in payment-free goods orders';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='goods_listings' AND policyname='goods_listings_public_or_owner') THEN
  RAISE EXCEPTION 'Public listing policy missing';
 END IF;
 IF has_table_privilege('anon','public.goods_orders','SELECT') THEN
  RAISE EXCEPTION 'Anonymous users must not read order records';
 END IF;
 IF has_table_privilege('authenticated','public.goods_orders','INSERT') THEN
  RAISE EXCEPTION 'Clients must not directly insert orders';
 END IF;
END $$;
