-- End-to-end lifecycle assertions against disposable SafePay stubs.
DO $$
DECLARE
  v_buyer uuid := gen_random_uuid();
  v_seller uuid := gen_random_uuid();
  v_admin uuid := gen_random_uuid();
  v_listing uuid := gen_random_uuid();
  v_reject_listing uuid := gen_random_uuid();
  v_cancel_listing uuid := gen_random_uuid();
  v_order uuid;
  v_dispute_order uuid;
  v_dispute uuid;
  v_safepay uuid;
  v_result jsonb;
  v_count integer;
BEGIN
  INSERT INTO auth.users(id,created_at) VALUES
    (v_buyer,now()-interval '3 days'),
    (v_seller,now()-interval '3 days'),
    (v_admin,now()-interval '3 days');
  INSERT INTO public.profiles(user_id,risk_score,wallet_balance,balance_withdrawable)
  VALUES (v_buyer,0,1000,1000),(v_seller,0,0,0),(v_admin,0,0,0);
  INSERT INTO public.user_secrets(user_id,transaction_pin_hash)
  VALUES(v_buyer,extensions.crypt('1234',extensions.gen_salt('bf')));

  INSERT INTO public.goods_listings(
    id,seller_id,title,description,category,condition,price,currency,quantity,
    location_text,accepts_pickup,offers_delivery,status,moderation_status
  ) VALUES (
    v_listing,v_seller,'Test phone','A test phone in working condition','Electronics',
    'used',25,'NC',10,'Kontagora, Niger',true,true,'active','approved'
  );

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_buyer::text,true);
  v_result := public.create_goods_order(v_listing,2,'pickup','CI lifecycle test');
  v_order := (v_result->>'order_id')::uuid;
  IF v_result->>'status' <> 'awaiting_payment' THEN
    RAISE EXCEPTION 'Goods order creation did not return awaiting_payment';
  END IF;
  IF (SELECT quantity FROM public.goods_listings WHERE id=v_listing) <> 8 THEN
    RAISE EXCEPTION 'Goods stock was not reserved at order creation';
  END IF;

  v_result := public.fund_goods_order(v_order,'1234');
  IF COALESCE((v_result->>'success')::boolean,false) IS NOT TRUE
     OR v_result->>'status' <> 'paid' THEN
    RAISE EXCEPTION 'Goods NC funding failed: %',v_result;
  END IF;
  SELECT safepay_id INTO v_safepay
  FROM private.goods_order_escrow_holds WHERE order_id=v_order;
  IF v_safepay IS NULL OR NOT EXISTS (
    SELECT 1 FROM private.goods_order_escrow_holds
    WHERE order_id=v_order AND state='held' AND amount=50 AND currency='NC'
  ) THEN
    RAISE EXCEPTION 'Private NC escrow hold was not created for the order';
  END IF;

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_seller::text,true);
  PERFORM public.accept_goods_order(v_order);
  PERFORM public.dispatch_goods_order(v_order,'Test carrier','TRACK-001','{"dispatch":"test"}'::jsonb);
  PERFORM public.mark_goods_order_delivered(v_order,'{"delivered":"test"}'::jsonb);

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_buyer::text,true);
  PERFORM public.confirm_goods_order_receipt(v_order,'{"received":"test"}'::jsonb);
  IF (SELECT status FROM public.goods_orders WHERE id=v_order) <> 'completed'
     OR (SELECT state FROM private.goods_order_escrow_holds WHERE order_id=v_order) <> 'released'
     OR (SELECT escrow_hold FROM public.user_wallets WHERE user_id=v_buyer) <> 0
     OR (SELECT wallet_balance FROM public.profiles WHERE user_id=v_seller) <> 50 THEN
    RAISE EXCEPTION 'Goods receipt did not complete the NC settlement lifecycle';
  END IF;

  -- Open a second order and verify dispute resolution refunds the buyer.
  v_result := public.create_goods_order(v_listing,1,'delivery',NULL,'Test delivery address, Kontagora, Niger State');
  v_dispute_order := (v_result->>'order_id')::uuid;
  IF (SELECT delivery_address FROM public.goods_orders WHERE id=v_dispute_order) <> 'Test delivery address, Kontagora, Niger State' THEN
    RAISE EXCEPTION 'Delivery address was not stored on the buyer/seller order record';
  END IF;
  v_result := public.fund_goods_order(v_dispute_order,'1234');
  IF COALESCE((v_result->>'success')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Second goods order funding failed: %',v_result;
  END IF;
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_seller::text,true);
  PERFORM public.accept_goods_order(v_dispute_order);
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_buyer::text,true);
  v_result := public.open_goods_dispute(v_dispute_order,'Item not as described','The item differs from the approved listing description.', '[]'::jsonb);
  v_dispute := (v_result->>'dispute_id')::uuid;
  IF v_dispute IS NULL OR (SELECT state FROM private.goods_order_escrow_holds WHERE order_id=v_dispute_order) <> 'disputed' THEN
    RAISE EXCEPTION 'Goods dispute did not freeze the private escrow hold';
  END IF;

  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM pg_catalog.set_config('app.test_admin','true',true);
  PERFORM public.admin_resolve_goods_dispute(v_dispute,'refund_to_buyer','Disposable CI refund test');
  IF (SELECT status FROM public.goods_orders WHERE id=v_dispute_order) <> 'refunded'
     OR (SELECT state FROM private.goods_order_escrow_holds WHERE order_id=v_dispute_order) <> 'refunded'
     OR (SELECT escrow_hold FROM public.user_wallets WHERE user_id=v_buyer) <> 0
     OR (SELECT wallet_balance FROM public.profiles WHERE user_id=v_buyer) <> 950 THEN
    RAISE EXCEPTION 'Goods dispute refund did not restore the buyer NC balance';
  END IF;

  -- Verify rejected listings can be corrected and returned to moderation.
  INSERT INTO public.goods_listings(
    id,seller_id,title,description,category,condition,price,currency,quantity,
    location_text,accepts_pickup,offers_delivery,status,moderation_status
  ) VALUES (
    v_reject_listing,v_seller,'Rejected item','A product that needs correction','Home',
    'new',10,'NC',1,'Kontagora, Niger',true,false,'draft','pending'
  );
  PERFORM public.moderate_goods_listing(v_reject_listing,'reject','Please correct the listing description.');
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_seller::text,true);
  PERFORM public.update_goods_listing(
    v_reject_listing,'Corrected item','A corrected description for the product','Home',
    'new',10,1,'Kontagora, Niger',ARRAY[]::text[],true,false
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.goods_listings
    WHERE id=v_reject_listing AND status='draft' AND moderation_status='pending'
  ) THEN
    RAISE EXCEPTION 'Rejected goods listing could not be resubmitted';
  END IF;

  -- An admin can read the queue; a regular seller cannot.
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM pg_catalog.set_config('app.test_admin','true',true);
  SELECT count(*) INTO v_count FROM public.get_goods_moderation_queue()
  WHERE id=v_reject_listing;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Admin moderation queue did not return the resubmitted listing'; END IF;
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_seller::text,true);
  PERFORM pg_catalog.set_config('app.test_admin','false',true);
  BEGIN
    PERFORM * FROM public.get_goods_moderation_queue();
    RAISE EXCEPTION 'Non-admin unexpectedly read the goods moderation queue';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  -- Generic SafePay status updates are blocked for goods-linked transactions.
  PERFORM pg_catalog.set_config('app.goods_order_workflow','off',true);
  BEGIN
    UPDATE public.safepay_transactions SET status='cancelled' WHERE id=v_safepay;
    RAISE EXCEPTION 'Generic SafePay update unexpectedly changed a goods transaction';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  -- Unpaid order cancellation restores reserved stock.
  INSERT INTO public.goods_listings(
    id,seller_id,title,description,category,condition,price,currency,quantity,
    location_text,accepts_pickup,offers_delivery,status,moderation_status
  ) VALUES (
    v_cancel_listing,v_seller,'Cancel test item','An item used to test unpaid cancellation','Home',
    'new',5,'NC',2,'Kontagora, Niger',true,false,'active','approved'
  );
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',v_buyer::text,true);
  v_result := public.create_goods_order(v_cancel_listing,1,'pickup',NULL);
  v_order := (v_result->>'order_id')::uuid;
  PERFORM public.cancel_unpaid_goods_order(v_order);
  IF (SELECT quantity FROM public.goods_listings WHERE id=v_cancel_listing) <> 2
     OR (SELECT status FROM public.goods_orders WHERE id=v_order) <> 'cancelled' THEN
    RAISE EXCEPTION 'Unpaid goods order cancellation did not restore stock';
  END IF;
END;
$$;
