-- Do not reserve stock merely because a buyer sends a request.
-- Stock is deducted atomically only when the seller accepts the request.
BEGIN;

CREATE OR REPLACE FUNCTION public.create_goods_order(
 p_listing_id uuid,p_quantity integer,p_fulfilment_method text,p_buyer_note text DEFAULT NULL,p_delivery_address text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_listing public.goods_listings%ROWTYPE; v_order uuid;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 IF p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 1000 OR p_fulfilment_method NOT IN ('pickup','delivery') THEN RAISE EXCEPTION 'Invalid order details' USING ERRCODE='22023'; END IF;
 IF p_buyer_note IS NOT NULL AND char_length(p_buyer_note)>2000 THEN RAISE EXCEPTION 'Buyer note is too long' USING ERRCODE='22023'; END IF;
 IF p_fulfilment_method='delivery' AND char_length(btrim(COALESCE(p_delivery_address,''))) NOT BETWEEN 8 AND 500 THEN RAISE EXCEPTION 'A valid delivery address is required' USING ERRCODE='22023'; END IF;
 IF p_fulfilment_method='pickup' AND p_delivery_address IS NOT NULL THEN RAISE EXCEPTION 'Remove delivery address for pickup' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_listing FROM public.goods_listings WHERE id=p_listing_id FOR SHARE;
 IF NOT FOUND OR v_listing.status<>'active' OR v_listing.moderation_status<>'approved' THEN RAISE EXCEPTION 'Listing unavailable' USING ERRCODE='P0002'; END IF;
 IF v_listing.seller_id=v_uid THEN RAISE EXCEPTION 'You cannot request your own item' USING ERRCODE='22023'; END IF;
 IF v_listing.quantity<p_quantity THEN RAISE EXCEPTION 'Not enough stock available' USING ERRCODE='23514'; END IF;
 IF p_fulfilment_method='pickup' AND NOT v_listing.accepts_pickup THEN RAISE EXCEPTION 'Pickup unavailable' USING ERRCODE='23514'; END IF;
 IF p_fulfilment_method='delivery' AND NOT v_listing.offers_delivery THEN RAISE EXCEPTION 'Delivery unavailable' USING ERRCODE='23514'; END IF;
 INSERT INTO public.goods_orders(buyer_id,seller_id,status,fulfilment_method,buyer_note,delivery_address)
 VALUES(v_uid,v_listing.seller_id,'requested',p_fulfilment_method,NULLIF(btrim(p_buyer_note),''),NULLIF(btrim(p_delivery_address),'')) RETURNING id INTO v_order;
 INSERT INTO public.goods_order_items(order_id,listing_id,title_snapshot,quantity) VALUES(v_order,p_listing_id,v_listing.title,p_quantity);
 INSERT INTO public.goods_deliveries(order_id,method) VALUES(v_order,CASE WHEN p_fulfilment_method='pickup' THEN 'pickup' ELSE 'seller_delivery' END);
 RETURN jsonb_build_object('success',true,'order_id',v_order,'status','requested','message','Order request sent. No payment has been made or requested.');
END $$;

CREATE OR REPLACE FUNCTION public.goods_order_action(p_order_id uuid,p_action text,p_carrier text DEFAULT NULL,p_tracking_reference text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_order public.goods_orders%ROWTYPE; v_item public.goods_order_items%ROWTYPE;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR v_uid NOT IN (v_order.buyer_id,v_order.seller_id) THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002'; END IF;
 IF p_action='accept' AND v_uid=v_order.seller_id AND v_order.status='requested' THEN
  SELECT * INTO v_item FROM public.goods_order_items WHERE order_id=p_order_id FOR UPDATE;
  UPDATE public.goods_listings SET quantity=quantity-v_item.quantity,
   status=CASE WHEN quantity-v_item.quantity=0 THEN 'sold' ELSE status END,updated_at=now()
  WHERE id=v_item.listing_id AND status='active' AND moderation_status='approved' AND quantity>=v_item.quantity;
  IF NOT FOUND THEN RAISE EXCEPTION 'This item no longer has enough available stock. Contact the buyer.' USING ERRCODE='23514'; END IF;
  UPDATE public.goods_orders SET status='accepted',accepted_at=now(),updated_at=now() WHERE id=p_order_id;
 ELSIF p_action='decline' AND v_uid=v_order.seller_id AND v_order.status='requested' THEN
  UPDATE public.goods_orders SET status='declined',updated_at=now() WHERE id=p_order_id;
 ELSIF p_action='prepare' AND v_uid=v_order.seller_id AND v_order.status='accepted' THEN
  UPDATE public.goods_orders SET status='preparing',updated_at=now() WHERE id=p_order_id;
 ELSIF p_action='dispatch' AND v_uid=v_order.seller_id AND v_order.status IN ('accepted','preparing') THEN
  UPDATE public.goods_orders SET status='dispatched',dispatched_at=now(),updated_at=now() WHERE id=p_order_id;
  UPDATE public.goods_deliveries SET status='dispatched',carrier=NULLIF(btrim(p_carrier),''),tracking_reference=NULLIF(btrim(p_tracking_reference),''),dispatched_at=now(),updated_at=now() WHERE order_id=p_order_id;
 ELSIF p_action='delivered' AND v_uid=v_order.seller_id AND v_order.status='dispatched' THEN
  UPDATE public.goods_orders SET status='delivered',delivered_at=now(),updated_at=now() WHERE id=p_order_id;
  UPDATE public.goods_deliveries SET status='delivered',delivered_at=now(),updated_at=now() WHERE order_id=p_order_id;
 ELSIF p_action='confirm' AND v_uid=v_order.buyer_id AND v_order.status='delivered' THEN
  UPDATE public.goods_orders SET status='completed',completed_at=now(),updated_at=now() WHERE id=p_order_id;
 ELSIF p_action='cancel' AND v_uid=v_order.buyer_id AND v_order.status='requested' THEN
  UPDATE public.goods_orders SET status='cancelled',cancelled_at=now(),updated_at=now() WHERE id=p_order_id;
 ELSE RAISE EXCEPTION 'This action is not allowed for the current order state' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('success',true,'order_id',p_order_id,'action',p_action);
END $$;

COMMIT;