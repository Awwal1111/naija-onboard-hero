-- Profile boosts require the separately paid and admin-approved Verified Expert status.
-- is_expert/expert_verified_at only indicate approval of the base Expert application.
CREATE OR REPLACE FUNCTION public.boost_expert_profile(
  p_amount numeric,
  p_duration_days integer,
  p_package_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_expert boolean;
  v_verification_status text;
  v_wallet_balance numeric;
  v_balance_withdrawable numeric;
  v_balance_non_withdrawable numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
  v_boost_end timestamptz;
  v_current_expiry timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 OR p_amount <> round(p_amount, 2) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid boost amount');
  END IF;

  IF p_duration_days NOT IN (1, 7, 30) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid duration');
  END IF;

  SELECT p.is_expert, p.verification_status, p.wallet_balance,
         p.balance_withdrawable, p.balance_non_withdrawable, p.boost_expires_at
  INTO v_is_expert, v_verification_status, v_wallet_balance,
       v_balance_withdrawable, v_balance_non_withdrawable, v_current_expiry
  FROM public.profiles p
  WHERE p.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF NOT COALESCE(v_is_expert, false) OR v_verification_status IS DISTINCT FROM 'verified' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Complete paid Verified Expert review before boosting your profile');
  END IF;

  IF COALESCE(v_wallet_balance, 0) < p_amount
     OR COALESCE(v_balance_withdrawable, 0) + COALESCE(v_balance_non_withdrawable, 0) < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  IF COALESCE(v_balance_withdrawable, 0) >= p_amount THEN
    v_deduct_withdrawable := p_amount;
    v_deduct_non_withdrawable := 0;
  ELSE
    v_deduct_withdrawable := GREATEST(COALESCE(v_balance_withdrawable, 0), 0);
    v_deduct_non_withdrawable := p_amount - v_deduct_withdrawable;
  END IF;

  IF v_current_expiry IS NOT NULL AND v_current_expiry > now() THEN
    v_boost_end := v_current_expiry + (p_duration_days || ' days')::interval;
  ELSE
    v_boost_end := now() + (p_duration_days || ' days')::interval;
  END IF;

  UPDATE public.profiles
  SET wallet_balance = wallet_balance - p_amount,
      balance_withdrawable = GREATEST(balance_withdrawable - v_deduct_withdrawable, 0),
      balance_non_withdrawable = GREATEST(balance_non_withdrawable - v_deduct_non_withdrawable, 0),
      is_boosted = true,
      boost_expires_at = v_boost_end,
      updated_at = now()
  WHERE user_id = v_user_id;

  INSERT INTO public.wallet_transactions(user_id, currency, kind, amount, status, reference, metadata)
  VALUES (
    v_user_id, 'NC', 'expert_boost', -p_amount, 'completed',
    'Expert Boost - ' || COALESCE(p_package_name, p_duration_days || ' days'),
    jsonb_build_object('duration_days', p_duration_days, 'source', 'verified_expert_profile_boost')
  );

  RETURN jsonb_build_object('success', true, 'expires_at', v_boost_end, 'amount_paid', p_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.boost_expert_profile(numeric, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.boost_expert_profile(numeric, integer, text) TO authenticated;
