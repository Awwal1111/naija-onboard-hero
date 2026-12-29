BEGIN;
DO $test$
DECLARE
 v_seller uuid;
 v_buyer uuid;
 v_listing uuid;
 v_order uuid;
 v_stock integer;
BEGIN
 INSERT INTO auth.users DEFAULT VALUES RETURNING id INTO v_seller;
 INSERT INTO auth.users DEFAULT VALUES RETURNING id INTO v_buyer;
 INSERT INTO public.goods_listings(seller_id,title,description,category,condition,price,currency,quantity,location_text,accepts_pickup,offers_delivery,status,moderation_status)
 VALUES(v_seller,'Stock timing test','Temporary stock reservation test listing.','Test','new',500,'NGN',2,'Test location',true,true,'active','approved')
 RETURNING id INTO v_listing;
 PERFORM set_config('request.jwt.claim.sub',v_buyer::text,true);
 v_order := (public.create_goods_order(v_listing,1,'pickup',NULL,NULL)->>'order_id')::uuid;
 SELECT quantity INTO v_stock FROM public.goods_listings WHERE id=v_listing;
 IF v_stock<>2 THEN RAISE EXCEPTION 'Stock must not be reserved while awaiting seller response'; END IF;
 PERFORM set_config('request.jwt.claim.sub',v_seller::text,true);
 PERFORM public.goods_order_action(v_order,'accept',NULL,NULL);
 SELECT quantity INTO v_stock FROM public.goods_listings WHERE id=v_listing;
 IF v_stock<>1 THEN RAISE EXCEPTION 'Stock must be deducted only when seller accepts'; END IF;
END $test$;
ROLLBACK;
