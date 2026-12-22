-- Add wallet-backed promotion support for employer job posts.
-- This migration is intentionally applied through the normal reviewed deployment process.
ALTER TABLE public.job_posts
  ADD COLUMN IF NOT EXISTS boost_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS boosted_at timestamptz,
  ADD COLUMN IF NOT EXISTS boost_expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.boost_job_post(
  p_job_post_id uuid,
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
  v_owner_id uuid;
  v_title text;
  v_wallet_balance numeric;
  v_withdrawable numeric;
  v_non_withdrawable numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
  v_new_total numeric;
  v_new_expiry timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  IF p_amount IS NULL OR p_amount < 200 OR p_amount > 1000000
     OR p_amount <> round(p_amount, 2) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Boost amount must be between ₦200 and ₦1,000,000');
  END IF;

  IF p_duration_days NOT IN (1, 7, 30) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Duration must be 1, 7, or 30 days');
  END IF;

  SELECT user_id, title, COALESCE(boost_amount, 0), boost_expires_at
    INTO v_owner_id, v_title, v_new_total, v_new_expiry
    FROM public.job_posts
   WHERE id = p_job_post_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Job post not found');
  END IF;

  IF v_owner_id IS DISTINCT FROM v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only promote your own job posts');
  END IF;

  SELECT wallet_balance, balance_withdrawable, balance_non_withdrawable
    INTO v_wallet_balance, v_withdrawable, v_non_withdrawable
    FROM public.profiles
   WHERE user_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF COALESCE(v_wallet_balance, 0) < p_amount
     OR COALESCE(v_withdrawable, 0) + COALESCE(v_non_withdrawable, 0) < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  IF COALESCE(v_withdrawable, 0) >= p_amount THEN
    v_deduct_withdrawable := p_amount;
    v_deduct_non_withdrawable := 0;
  ELSE
    v_deduct_withdrawable := GREATEST(COALESCE(v_withdrawable, 0), 0);
    v_deduct_non_withdrawable := p_amount - v_deduct_withdrawable;
  END IF;

  UPDATE public.profiles
     SET wallet_balance = wallet_balance - p_amount,
         balance_withdrawable = GREATEST(balance_withdrawable - v_deduct_withdrawable, 0),
         balance_non_withdrawable = GREATEST(balance_non_withdrawable - v_deduct_non_withdrawable, 0),
         updated_at = now()
   WHERE user_id = v_user_id;

  v_new_total := v_new_total + p_amount;
  SELECT CASE
    WHEN boost_expires_at IS NOT NULL AND boost_expires_at > now()
      THEN boost_expires_at + make_interval(days => p_duration_days)
    ELSE now() + make_interval(days => p_duration_days)
  END
    INTO v_new_expiry
    FROM public.job_posts
   WHERE id = p_job_post_id;

  UPDATE public.job_posts
     SET boost_amount = v_new_total,
         boosted_at = now(),
         boost_expires_at = v_new_expiry,
         featured = true,
         updated_at = now()
   WHERE id = p_job_post_id;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (
    v_user_id, 'job_post_boost', -p_amount, 'completed',
    'Boost for job: ' || COALESCE(LEFT(v_title, 50), p_job_post_id::text),
    jsonb_build_object('job_post_id', p_job_post_id, 'duration_days', p_duration_days)
  );

  RETURN jsonb_build_object(
    'success', true,
    'amount_paid', p_amount,
    'new_total_boost', v_new_total,
    'expires_at', v_new_expiry
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.boost_job_post(uuid, numeric, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boost_job_post(uuid, numeric, integer) TO authenticated;
