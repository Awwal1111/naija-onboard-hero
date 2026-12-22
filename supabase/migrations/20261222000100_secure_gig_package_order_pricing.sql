-- Enforce package price and delivery terms inside the database.
-- The browser may request a tier, but it cannot choose the amount or deadline.
CREATE OR REPLACE FUNCTION public.place_gig_order(
  p_gig_id uuid,
  p_seller_id uuid,
  p_title text,
  p_description text,
  p_amount numeric,
  p_delivery_days integer,
  p_tier text DEFAULT NULL,
  p_milestones jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_buyer uuid := auth.uid();
  v_balance numeric;
  v_wallet numeric;
  v_gig_seller uuid;
  v_gig_price numeric;
  v_gig_delivery_days integer;
  v_packages jsonb;
  v_package jsonb;
  v_tier text;
  v_expected_price numeric;
  v_expected_delivery_days integer;
  v_order_id uuid;
  v_platform_fee numeric;
  v_deadline timestamptz;
  v_ms_sum numeric := 0;
  v_ms jsonb;
  v_idx integer := 0;
BEGIN
  IF v_buyer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_seller_id IS NULL OR v_buyer = p_seller_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid seller');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR NULLIF(trim(COALESCE(p_title, '')), '') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid order details');
  END IF;

  SELECT user_id, price, delivery_days, packages
    INTO v_gig_seller, v_gig_price, v_gig_delivery_days, v_packages
  FROM public.jobs_services
  WHERE id = p_gig_id AND status = 'active'
  FOR SHARE;

  IF NOT FOUND OR v_gig_seller IS DISTINCT FROM p_seller_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Gig is unavailable or seller does not match the gig owner');
  END IF;

  IF p_tier IS NULL OR trim(p_tier) = '' THEN
    v_expected_price := v_gig_price;
    v_expected_delivery_days := COALESCE(v_gig_delivery_days, 7);
    v_tier := NULL;
  ELSE
    v_tier := lower(trim(p_tier));
    IF v_tier NOT IN ('basic', 'standard', 'premium') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid package tier');
    END IF;
    IF jsonb_typeof(v_packages) IS DISTINCT FROM 'object' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Selected package is not available');
    END IF;

    v_package := v_packages -> v_tier;
    IF jsonb_typeof(v_package) IS DISTINCT FROM 'object' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Selected package is not available');
    END IF;
    IF COALESCE(v_package->>'price', '') !~ '^[0-9]+([.][0-9]{1,2})?$'
       OR COALESCE(v_package->>'delivery_days', '') !~ '^[0-9]+$' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Selected package has invalid pricing or delivery settings');
    END IF;

    v_expected_price := (v_package->>'price')::numeric;
    v_expected_delivery_days := (v_package->>'delivery_days')::integer;
  END IF;

  IF v_expected_price IS NULL OR v_expected_price <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Gig or package price is invalid');
  END IF;
  IF v_expected_delivery_days IS NULL OR v_expected_delivery_days < 1 OR v_expected_delivery_days > 365 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Delivery period must be between 1 and 365 days');
  END IF;
  IF round(p_amount, 2) <> round(v_expected_price, 2) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order amount does not match the selected gig package');
  END IF;
  IF p_delivery_days IS DISTINCT FROM v_expected_delivery_days THEN
    RETURN jsonb_build_object('success', false, 'error', 'Delivery period does not match the selected gig package');
  END IF;

  IF p_milestones IS NOT NULL AND jsonb_typeof(p_milestones) <> 'array' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Milestones must be an array');
  END IF;
  IF p_milestones IS NOT NULL AND jsonb_array_length(p_milestones) > 0 THEN
    IF jsonb_array_length(p_milestones) > 50 THEN
      RETURN jsonb_build_object('success', false, 'error', 'A maximum of 50 milestones is allowed');
    END IF;
    FOR v_ms IN SELECT * FROM jsonb_array_elements(p_milestones) LOOP
      IF COALESCE(v_ms->>'amount', '') !~ '^[0-9]+([.][0-9]{1,2})?$'
         OR (v_ms->>'amount')::numeric <= 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Every milestone must have a positive amount');
      END IF;
      v_ms_sum := v_ms_sum + (v_ms->>'amount')::numeric;
    END LOOP;
    IF round(v_ms_sum, 2) <> round(v_expected_price, 2) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Milestones total must equal order amount');
    END IF;
  END IF;

  SELECT balance_withdrawable, wallet_balance INTO v_balance, v_wallet
  FROM public.profiles
  WHERE user_id = v_buyer
  FOR UPDATE;

  IF NOT FOUND OR COALESCE(v_balance, 0) < v_expected_price OR COALESCE(v_wallet, 0) < v_expected_price THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient available NC balance');
  END IF;

  v_platform_fee := round(v_expected_price * 0.05, 2);
  v_deadline := now() + make_interval(days => v_expected_delivery_days);

  UPDATE public.profiles
  SET balance_withdrawable = balance_withdrawable - v_expected_price,
      wallet_balance = COALESCE(wallet_balance, 0) - v_expected_price,
      updated_at = now()
  WHERE user_id = v_buyer;

  INSERT INTO public.gig_orders(
    gig_id, buyer_id, seller_id, title, description, amount, platform_fee,
    status, delivery_deadline, buyer_notes
  )
  VALUES (
    p_gig_id, v_buyer, p_seller_id,
    CASE WHEN v_tier IS NULL THEN trim(p_title) ELSE upper(v_tier) || ' • ' || trim(p_title) END,
    p_description, v_expected_price, v_platform_fee, 'pending', v_deadline, p_description
  )
  RETURNING id INTO v_order_id;

  INSERT INTO private.gig_order_escrow_holds(
    order_id, buyer_id, seller_id, amount, remaining_amount, state
  )
  VALUES (v_order_id, v_buyer, p_seller_id, v_expected_price, v_expected_price, 'held');

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (
    v_buyer, 'gig_order_hold', -v_expected_price, 'completed',
    'Gig order escrow: ' || trim(p_title),
    jsonb_build_object('order_id', v_order_id, 'gig_id', p_gig_id, 'seller_id', p_seller_id, 'tier', v_tier)
  );

  IF p_milestones IS NOT NULL AND jsonb_array_length(p_milestones) > 0 THEN
    FOR v_ms IN SELECT * FROM jsonb_array_elements(p_milestones) LOOP
      v_idx := v_idx + 1;
      INSERT INTO public.project_milestones(order_id, title, description, amount, due_date, status, order_index)
      VALUES (
        v_order_id,
        COALESCE(NULLIF(v_ms->>'title', ''), 'Milestone ' || v_idx),
        v_ms->>'description',
        (v_ms->>'amount')::numeric,
        NULLIF(v_ms->>'due_date', '')::timestamptz,
        'pending',
        v_idx
      );
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'order_id', v_order_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.place_gig_order(uuid, uuid, text, text, numeric, integer, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_gig_order(uuid, uuid, text, text, numeric, integer, text, jsonb) TO authenticated;
