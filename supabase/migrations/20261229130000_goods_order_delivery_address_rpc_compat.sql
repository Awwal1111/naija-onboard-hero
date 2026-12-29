-- Forward-compatible replacement for installations that may already have
-- recorded the earlier four-argument create_goods_order RPC migration.
-- Remove the legacy overload so callers cannot bypass delivery-address rules.

BEGIN;

ALTER TABLE public.goods_orders
  ADD COLUMN IF NOT EXISTS delivery_address text
  CHECK (delivery_address IS NULL OR char_length(trim(delivery_address)) BETWEEN 8 AND 500);

DROP FUNCTION IF EXISTS public.create_goods_order(uuid, integer, text, text);

CREATE OR REPLACE FUNCTION public.create_goods_order(
  p_listing_id uuid,
  p_quantity integer,
  p_fulfilment_method text,
  p_buyer_note text DEFAULT NULL,
  p_delivery_address text DEFAULT NULL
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
  IF p_delivery_address IS NOT NULL AND char_length(btrim(p_delivery_address)) NOT BETWEEN 8 AND 500 THEN
    RAISE EXCEPTION 'Delivery address must be between 8 and 500 characters' USING ERRCODE='22023';
  END IF;
  IF p_fulfilment_method='delivery' AND p_delivery_address IS NULL THEN
    RAISE EXCEPTION 'A delivery address is required' USING ERRCODE='22023';
  END IF;
  IF p_fulfilment_method='pickup' AND p_delivery_address IS NOT NULL THEN
    RAISE EXCEPTION 'Do not provide a delivery address for pickup orders' USING ERRCODE='22023';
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
    fulfilment_method,buyer_note,delivery_address
  ) VALUES (
    v_buyer,v_listing.seller_id,'awaiting_payment','NC',v_total,0,v_total,
    p_fulfilment_method,NULLIF(btrim(p_buyer_note),''),NULLIF(btrim(p_delivery_address),'')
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

REVOKE ALL ON FUNCTION public.create_goods_order(uuid,integer,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_goods_order(uuid,integer,text,text,text) TO authenticated;

COMMIT;
