-- Wallet-backed promotion for independently sourced Local Daily Jobs.
-- A promotion boosts visibility of the vacancy on NaijaLancers only; applications
-- continue to go to the original employer/application URL.
ALTER TABLE public.external_job_listings
  ADD COLUMN IF NOT EXISTS boost_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS boosted_at timestamptz,
  ADD COLUMN IF NOT EXISTS boost_expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.boost_external_job_listing(
  p_external_job_id uuid,
  p_amount numeric,
  p_duration_days integer DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_title text;
  v_status text;
  v_expires_at timestamptz;
  v_total numeric;
  v_wallet_balance numeric;
  v_withdrawable numeric;
  v_non_withdrawable numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_amount IS NULL OR p_amount < 200 OR p_amount > 1000000 OR p_amount <> round(p_amount, 2) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Boost amount must be between ₦200 and ₦1,000,000');
  END IF;
  IF p_duration_days IS NULL OR p_duration_days NOT IN (1, 7, 30) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Duration must be 1, 7, or 30 days');
  END IF;

  SELECT title, status, COALESCE(boost_amount, 0), boost_expires_at
    INTO v_title, v_status, v_total, v_expires_at
    FROM public.external_job_listings
   WHERE id = p_external_job_id
     AND (expires_at IS NULL OR expires_at > now())
   FOR UPDATE;
  IF NOT FOUND OR v_status IS DISTINCT FROM 'published' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This external job is no longer available for promotion');
  END IF;

  SELECT wallet_balance, balance_withdrawable, balance_non_withdrawable
    INTO v_wallet_balance, v_withdrawable, v_non_withdrawable
    FROM public.profiles WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;
  IF COALESCE(v_wallet_balance, 0) < p_amount
     OR COALESCE(v_withdrawable, 0) + COALESCE(v_non_withdrawable, 0) < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  v_deduct_withdrawable := LEAST(GREATEST(COALESCE(v_withdrawable, 0), 0), p_amount);
  v_deduct_non_withdrawable := p_amount - v_deduct_withdrawable;
  UPDATE public.profiles
     SET wallet_balance = wallet_balance - p_amount,
         balance_withdrawable = GREATEST(balance_withdrawable - v_deduct_withdrawable, 0),
         balance_non_withdrawable = GREATEST(balance_non_withdrawable - v_deduct_non_withdrawable, 0),
         updated_at = now()
   WHERE user_id = v_user_id;

  v_total := v_total + p_amount;
  v_expires_at := CASE WHEN v_expires_at > now()
    THEN v_expires_at + make_interval(days => p_duration_days)
    ELSE now() + make_interval(days => p_duration_days) END;

  UPDATE public.external_job_listings
     SET boost_amount = v_total, boosted_at = now(), boost_expires_at = v_expires_at, updated_at = now()
   WHERE id = p_external_job_id;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (v_user_id, 'external_job_boost', -p_amount, 'completed',
    'Boost for external job: ' || LEFT(COALESCE(v_title, p_external_job_id::text), 50),
    jsonb_build_object('external_job_id', p_external_job_id, 'duration_days', p_duration_days));

  RETURN jsonb_build_object('success', true, 'amount_paid', p_amount,
    'new_total_boost', v_total, 'expires_at', v_expires_at);
END;
$function$;

REVOKE ALL ON FUNCTION public.boost_external_job_listing(uuid, numeric, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boost_external_job_listing(uuid, numeric, integer) TO authenticated;

COMMENT ON FUNCTION public.boost_external_job_listing(uuid, numeric, integer) IS
  'Charges the authenticated user wallet atomically to promote a published external vacancy inside NaijaLancers. Does not change the original application destination.';
