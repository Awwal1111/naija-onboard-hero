-- Payment-free physical goods marketplace.
-- No wallet, NC, USDT, SafePay, payment-provider, or escrow operations.
BEGIN;

CREATE TABLE IF NOT EXISTS public.goods_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 140),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 10000),
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 80),
  condition text NOT NULL DEFAULT 'new' CHECK (condition IN ('new','used','refurbished')),
  price numeric(14,2) CHECK (price IS NULL OR price >= 0),
  currency text NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 0 AND 100000),
  location_text text NOT NULL CHECK (char_length(btrim(location_text)) BETWEEN 2 AND 160),
  images text[] NOT NULL DEFAULT '{}' CHECK (cardinality(images) <= 10),
  accepts_pickup boolean NOT NULL DEFAULT true,
  offers_delivery boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','sold','removed')),
  moderation_status text NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending','approved','rejected')),
  moderation_note text,
  moderation_reviewed_at timestamptz,
  moderation_reviewed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (accepts_pickup OR offers_delivery)
);
CREATE INDEX IF NOT EXISTS goods_listings_public_idx ON public.goods_listings(created_at DESC)
 WHERE status='active' AND moderation_status='approved';
CREATE INDEX IF NOT EXISTS goods_listings_seller_idx ON public.goods_listings(seller_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.goods_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','accepted','preparing','dispatched','delivered','completed','cancelled','declined','issue_reported')),
  fulfilment_method text NOT NULL CHECK (fulfilment_method IN ('pickup','delivery')),
  buyer_note text,
  delivery_address text,
  seller_note text,
  accepted_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id),
  CHECK ((fulfilment_method='pickup' AND delivery_address IS NULL) OR (fulfilment_method='delivery' AND char_length(btrim(COALESCE(delivery_address,''))) BETWEEN 8 AND 500))
);
CREATE INDEX IF NOT EXISTS goods_orders_buyer_idx ON public.goods_orders(buyer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS goods_orders_seller_idx ON public.goods_orders(seller_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.goods_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  listing_id uuid NOT NULL REFERENCES public.goods_listings(id) ON DELETE RESTRICT,
  title_snapshot text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS goods_order_items_order_idx ON public.goods_order_items(order_id);

CREATE TABLE IF NOT EXISTS public.goods_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  method text NOT NULL CHECK (method IN ('pickup','seller_delivery','third_party')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','dispatched','delivered')),
  carrier text,
  tracking_reference text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.goods_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  opened_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 5 AND 160),
  details text NOT NULL CHECK (char_length(btrim(details)) BETWEEN 10 AND 5000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','resolved','closed')),
  admin_response text,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.goods_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_disputes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.goods_listings,public.goods_orders,public.goods_order_items,public.goods_deliveries,public.goods_disputes FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.goods_listings TO anon,authenticated;
GRANT INSERT ON public.goods_listings TO authenticated;
GRANT SELECT ON public.goods_orders,public.goods_order_items,public.goods_deliveries,public.goods_disputes TO authenticated;

DROP POLICY IF EXISTS goods_listings_public_or_owner ON public.goods_listings;
CREATE POLICY goods_listings_public_or_owner ON public.goods_listings FOR SELECT TO anon,authenticated
 USING ((status='active' AND moderation_status='approved') OR (auth.uid() IS NOT NULL AND seller_id=auth.uid()));
DROP POLICY IF EXISTS goods_listings_owner_insert ON public.goods_listings;
CREATE POLICY goods_listings_owner_insert ON public.goods_listings FOR INSERT TO authenticated
 WITH CHECK (seller_id=auth.uid() AND status='draft' AND moderation_status='pending');
DROP POLICY IF EXISTS goods_orders_participant_read ON public.goods_orders;
CREATE POLICY goods_orders_participant_read ON public.goods_orders FOR SELECT TO authenticated
 USING (buyer_id=auth.uid() OR seller_id=auth.uid());
DROP POLICY IF EXISTS goods_order_items_participant_read ON public.goods_order_items;
CREATE POLICY goods_order_items_participant_read ON public.goods_order_items FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM public.goods_orders o WHERE o.id=order_id AND (o.buyer_id=auth.uid() OR o.seller_id=auth.uid())));
DROP POLICY IF EXISTS goods_deliveries_participant_read ON public.goods_deliveries;
CREATE POLICY goods_deliveries_participant_read ON public.goods_deliveries FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM public.goods_orders o WHERE o.id=order_id AND (o.buyer_id=auth.uid() OR o.seller_id=auth.uid())));
DROP POLICY IF EXISTS goods_disputes_participant_read ON public.goods_disputes;
CREATE POLICY goods_disputes_participant_read ON public.goods_disputes FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM public.goods_orders o WHERE o.id=order_id AND (o.buyer_id=auth.uid() OR o.seller_id=auth.uid())));

