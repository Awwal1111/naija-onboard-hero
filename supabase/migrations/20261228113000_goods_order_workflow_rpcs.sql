-- Trusted physical-goods order lifecycle.
-- Additive only. This migration is a PR artifact; do not apply to production
-- until reviewed and exercised in a non-production Supabase project.
-- NC only. USDT is not a goods payment option.
BEGIN;

CREATE OR REPLACE FUNCTION public.create_goods_order(
  p_listing_id uuid,
  p_quantity integer,
  p_fulfilment_method text,
  p_buyer_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_listing public.goods_listings%ROWTYPE;
  v_order_id uuid;
  v_total numeric(24,8);
  v_delivery_method text;
BEGIN
  IF v_buyer IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 1000 THEN
    RAISE EXCEPTION 'Invalid quantity' USING ERRCODE='22023';
  END IF;
  IF p_fulfilment_method NOT IN ('pickup','delivery') THEN
    RAISE EXCEPTION 'Invalid fulfilment method' USING ERRCODE='22023';
  END IF;
  IF p_buyer_note IS NOT NULL AND char_length(p_buyer_note) > 2000 THEN
    RAISE EXCEPTION 'Buyer note is too long' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_listing
  FROM public.goods_listings
  WHERE id=p_listing_id
  FOR UPDATE;
  IF NOT FOUND OR v_listing.status <> 'active'
     OR v_listing.moderation_status <> 'approved' THEN
    RAISE EXCEPTION 'Listing is not available' USING ERRCODE='P0002';
  END IF;
  IF v_listing.seller_id=v_buyer THEN
    RAISE EXCEPTION 'You cannot order your own listing' USING ERRCODE='22023';
  END IF;
  IF v_listing.quantity < p_quantity THEN
    RAISE EXCEPTION 'Not enough stock available' USING ERRCODE='23514';
  END IF;
  IF p_fulfilment_method='pickup' AND NOT v_listing.accepts_pickup THEN
    RAISE EXCEPTION 'Pickup is not available for this listing' USING ERRCODE='23514';
  END IF;
  IF p_fulfilment_method='delivery' AND NOT v_listing.offers_delivery THEN
    RAISE EXCEPTION 'Delivery is not available for this listing' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=v_buyer) THEN
    RAISE EXCEPTION 'Complete your profile before ordering' USING ERRCODE='23514';
  END IF;

  v_total := v_listing.price * p_quantity;
  IF v_total > 100000000 OR v_total <> trunc(v_total) THEN
    RAISE EXCEPTION 'Order total must be a valid whole-unit NC amount' USING ERRCODE='22003';
  END IF;
  v_delivery_method := CASE WHEN p_fulfilment_method='pickup' THEN 'pickup' ELSE 'seller_delivery' END;

  INSERT INTO public.goods_orders(
    buyer_id,seller_id,status,currency,subtotal,delivery_fee,total_amount,
    fulfilment_method,buyer_note
  ) VALUES (
    v_buyer,v_listing.seller_id,'awaiting_payment','NC',v_total,0,v_total,
    p_fulfilment_method,NULLIF(btrim(p_buyer_note),'')
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.goods_order_items(
    order_id,listing_id,title_snapshot,condition_snapshot,unit_price,
    quantity,line_total,currency_snapshot
  ) VALUES (
    v_order_id,v_listing.id,v_listing.title,v_listing.condition,
    v_listing.price,p_quantity,v_total,'NC'
  );

  INSERT INTO public.goods_deliveries(order_id,method)
  VALUES(v_order_id,v_delivery_method);

  UPDATE public.goods_listings
  SET quantity=quantity-p_quantity,
      status=CASE WHEN quantity-p_quantity=0 THEN 'sold' ELSE status END,
      updated_at=now()
  WHERE id=v_listing.id;

  RETURN jsonb_build_object(
    'success',true,'order_id',v_order_id,'currency','NC',
    'total_amount',v_total,'status','awaiting_payment'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.fund_goods_order(p_order_id uuid,p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_funding jsonb;
  v_safepay_id uuid;
  v_funding_wallet_tx_id uuid;
  v_pin_hash text;
  v_attempts public.withdrawal_pin_attempts%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_created_at timestamptz;
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4}
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.buyer_id IS DISTINCT FROM v_buyer THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status='paid' THEN
    RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','paid','already_funded',true);
  END IF;
  IF v_order.status <> 'awaiting_payment' THEN
    RAISE EXCEPTION 'Order is not awaiting payment' USING ERRCODE='23514';
  END IF;
  IF v_order.payment_expires_at <= now() THEN
    RAISE EXCEPTION 'Order payment window expired; cancel the unpaid order to return stock' USING ERRCODE='23514';
  END IF;
  IF v_order.currency <> 'NC' OR v_order.total_amount <> trunc(v_order.total_amount)
     OR v_order.total_amount > 100000000 THEN
    RAISE EXCEPTION 'Invalid NC order amount' USING ERRCODE='23514';
  END IF;

  -- Preserve SafePay's existing PIN throttling and account-risk checks.
  INSERT INTO public.withdrawal_pin_attempts(user_id)
  VALUES(v_buyer) ON CONFLICT(user_id) DO NOTHING;
  SELECT * INTO v_attempts FROM public.withdrawal_pin_attempts
  WHERE user_id=v_buyer FOR UPDATE;
  IF v_attempts.locked_until > now() THEN
    RETURN jsonb_build_object('success',false,'error','Too many incorrect PIN attempts. Try again in 15 minutes.');
  END IF;
  IF v_attempts.locked_until IS NOT NULL AND v_attempts.locked_until <= now() THEN
    UPDATE public.withdrawal_pin_attempts SET failed_attempts=0,locked_until=NULL,updated_at=now()
    WHERE user_id=v_buyer;
  END IF;
  SELECT transaction_pin_hash INTO v_pin_hash
  FROM public.user_secrets WHERE user_id=v_buyer;
  IF v_pin_hash IS NULL OR v_pin_hash='' THEN
    RETURN jsonb_build_object('success',false,'error','Set up your transaction PIN in Settings first');
  END IF;
  IF public.crypt(p_pin,v_pin_hash) <> v_pin_hash THEN
    UPDATE public.withdrawal_pin_attempts
    SET failed_attempts=failed_attempts+1,
        locked_until=CASE WHEN failed_attempts+1 >= 5 THEN now()+interval '15 minutes' ELSE NULL END,
        updated_at=now()
    WHERE user_id=v_buyer;
    RETURN jsonb_build_object('success',false,'error','Incorrect PIN');
  END IF;
  SELECT p.* INTO v_profile
  FROM public.profiles p
  JOIN auth.users u ON u.id=p.user_id
  WHERE p.user_id=v_buyer AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
  FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'Your account is unavailable' USING ERRCODE='23514'; END IF;
  SELECT created_at INTO v_created_at FROM auth.users WHERE id=v_buyer;
  IF v_created_at > now()-interval '24 hours' THEN
    RAISE EXCEPTION 'Payments are available after your account is at least 24 hours old' USING ERRCODE='23514';
  END IF;
  IF COALESCE(v_profile.risk_score,0)>20 THEN
    RAISE EXCEPTION 'Payments are temporarily restricted while we review account security' USING ERRCODE='23514';
  END IF;

  v_funding := public.propose_safepay(v_buyer,v_order.seller_id,v_order.total_amount::integer);
  IF COALESCE((v_funding->>'success')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION '%',COALESCE(v_funding->>'error','NC funding failed') USING ERRCODE='23514';
  END IF;
  v_safepay_id := (v_funding->>'safepay_id')::uuid;

  SELECT id INTO v_funding_wallet_tx_id
  FROM public.wallet_transactions
  WHERE safepay_id=v_safepay_id AND user_id=v_buyer AND kind='escrow_hold'
  ORDER BY created_at DESC LIMIT 1;
  IF v_funding_wallet_tx_id IS NULL THEN
    RAISE EXCEPTION 'NC funding ledger record missing; manual review required' USING ERRCODE='23514';
  END IF;
  UPDATE public.wallet_transactions
  SET currency='NC',reference='Goods order NC funds locked',
      metadata=COALESCE(metadata,'{}'::jsonb) || jsonb_build_object('goods_order_id',p_order_id,'currency','NC')
  WHERE id=v_funding_wallet_tx_id;

  INSERT INTO private.goods_order_escrow_holds(
    order_id,safepay_id,buyer_id,seller_id,amount,remaining_amount,currency,state
  ) VALUES (
    p_order_id,v_safepay_id,v_buyer,v_order.seller_id,
    v_order.total_amount,v_order.total_amount,'NC','held'
  );

  UPDATE public.withdrawal_pin_attempts
  SET failed_attempts=0,locked_until=NULL,updated_at=now()
  WHERE user_id=v_buyer;
  UPDATE public.goods_orders SET status='paid',updated_at=now() WHERE id=p_order_id;
  RETURN jsonb_build_object(
    'success',true,'order_id',p_order_id,'safepay_id',v_safepay_id,
    'amount',v_order.total_amount,'currency','NC','status','paid'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_unpaid_goods_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $
DECLARE
  v_actor uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_item public.goods_order_items%ROWTYPE;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.buyer_id IS DISTINCT FROM v_actor THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status <> 'awaiting_payment' THEN
    RAISE EXCEPTION 'Only unpaid orders can be cancelled here' USING ERRCODE='23514';
  END IF;
  SELECT * INTO v_item FROM public.goods_order_items WHERE order_id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order item snapshot is missing' USING ERRCODE='23514'; END IF;
  UPDATE public.goods_listings
  SET quantity=quantity+v_item.quantity,
      status=CASE WHEN moderation_status='approved' AND status='sold' THEN 'active' ELSE status END,
      updated_at=now()
  WHERE id=v_item.listing_id;
  UPDATE public.goods_orders
  SET status='cancelled',cancelled_at=now(),updated_at=now()
  WHERE id=p_order_id;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','cancelled','stock_restored',true);
END;
$;

CREATE OR REPLACE FUNCTION public.accept_goods_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_hold private.goods_order_escrow_holds%ROWTYPE;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.seller_id IS DISTINCT FROM v_actor OR v_order.status<>'paid' THEN
    RAISE EXCEPTION 'Paid order not found or not actionable' USING ERRCODE='P0002';
  END IF;
  SELECT * INTO v_hold FROM private.goods_order_escrow_holds
  WHERE order_id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_hold.state<>'held' OR v_hold.currency<>'NC'
     OR v_hold.amount<>v_order.total_amount OR v_hold.remaining_amount<>v_order.total_amount THEN
    RAISE EXCEPTION 'NC escrow hold is missing or does not match the order' USING ERRCODE='23514';
  END IF;
  PERFORM pg_catalog.set_config('app.goods_order_workflow','on',true);
  PERFORM public.accept_safepay(v_hold.safepay_id);
  UPDATE public.goods_orders
  SET status='accepted',accepted_at=now(),updated_at=now()
  WHERE id=p_order_id;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','accepted');
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_goods_order(
  p_order_id uuid,
  p_carrier text DEFAULT NULL,
  p_tracking_reference text DEFAULT NULL,
  p_evidence jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF jsonb_typeof(COALESCE(p_evidence,'{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'Dispatch evidence must be an object' USING ERRCODE='22023';
  END IF;
  IF COALESCE(char_length(p_carrier),0)>100 OR COALESCE(char_length(p_tracking_reference),0)>160 THEN
    RAISE EXCEPTION 'Delivery reference is too long' USING ERRCODE='22023';
  END IF;

  UPDATE public.goods_deliveries d
  SET status='dispatched',carrier=NULLIF(btrim(p_carrier), ''),
      tracking_reference=NULLIF(btrim(p_tracking_reference), ''),
      dispatch_evidence=p_evidence,dispatched_by=v_actor,
      dispatched_at=now(),updated_at=now()
  FROM public.goods_orders o
  WHERE d.order_id=p_order_id AND o.id=d.order_id
    AND o.seller_id=v_actor AND o.status='accepted'
    AND d.status='pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Accepted order not found or already dispatched' USING ERRCODE='P0002'; END IF;
  UPDATE public.goods_orders SET status='dispatched',dispatched_at=now(),updated_at=now()
  WHERE id=p_order_id;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','dispatched');
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_goods_order_delivered(
  p_order_id uuid,
  p_evidence jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF jsonb_typeof(COALESCE(p_evidence,'{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'Delivery evidence must be an object' USING ERRCODE='22023';
  END IF;
  UPDATE public.goods_deliveries d
  SET status='delivered',receipt_evidence=p_evidence,
      delivered_at=now(),updated_at=now()
  FROM public.goods_orders o
  WHERE d.order_id=p_order_id AND o.id=d.order_id
    AND o.seller_id=v_actor AND o.status='dispatched'
    AND d.status='dispatched';
  IF NOT FOUND THEN RAISE EXCEPTION 'Dispatched order not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.goods_orders SET status='delivered',delivered_at=now(),updated_at=now()
  WHERE id=p_order_id;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','delivered','buyer_confirmation_required',true);
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_goods_order_receipt(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_hold private.goods_order_escrow_holds%ROWTYPE;
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.buyer_id IS DISTINCT FROM v_buyer THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status='completed' THEN
    RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','completed','already_released',true);
  END IF;
  IF v_order.status <> 'delivered' THEN
    RAISE EXCEPTION 'Seller delivery must be recorded before receipt confirmation' USING ERRCODE='23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.goods_disputes
    WHERE order_id=p_order_id AND status IN ('pending','investigating')
  ) THEN
    RAISE EXCEPTION 'An open dispute freezes payment release' USING ERRCODE='23514';
  END IF;

  SELECT * INTO v_hold FROM private.goods_order_escrow_holds
  WHERE order_id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_hold.state <> 'held'
     OR v_hold.buyer_id <> v_buyer
     OR v_hold.seller_id <> v_order.seller_id
     OR v_hold.amount <> v_order.total_amount
     OR v_hold.remaining_amount <> v_order.total_amount
     OR v_hold.currency <> 'NC' THEN
    RAISE EXCEPTION 'Goods escrow hold mismatch; manual review required' USING ERRCODE='23514';
  END IF;

  -- Mark this transaction as being advanced only by the trusted goods workflow.
  PERFORM pg_catalog.set_config('app.goods_order_workflow','on',true);
  -- The existing release RPC remains the single NC wallet settlement path.
  -- It requires buyer auth and a completed SafePay transaction.
  UPDATE public.safepay_transactions
  SET status='complete',completed_at=now(),updated_at=now()
  WHERE id=v_hold.safepay_id AND buyer_id=v_buyer
    AND seller_id=v_order.seller_id AND amount=v_order.total_amount::integer
    AND status='active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SafePay transaction mismatch; manual review required' USING ERRCODE='23514';
  END IF;

  PERFORM public.release_safepay_funds(v_hold.safepay_id);
  UPDATE public.wallet_transactions
  SET currency='NC',reference='Goods order NC payment released',
      metadata=COALESCE(metadata,'{}'::jsonb) || jsonb_build_object('goods_order_id',p_order_id,'currency','NC')
  WHERE id=(
    SELECT id FROM public.wallet_transactions
    WHERE safepay_id=v_hold.safepay_id AND user_id=v_order.seller_id
      AND kind='payment_received'
    ORDER BY created_at DESC LIMIT 1
  );

  UPDATE private.goods_order_escrow_holds
  SET state='released',remaining_amount=0,updated_at=now()
  WHERE order_id=p_order_id;
  UPDATE public.goods_orders
  SET status='completed',completed_at=now(),updated_at=now()
  WHERE id=p_order_id;

  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','completed','currency','NC');
END;
$$;

CREATE OR REPLACE FUNCTION public.open_goods_dispute(
  p_order_id uuid,
  p_reason text,
  p_details text,
  p_evidence jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_dispute_id uuid;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF char_length(btrim(COALESCE(p_reason,''))) NOT BETWEEN 5 AND 200
     OR char_length(btrim(COALESCE(p_details,''))) NOT BETWEEN 10 AND 5000
     OR jsonb_typeof(COALESCE(p_evidence,'[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'Invalid dispute details' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_actor NOT IN (v_order.buyer_id,v_order.seller_id) THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status NOT IN ('paid','accepted','dispatched','delivered','disputed') THEN
    RAISE EXCEPTION 'This order cannot be disputed' USING ERRCODE='23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.goods_disputes WHERE order_id=p_order_id) THEN
    RAISE EXCEPTION 'A dispute already exists for this order' USING ERRCODE='23505';
  END IF;
  INSERT INTO public.goods_disputes(order_id,opened_by,reason,details,evidence)
  VALUES(p_order_id,v_actor,btrim(p_reason),btrim(p_details),COALESCE(p_evidence,'[]'::jsonb))
  RETURNING id INTO v_dispute_id;
  UPDATE public.goods_orders SET status='disputed',updated_at=now() WHERE id=p_order_id;
  UPDATE private.goods_order_escrow_holds SET state='disputed',updated_at=now()
  WHERE order_id=p_order_id AND state='held';
  PERFORM pg_catalog.set_config('app.goods_order_workflow','on',true);
  UPDATE public.safepay_transactions st
  SET status='disputed',disputed_at=now(),dispute_reason=btrim(p_reason),updated_at=now()
  FROM private.goods_order_escrow_holds h
  WHERE h.order_id=p_order_id AND h.safepay_id=st.id AND st.status='proposed';
  RETURN jsonb_build_object('success',true,'dispute_id',v_dispute_id,'order_id',p_order_id,'status','disputed','funds_frozen',true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_resolve_goods_dispute(
  p_dispute_id uuid,
  p_resolution text,
  p_admin_response text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $
DECLARE
  v_dispute public.goods_disputes%ROWTYPE;
  v_order public.goods_orders%ROWTYPE;
  v_hold private.goods_order_escrow_holds%ROWTYPE;
  v_tx public.safepay_transactions%ROWTYPE;
  v_wallet_hold integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  IF p_resolution IS NULL OR p_resolution NOT IN ('release_to_seller','refund_to_buyer') THEN
    RAISE EXCEPTION 'Invalid dispute resolution' USING ERRCODE='22023';
  END IF;
  IF p_admin_response IS NOT NULL AND char_length(p_admin_response)>5000 THEN
    RAISE EXCEPTION 'Admin response is too long' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_dispute FROM public.goods_disputes
  WHERE id=p_dispute_id FOR UPDATE;
  IF NOT FOUND OR v_dispute.status NOT IN ('pending','investigating') THEN
    RAISE EXCEPTION 'Open goods dispute not found' USING ERRCODE='P0002';
  END IF;
  SELECT * INTO v_order FROM public.goods_orders
  WHERE id=v_dispute.order_id FOR UPDATE;
  SELECT * INTO v_hold FROM private.goods_order_escrow_holds
  WHERE order_id=v_order.id FOR UPDATE;
  IF NOT FOUND OR v_hold.state<>'disputed' OR v_hold.currency<>'NC'
     OR v_hold.amount<>v_order.total_amount
     OR v_hold.remaining_amount<>v_order.total_amount
     OR v_hold.buyer_id<>v_order.buyer_id
     OR v_hold.seller_id<>v_order.seller_id THEN
    RAISE EXCEPTION 'Goods escrow does not reconcile; manual finance review required' USING ERRCODE='23514';
  END IF;
  SELECT * INTO v_tx FROM public.safepay_transactions
  WHERE id=v_hold.safepay_id FOR UPDATE;
  IF NOT FOUND OR v_tx.status<>'disputed'
     OR v_tx.buyer_id<>v_order.buyer_id
     OR v_tx.seller_id<>v_order.seller_id
     OR v_tx.amount<>v_order.total_amount::integer THEN
    RAISE EXCEPTION 'SafePay transaction does not reconcile; manual finance review required' USING ERRCODE='23514';
  END IF;
  SELECT escrow_hold INTO v_wallet_hold FROM public.user_wallets
  WHERE user_id=v_order.buyer_id FOR UPDATE;
  IF NOT FOUND OR COALESCE(v_wallet_hold,0)<v_tx.amount THEN
    RAISE EXCEPTION 'Aggregate NC escrow hold is insufficient; manual finance review required' USING ERRCODE='23514';
  END IF;

  PERFORM pg_catalog.set_config('app.goods_order_workflow','on',true);
  UPDATE public.user_wallets SET escrow_hold=escrow_hold-v_tx.amount,updated_at=now()
  WHERE user_id=v_order.buyer_id;

  IF p_resolution='release_to_seller' THEN
    UPDATE public.profiles
    SET wallet_balance=COALESCE(wallet_balance,0)+v_tx.amount,
        balance_withdrawable=COALESCE(balance_withdrawable,0)+v_tx.amount,
        updated_at=now()
    WHERE user_id=v_order.seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Seller profile missing' USING ERRCODE='23514'; END IF;
    INSERT INTO public.wallet_transactions(user_id,safepay_id,kind,amount,currency,status,reference)
    VALUES(v_order.seller_id,v_tx.id,'payment_received',v_tx.amount,'NC','completed',
      'Goods dispute resolved - released to seller');
    UPDATE public.safepay_transactions
    SET status='released',released_at=now(),admin_ruling='release_seller',updated_at=now()
    WHERE id=v_tx.id;
    UPDATE private.goods_order_escrow_holds
    SET state='released',remaining_amount=0,updated_at=now()
    WHERE order_id=v_order.id;
    UPDATE public.goods_orders SET status='completed',completed_at=now(),updated_at=now()
    WHERE id=v_order.id;
    UPDATE public.goods_disputes
    SET status='resolved_seller',admin_response=p_admin_response,
        resolved_by=auth.uid(),resolved_at=now(),updated_at=now()
    WHERE id=p_dispute_id;
  ELSE
    UPDATE public.profiles
    SET wallet_balance=COALESCE(wallet_balance,0)+v_tx.amount,
        balance_withdrawable=COALESCE(balance_withdrawable,0)+v_tx.amount,
        updated_at=now()
    WHERE user_id=v_order.buyer_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Buyer profile missing' USING ERRCODE='23514'; END IF;
    INSERT INTO public.wallet_transactions(user_id,safepay_id,kind,amount,currency,status,reference)
    VALUES(v_order.buyer_id,v_tx.id,'refund',v_tx.amount,'NC','completed',
      'Goods dispute resolved - refunded to buyer');
    UPDATE public.safepay_transactions
    SET status='cancelled',cancelled_at=now(),admin_ruling='refund_buyer',updated_at=now()
    WHERE id=v_tx.id;
    UPDATE private.goods_order_escrow_holds
    SET state='refunded',remaining_amount=0,updated_at=now()
    WHERE order_id=v_order.id;
    UPDATE public.goods_orders SET status='refunded',updated_at=now()
    WHERE id=v_order.id;
    UPDATE public.goods_disputes
    SET status='resolved_buyer',admin_response=p_admin_response,
        resolved_by=auth.uid(),resolved_at=now(),updated_at=now()
    WHERE id=p_dispute_id;
  END IF;

  INSERT INTO public.notifications(user_id,type,title,message,data)
  VALUES
    (v_order.buyer_id,'goods_dispute_resolved','Goods dispute resolved',
      CASE WHEN p_resolution='refund_to_buyer' THEN 'Your NC payment has been refunded.' ELSE 'The dispute was resolved in the seller’s favour.' END,
      jsonb_build_object('order_id',v_order.id,'resolution',p_resolution)),
    (v_order.seller_id,'goods_dispute_resolved','Goods dispute resolved',
      CASE WHEN p_resolution='release_to_seller' THEN 'The held NC payment has been released to you.' ELSE 'The dispute was resolved in the buyer’s favour.' END,
      jsonb_build_object('order_id',v_order.id,'resolution',p_resolution));

  RETURN jsonb_build_object('success',true,'dispute_id',p_dispute_id,'resolution',p_resolution);
END;
$;

-- Prevent generic SafePay RPCs from advancing or releasing goods-linked transactions.
-- The private setting is enabled only inside the trusted goods lifecycle RPCs.
CREATE OR REPLACE FUNCTION private.guard_goods_safepay_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $
BEGIN
  IF EXISTS (
    SELECT 1 FROM private.goods_order_escrow_holds h
    WHERE h.safepay_id=OLD.id
  ) AND COALESCE(pg_catalog.current_setting('app.goods_order_workflow',true),'') <> 'on' THEN
    RAISE EXCEPTION 'Goods-linked SafePay must use the goods order workflow'
      USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$;
REVOKE ALL ON FUNCTION private.guard_goods_safepay_lifecycle() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS guard_goods_safepay_lifecycle ON public.safepay_transactions;
CREATE TRIGGER guard_goods_safepay_lifecycle
BEFORE UPDATE OF status ON public.safepay_transactions
FOR EACH ROW
EXECUTE FUNCTION private.guard_goods_safepay_lifecycle();

-- All RPCs are authenticated-only. They execute with their owner privileges,
-- so each function performs explicit auth.uid() and participant checks.
REVOKE ALL ON FUNCTION public.create_goods_order(uuid,integer,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.fund_goods_order(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.cancel_unpaid_goods_order(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accept_goods_order(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.dispatch_goods_order(uuid,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.mark_goods_order_delivered(uuid,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.confirm_goods_order_receipt(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.open_goods_dispute(uuid,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_resolve_goods_dispute(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_goods_order(uuid,integer,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fund_goods_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_unpaid_goods_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_goods_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_goods_order(uuid,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_goods_order_delivered(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_goods_order_receipt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_goods_dispute(uuid,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_goods_dispute(uuid,text,text) TO authenticated;

COMMIT;
 THEN
    RAISE EXCEPTION 'Enter your 4-digit transaction PIN' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.buyer_id IS DISTINCT FROM v_buyer THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status='paid' THEN
    RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','paid','already_funded',true);
  END IF;
  IF v_order.status <> 'awaiting_payment' THEN
    RAISE EXCEPTION 'Order is not awaiting payment' USING ERRCODE='23514';
  END IF;
  IF v_order.currency <> 'NC' OR v_order.total_amount <> trunc(v_order.total_amount)
     OR v_order.total_amount > 100000000 THEN
    RAISE EXCEPTION 'Invalid NC order amount' USING ERRCODE='23514';
  END IF;

  v_funding := public.propose_safepay(v_buyer,v_order.seller_id,v_order.total_amount::integer);
  IF COALESCE((v_funding->>'success')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION '%',COALESCE(v_funding->>'error','NC funding failed') USING ERRCODE='23514';
  END IF;
  v_safepay_id := (v_funding->>'safepay_id')::uuid;

  INSERT INTO private.goods_order_escrow_holds(
    order_id,safepay_id,buyer_id,seller_id,amount,remaining_amount,currency,state
  ) VALUES (
    p_order_id,v_safepay_id,v_buyer,v_order.seller_id,
    v_order.total_amount,v_order.total_amount,'NC','held'
  );

  UPDATE public.goods_orders SET status='paid',updated_at=now() WHERE id=p_order_id;
  RETURN jsonb_build_object(
    'success',true,'order_id',p_order_id,'safepay_id',v_safepay_id,
    'amount',v_order.total_amount,'currency','NC','status','paid'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_goods_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  UPDATE public.goods_orders
  SET status='accepted',accepted_at=now(),updated_at=now()
  WHERE id=p_order_id AND seller_id=v_actor AND status='paid';
  IF NOT FOUND THEN RAISE EXCEPTION 'Paid order not found or not actionable' USING ERRCODE='P0002'; END IF;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','accepted');
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_goods_order(
  p_order_id uuid,
  p_carrier text DEFAULT NULL,
  p_tracking_reference text DEFAULT NULL,
  p_evidence jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF jsonb_typeof(COALESCE(p_evidence,'{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'Dispatch evidence must be an object' USING ERRCODE='22023';
  END IF;
  IF COALESCE(char_length(p_carrier),0)>100 OR COALESCE(char_length(p_tracking_reference),0)>160 THEN
    RAISE EXCEPTION 'Delivery reference is too long' USING ERRCODE='22023';
  END IF;

  UPDATE public.goods_deliveries d
  SET status='dispatched',carrier=NULLIF(btrim(p_carrier), ''),
      tracking_reference=NULLIF(btrim(p_tracking_reference), ''),
      dispatch_evidence=p_evidence,dispatched_by=v_actor,
      dispatched_at=now(),updated_at=now()
  FROM public.goods_orders o
  WHERE d.order_id=p_order_id AND o.id=d.order_id
    AND o.seller_id=v_actor AND o.status='accepted'
    AND d.status='pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Accepted order not found or already dispatched' USING ERRCODE='P0002'; END IF;
  UPDATE public.goods_orders SET status='dispatched',dispatched_at=now(),updated_at=now()
  WHERE id=p_order_id;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','dispatched');
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_goods_order_delivered(
  p_order_id uuid,
  p_evidence jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF jsonb_typeof(COALESCE(p_evidence,'{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'Delivery evidence must be an object' USING ERRCODE='22023';
  END IF;
  UPDATE public.goods_deliveries d
  SET status='delivered',receipt_evidence=p_evidence,
      delivered_at=now(),updated_at=now()
  FROM public.goods_orders o
  WHERE d.order_id=p_order_id AND o.id=d.order_id
    AND o.seller_id=v_actor AND o.status='dispatched'
    AND d.status='dispatched';
  IF NOT FOUND THEN RAISE EXCEPTION 'Dispatched order not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.goods_orders SET status='delivered',delivered_at=now(),updated_at=now()
  WHERE id=p_order_id;
  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','delivered','buyer_confirmation_required',true);
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_goods_order_receipt(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_hold private.goods_order_escrow_holds%ROWTYPE;
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.buyer_id IS DISTINCT FROM v_buyer THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status='completed' THEN
    RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','completed','already_released',true);
  END IF;
  IF v_order.status <> 'delivered' THEN
    RAISE EXCEPTION 'Seller delivery must be recorded before receipt confirmation' USING ERRCODE='23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.goods_disputes
    WHERE order_id=p_order_id AND status IN ('pending','investigating')
  ) THEN
    RAISE EXCEPTION 'An open dispute freezes payment release' USING ERRCODE='23514';
  END IF;

  SELECT * INTO v_hold FROM private.goods_order_escrow_holds
  WHERE order_id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_hold.state <> 'held'
     OR v_hold.buyer_id <> v_buyer
     OR v_hold.seller_id <> v_order.seller_id
     OR v_hold.amount <> v_order.total_amount
     OR v_hold.remaining_amount <> v_order.total_amount
     OR v_hold.currency <> 'NC' THEN
    RAISE EXCEPTION 'Goods escrow hold mismatch; manual review required' USING ERRCODE='23514';
  END IF;

  -- The existing release RPC remains the single NC wallet settlement path.
  -- It requires buyer auth and a completed SafePay transaction.
  UPDATE public.safepay_transactions
  SET status='complete',completed_at=now(),updated_at=now()
  WHERE id=v_hold.safepay_id AND buyer_id=v_buyer
    AND seller_id=v_order.seller_id AND amount=v_order.total_amount::integer
    AND status='proposed';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SafePay transaction mismatch; manual review required' USING ERRCODE='23514';
  END IF;

  PERFORM public.release_safepay_funds(v_hold.safepay_id);

  UPDATE private.goods_order_escrow_holds
  SET state='released',remaining_amount=0,updated_at=now()
  WHERE order_id=p_order_id;
  UPDATE public.goods_orders
  SET status='completed',completed_at=now(),updated_at=now()
  WHERE id=p_order_id;

  RETURN jsonb_build_object('success',true,'order_id',p_order_id,'status','completed','currency','NC');
END;
$$;

CREATE OR REPLACE FUNCTION public.open_goods_dispute(
  p_order_id uuid,
  p_reason text,
  p_details text,
  p_evidence jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_order public.goods_orders%ROWTYPE;
  v_dispute_id uuid;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF char_length(btrim(COALESCE(p_reason,''))) NOT BETWEEN 5 AND 200
     OR char_length(btrim(COALESCE(p_details,''))) NOT BETWEEN 10 AND 5000
     OR jsonb_typeof(COALESCE(p_evidence,'[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'Invalid dispute details' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_actor NOT IN (v_order.buyer_id,v_order.seller_id) THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002';
  END IF;
  IF v_order.status NOT IN ('paid','accepted','dispatched','delivered','disputed') THEN
    RAISE EXCEPTION 'This order cannot be disputed' USING ERRCODE='23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.goods_disputes WHERE order_id=p_order_id) THEN
    RAISE EXCEPTION 'A dispute already exists for this order' USING ERRCODE='23505';
  END IF;
  INSERT INTO public.goods_disputes(order_id,opened_by,reason,details,evidence)
  VALUES(p_order_id,v_actor,btrim(p_reason),btrim(p_details),COALESCE(p_evidence,'[]'::jsonb))
  RETURNING id INTO v_dispute_id;
  UPDATE public.goods_orders SET status='disputed',updated_at=now() WHERE id=p_order_id;
  UPDATE private.goods_order_escrow_holds SET state='disputed',updated_at=now()
  WHERE order_id=p_order_id AND state='held';
  UPDATE public.safepay_transactions st
  SET status='disputed',disputed_at=now(),dispute_reason=btrim(p_reason),updated_at=now()
  FROM private.goods_order_escrow_holds h
  WHERE h.order_id=p_order_id AND h.safepay_id=st.id AND st.status='proposed';
  RETURN jsonb_build_object('success',true,'dispute_id',v_dispute_id,'order_id',p_order_id,'status','disputed','funds_frozen',true);
END;
$$;

-- All RPCs are authenticated-only. They execute with their owner privileges,
-- so each function performs explicit auth.uid() and participant checks.
REVOKE ALL ON FUNCTION public.create_goods_order(uuid,integer,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.fund_goods_order(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accept_goods_order(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.dispatch_goods_order(uuid,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.mark_goods_order_delivered(uuid,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.confirm_goods_order_receipt(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.open_goods_dispute(uuid,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_goods_order(uuid,integer,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fund_goods_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_goods_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_goods_order(uuid,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_goods_order_delivered(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_goods_order_receipt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_goods_dispute(uuid,text,text,jsonb) TO authenticated;

COMMIT;
