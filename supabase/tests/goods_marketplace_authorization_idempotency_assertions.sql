-- Additional buyer/seller authorization and idempotency checks.
-- Runs only against the disposable PostgreSQL fixture in CI; no real wallet
-- accounts or production Supabase credentials are involved.
DO $$
DECLARE
  v_buyer uuid := gen_random_uuid();
  v_seller uuid := gen_random_uuid();
  v_listing uuid := gen_random_uuid();
  v_order uuid;
  v_result jsonb;
  v_before_balance numeric;
  v_after_balance numeric;
  v_hold_count integer;
  v_payment_count integer;
  v_failed_attempts integer;
BEGIN
  INSERT INTO auth.users(id,created_at) VALUES
    (v_buyer,now()-interval '3 days'),
    (v_seller,now()-interval '3 days');
  INSERT INTO public.profiles(user_id,risk_score,wallet_balance,balance_withdrawable)
  VALUES (v_buyer,0,500,500),(v_seller,0,0,0);
  INSERT INTO public.user_secrets(user_id,transaction_pin_hash)
  VALUES(v_buyer,extensions.crypt('2468',extensions.gen_salt('bf')));
  INSERT INTO public.goods_listings(
    id,seller_id,title,description,category,condition,price,currency,quantity,
    location_text,accepts_pickup,offers_delivery,status,moderation_status
  ) VALUES (
    v_listing,v_seller,'Idempotency test item','Disposable CI item','Home',
    'new',40,'NC',3,'Abuja, FCT',true,true,'active','approved'
  );

  -- A seller must not buy their own listing.
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_seller::text,true);
  BEGIN
    PERFORM public.create_goods_order(v_listing,1,'pickup',NULL);
    RAISE EXCEPTION 'Seller unexpectedly purchased their own listing';
  EXCEPTION WHEN invalid_parameter_value THEN
    NULL;
  END;

  -- Delivery orders must provide a usable address before stock is reserved.
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_buyer::text,true);
  BEGIN
    PERFORM public.create_goods_order(v_listing,1,'delivery',NULL);
    RAISE EXCEPTION 'Delivery order unexpectedly accepted without an address';
  EXCEPTION WHEN invalid_parameter_value THEN
    NULL;
  END;

  -- Create the order as the buyer, then verify wrong PIN attempts are counted.
  v_result := public.create_goods_order(v_listing,1,'pickup','CI idempotency test');
  v_order := (v_result->>'order_id')::uuid;
  v_result := public.fund_goods_order(v_order,'0000');
  IF COALESCE((v_result->>'success')::boolean,true) IS NOT FALSE
     OR v_result->>'error' <> 'Incorrect PIN' THEN
    RAISE EXCEPTION 'Incorrect transaction PIN was not rejected: %',v_result;
  END IF;
  SELECT failed_attempts INTO v_failed_attempts
  FROM public.withdrawal_pin_attempts WHERE user_id=v_buyer;
  IF v_failed_attempts <> 1 THEN
    RAISE EXCEPTION 'Incorrect PIN attempt was not counted';
  END IF;

  -- A buyer cannot invoke seller-only order acceptance.
  BEGIN
    PERFORM public.accept_goods_order(v_order);
    RAISE EXCEPTION 'Buyer unexpectedly accepted their own purchase';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;

  v_result := public.fund_goods_order(v_order,'2468');
  IF COALESCE((v_result->>'success')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Valid PIN could not fund the test order: %',v_result;
  END IF;
  SELECT count(*) INTO v_hold_count
  FROM private.goods_order_escrow_holds WHERE order_id=v_order;
  IF v_hold_count <> 1 THEN RAISE EXCEPTION 'Expected exactly one private escrow hold'; END IF;

  -- Repeated funding is idempotent and must not create a second debit/hold.
  v_result := public.fund_goods_order(v_order,'2468');
  IF COALESCE((v_result->>'already_funded')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Repeated funding did not return already_funded: %',v_result;
  END IF;
  SELECT count(*) INTO v_hold_count
  FROM private.goods_order_escrow_holds WHERE order_id=v_order;
  IF v_hold_count <> 1 THEN RAISE EXCEPTION 'Repeated funding created another escrow hold'; END IF;
  SELECT count(*) INTO v_hold_count
  FROM public.wallet_transactions
  WHERE safepay_id=(SELECT safepay_id FROM private.goods_order_escrow_holds WHERE order_id=v_order)
    AND kind='escrow_hold';
  IF v_hold_count <> 1 THEN RAISE EXCEPTION 'Repeated funding created another NC debit ledger entry'; END IF;

  -- A buyer cannot dispatch or mark delivery; the seller owns those transitions.
  BEGIN
    PERFORM public.dispatch_goods_order(v_order,'CI carrier','CI-TRACK','{}'::jsonb);
    RAISE EXCEPTION 'Buyer unexpectedly dispatched the order';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_seller::text,true);
  PERFORM public.accept_goods_order(v_order);
  PERFORM public.dispatch_goods_order(v_order,'CI carrier','CI-TRACK','{"ci":true}'::jsonb);
  PERFORM public.mark_goods_order_delivered(v_order,'{"ci":true}'::jsonb);

  -- Receipt confirmation is buyer-only and repeated confirmation must not pay twice.
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_buyer::text,true);
  SELECT wallet_balance INTO v_before_balance FROM public.profiles WHERE user_id=v_seller;
  v_result := public.confirm_goods_order_receipt(v_order,'{"ci":"first"}'::jsonb);
  IF v_result->>'status' <> 'completed' THEN
    RAISE EXCEPTION 'Buyer receipt confirmation failed: %',v_result;
  END IF;
  v_result := public.confirm_goods_order_receipt(v_order,'{"ci":"repeat"}'::jsonb);
  IF COALESCE((v_result->>'already_released')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Repeated receipt confirmation was not treated as idempotent: %',v_result;
  END IF;
  SELECT wallet_balance INTO v_after_balance FROM public.profiles WHERE user_id=v_seller;
  IF v_after_balance-v_before_balance <> 40 THEN
    RAISE EXCEPTION 'Repeated receipt confirmation changed seller balance more than once';
  END IF;
  SELECT count(*) INTO v_payment_count
  FROM public.wallet_transactions
  WHERE user_id=v_seller AND kind='payment_received'
    AND metadata->>'goods_order_id'=v_order::text;
  IF v_payment_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one seller payment ledger entry, got %',v_payment_count;
  END IF;
END;
$$;