CREATE OR REPLACE FUNCTION public.update_goods_listing(
 p_listing_id uuid,p_title text,p_description text,p_category text,p_condition text,p_price numeric,
 p_quantity integer,p_location_text text,p_images text[] DEFAULT '{}'::text[],
 p_accepts_pickup boolean DEFAULT true,p_offers_delivery boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid();
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 IF char_length(btrim(COALESCE(p_title,''))) NOT BETWEEN 3 AND 140 OR
    char_length(btrim(COALESCE(p_description,''))) NOT BETWEEN 10 AND 10000 OR
    char_length(btrim(COALESCE(p_category,''))) NOT BETWEEN 2 AND 80 OR
    p_condition NOT IN ('new','used','refurbished') OR
    (p_price IS NOT NULL AND p_price<0) OR p_quantity NOT BETWEEN 0 AND 100000 OR
    char_length(btrim(COALESCE(p_location_text,''))) NOT BETWEEN 2 AND 160 OR
    COALESCE(cardinality(p_images),0)>10 OR (NOT p_accepts_pickup AND NOT p_offers_delivery) THEN
   RAISE EXCEPTION 'Invalid listing details' USING ERRCODE='22023';
 END IF;
 UPDATE public.goods_listings SET title=btrim(p_title),description=btrim(p_description),category=btrim(p_category),
  condition=p_condition,price=p_price,currency='NGN',quantity=p_quantity,location_text=btrim(p_location_text),
  images=COALESCE(p_images,'{}'),accepts_pickup=p_accepts_pickup,offers_delivery=p_offers_delivery,
  status='draft',moderation_status='pending',moderation_note=NULL,moderation_reviewed_at=NULL,
  moderation_reviewed_by=NULL,updated_at=now()
 WHERE id=p_listing_id AND seller_id=v_uid AND status<>'removed';
 IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found' USING ERRCODE='P0002'; END IF;
 RETURN jsonb_build_object('success',true,'status','draft','moderation_status','pending');
END $$;

CREATE OR REPLACE FUNCTION public.create_goods_order(
 p_listing_id uuid,p_quantity integer,p_fulfilment_method text,p_buyer_note text DEFAULT NULL,p_delivery_address text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_listing public.goods_listings%ROWTYPE; v_order uuid;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 IF p_quantity NOT BETWEEN 1 AND 1000 OR p_fulfilment_method NOT IN ('pickup','delivery') THEN RAISE EXCEPTION 'Invalid order details' USING ERRCODE='22023'; END IF;
 IF p_fulfilment_method='delivery' AND char_length(btrim(COALESCE(p_delivery_address,''))) NOT BETWEEN 8 AND 500 THEN RAISE EXCEPTION 'A valid delivery address is required' USING ERRCODE='22023'; END IF;
 IF p_fulfilment_method='pickup' AND p_delivery_address IS NOT NULL THEN RAISE EXCEPTION 'Remove delivery address for pickup' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_listing FROM public.goods_listings WHERE id=p_listing_id FOR UPDATE;
 IF NOT FOUND OR v_listing.status<>'active' OR v_listing.moderation_status<>'approved' THEN RAISE EXCEPTION 'Listing unavailable' USING ERRCODE='P0002'; END IF;
 IF v_listing.seller_id=v_uid THEN RAISE EXCEPTION 'You cannot request your own item' USING ERRCODE='22023'; END IF;
 IF v_listing.quantity<p_quantity THEN RAISE EXCEPTION 'Not enough stock available' USING ERRCODE='23514'; END IF;
 IF p_fulfilment_method='pickup' AND NOT v_listing.accepts_pickup THEN RAISE EXCEPTION 'Pickup unavailable' USING ERRCODE='23514'; END IF;
 IF p_fulfilment_method='delivery' AND NOT v_listing.offers_delivery THEN RAISE EXCEPTION 'Delivery unavailable' USING ERRCODE='23514'; END IF;
 UPDATE public.goods_listings SET quantity=quantity-p_quantity,status=CASE WHEN quantity-p_quantity=0 THEN 'sold' ELSE status END,updated_at=now() WHERE id=p_listing_id;
 INSERT INTO public.goods_orders(buyer_id,seller_id,status,fulfilment_method,buyer_note,delivery_address)
 VALUES(v_uid,v_listing.seller_id,'requested',p_fulfilment_method,NULLIF(btrim(p_buyer_note),''),NULLIF(btrim(p_delivery_address),'')) RETURNING id INTO v_order;
 INSERT INTO public.goods_order_items(order_id,listing_id,title_snapshot,quantity) VALUES(v_order,p_listing_id,v_listing.title,p_quantity);
 INSERT INTO public.goods_deliveries(order_id,method) VALUES(v_order,CASE WHEN p_fulfilment_method='pickup' THEN 'pickup' ELSE 'seller_delivery' END);
 RETURN jsonb_build_object('success',true,'order_id',v_order,'status','requested','message','Order request sent. No payment has been made or requested.');
END $$;

CREATE OR REPLACE FUNCTION public.goods_order_action(p_order_id uuid,p_action text,p_carrier text DEFAULT NULL,p_tracking_reference text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_order public.goods_orders%ROWTYPE;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR v_uid NOT IN (v_order.buyer_id,v_order.seller_id) THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002'; END IF;
 IF p_action='accept' AND v_uid=v_order.seller_id AND v_order.status='requested' THEN
  UPDATE public.goods_orders SET status='accepted',accepted_at=now(),updated_at=now() WHERE id=p_order_id;
 ELSIF p_action='decline' AND v_uid=v_order.seller_id AND v_order.status='requested' THEN
  UPDATE public.goods_orders SET status='declined',updated_at=now() WHERE id=p_order_id;
  UPDATE public.goods_listings l SET quantity=l.quantity+i.quantity,status=CASE WHEN l.status='sold' THEN 'active' ELSE l.status END,updated_at=now()
   FROM public.goods_order_items i WHERE i.order_id=p_order_id AND l.id=i.listing_id;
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
  UPDATE public.goods_listings l SET quantity=l.quantity+i.quantity,status=CASE WHEN l.status='sold' AND l.moderation_status='approved' THEN 'active' ELSE l.status END,updated_at=now()
   FROM public.goods_order_items i WHERE i.order_id=p_order_id AND l.id=i.listing_id;
 ELSE RAISE EXCEPTION 'This action is not allowed for the current order state' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('success',true,'order_id',p_order_id,'action',p_action);
END $$;

CREATE OR REPLACE FUNCTION public.open_goods_dispute(p_order_id uuid,p_reason text,p_details text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_order public.goods_orders%ROWTYPE; v_id uuid;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 IF char_length(btrim(COALESCE(p_reason,''))) NOT BETWEEN 5 AND 160 OR char_length(btrim(COALESCE(p_details,''))) NOT BETWEEN 10 AND 5000 THEN RAISE EXCEPTION 'Please provide a reason and details' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_order FROM public.goods_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR v_uid NOT IN (v_order.buyer_id,v_order.seller_id) OR v_order.status NOT IN ('accepted','preparing','dispatched','delivered') THEN RAISE EXCEPTION 'Order cannot be reported' USING ERRCODE='42501'; END IF;
 INSERT INTO public.goods_disputes(order_id,opened_by,reason,details) VALUES(p_order_id,v_uid,btrim(p_reason),btrim(p_details)) RETURNING id INTO v_id;
 UPDATE public.goods_orders SET status='issue_reported',updated_at=now() WHERE id=p_order_id;
 RETURN jsonb_build_object('success',true,'dispute_id',v_id,'message','Issue reported to marketplace administration. No funds are held.');
END $$;

REVOKE ALL ON FUNCTION public.update_goods_listing(uuid,text,text,text,text,numeric,integer,text,text[],boolean,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.create_goods_order(uuid,integer,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.goods_order_action(uuid,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.open_goods_dispute(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_goods_listing(uuid,text,text,text,text,numeric,integer,text,text[],boolean,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_goods_order(uuid,integer,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.goods_order_action(uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_goods_dispute(uuid,text,text) TO authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('goods-images','goods-images',true,5242880,ARRAY['image/jpeg','image/png','image/webp','image/avif'])
ON CONFLICT(id) DO UPDATE SET public=true,file_size_limit=5242880,allowed_mime_types=EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS goods_images_public_read ON storage.objects;
CREATE POLICY goods_images_public_read ON storage.objects FOR SELECT TO anon,authenticated USING(bucket_id='goods-images');
DROP POLICY IF EXISTS goods_images_owner_insert ON storage.objects;
CREATE POLICY goods_images_owner_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='goods-images' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
DROP POLICY IF EXISTS goods_images_owner_update ON storage.objects;
CREATE POLICY goods_images_owner_update ON storage.objects FOR UPDATE TO authenticated
 USING(bucket_id='goods-images' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)
 WITH CHECK(bucket_id='goods-images' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
DROP POLICY IF EXISTS goods_images_owner_delete ON storage.objects;
CREATE POLICY goods_images_owner_delete ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='goods-images' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);


CREATE OR REPLACE FUNCTION public.get_goods_moderation_queue()
RETURNS TABLE(id uuid,seller_id uuid,title text,description text,category text,condition text,price numeric,currency text,quantity integer,location_text text,images text[],accepts_pickup boolean,offers_delivery boolean,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT l.id,l.seller_id,l.title,l.description,l.category,l.condition,l.price,l.currency,l.quantity,l.location_text,l.images,l.accepts_pickup,l.offers_delivery,l.created_at
 FROM public.goods_listings l WHERE l.moderation_status='pending' ORDER BY l.created_at ASC LIMIT 200;
END $$;

CREATE OR REPLACE FUNCTION public.moderate_goods_listing(p_listing_id uuid,p_decision text,p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_admin uuid:=auth.uid(); v_quantity integer;
BEGIN
 IF v_admin IS NULL OR NOT public.is_admin_user() THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 IF p_decision NOT IN ('approve','reject') OR (p_note IS NOT NULL AND char_length(p_note)>2000) THEN RAISE EXCEPTION 'Invalid moderation decision' USING ERRCODE='22023'; END IF;
 SELECT quantity INTO v_quantity FROM public.goods_listings WHERE id=p_listing_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found' USING ERRCODE='P0002'; END IF;
 UPDATE public.goods_listings SET moderation_status=CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,
  status=CASE WHEN p_decision='approve' AND v_quantity>0 THEN 'active' WHEN p_decision='approve' THEN 'sold' ELSE 'removed' END,
  moderation_note=p_note,moderation_reviewed_at=now(),moderation_reviewed_by=v_admin,updated_at=now()
 WHERE id=p_listing_id;
 RETURN jsonb_build_object('success',true,'listing_id',p_listing_id,'moderation_status',CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END);
END $$;

REVOKE ALL ON FUNCTION public.get_goods_moderation_queue() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.moderate_goods_listing(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_goods_moderation_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_goods_listing(uuid,text,text) TO authenticated;


CREATE OR REPLACE FUNCTION public.get_goods_dispute_queue()
RETURNS TABLE(id uuid,order_id uuid,opened_by uuid,reason text,details text,status text,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT d.id,d.order_id,d.opened_by,d.reason,d.details,d.status,d.created_at FROM public.goods_disputes d WHERE d.status IN ('open','investigating') ORDER BY d.created_at ASC LIMIT 200;
END $$;

CREATE OR REPLACE FUNCTION public.admin_update_goods_dispute(p_dispute_id uuid,p_status text,p_response text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 IF p_status NOT IN ('investigating','resolved','closed') OR (p_response IS NOT NULL AND char_length(p_response)>5000) THEN RAISE EXCEPTION 'Invalid dispute update' USING ERRCODE='22023'; END IF;
 UPDATE public.goods_disputes SET status=p_status,admin_response=p_response,resolved_by=CASE WHEN p_status IN ('resolved','closed') THEN auth.uid() ELSE NULL END,resolved_at=CASE WHEN p_status IN ('resolved','closed') THEN now() ELSE NULL END WHERE id=p_dispute_id AND status IN ('open','investigating');
 IF NOT FOUND THEN RAISE EXCEPTION 'Open marketplace issue not found' USING ERRCODE='P0002'; END IF;
 RETURN jsonb_build_object('success',true,'dispute_id',p_dispute_id,'status',p_status);
END $$;
REVOKE ALL ON FUNCTION public.get_goods_dispute_queue() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_update_goods_dispute(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_goods_dispute_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_goods_dispute(uuid,text,text) TO authenticated;

COMMIT;