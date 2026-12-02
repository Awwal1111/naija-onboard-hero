-- Remove the legacy caller-supplied-user overload; all clients use the auth.uid()-bound RPC.
DROP FUNCTION IF EXISTS public.pay_expert_verification_fee(uuid);

-- Secure the existing 5,000 NC expert-verification payment and admin review.
-- Payment is debited and recorded atomically; browser clients cannot forge paid status.

CREATE OR REPLACE FUNCTION public.pay_expert_verification_fee()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_wallet numeric;
  v_withdrawable numeric;
  v_payment_status text;
  v_payment_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT wallet_balance, balance_withdrawable, verification_payment_status
  INTO v_wallet, v_withdrawable, v_payment_status
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = v_user AND is_expert = true
      AND verification_status = 'submitted'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submit your expert verification application before paying');
  END IF;

  -- Idempotency: an existing completed payment is never charged again.
  SELECT id INTO v_payment_id
  FROM public.expert_verification_payments
  WHERE user_id = v_user AND status = 'completed' AND amount = 5000
  ORDER BY completed_at DESC NULLS LAST, created_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.profiles
    SET verification_payment_status = 'paid'
    WHERE user_id = v_user;
    RETURN jsonb_build_object('success', true, 'already_paid', true, 'payment_id', v_payment_id);
  END IF;

  IF v_payment_status = 'paid' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Your payment is marked as paid but has no matching completed payment record. Please contact support before trying again.');
  END IF;

  IF COALESCE(v_wallet, 0) < 5000 OR COALESCE(v_withdrawable, 0) < 5000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient withdrawable NC balance');
  END IF;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) - 5000,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) - 5000,
      verification_payment_status = 'paid',
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.expert_verification_payments(
    user_id, amount, status, payment_method, completed_at
  )
  VALUES (v_user, 5000, 'completed', 'wallet', now())
  RETURNING id INTO v_payment_id;

  INSERT INTO public.wallet_transactions(
    user_id, amount, currency, kind, status, reference, metadata
  )
  VALUES (
    v_user, -5000, 'NC', 'expert_verification_fee', 'completed',
    'Expert verification fee (5,000 NC)',
    jsonb_build_object('expert_verification_payment_id', v_payment_id, 'source', 'trusted_rpc')
  );

  RETURN jsonb_build_object('success', true, 'already_paid', false, 'payment_id', v_payment_id, 'amount', 5000);
END;
$$;

REVOKE ALL ON FUNCTION public.pay_expert_verification_fee() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pay_expert_verification_fee() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_expert_verification(
  p_user_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_status IS NULL OR p_status NOT IN ('verified', 'unverified') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid verification review');
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_profile.is_expert IS DISTINCT FROM true THEN
    RETURN jsonb_build_object('success', false, 'error', 'Approved expert profile not found');
  END IF;
  IF v_profile.verification_status IS DISTINCT FROM 'submitted' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This application is not awaiting review');
  END IF;

  IF p_status = 'verified' THEN
    IF v_profile.verification_payment_status IS DISTINCT FROM 'paid'
      OR NOT EXISTS (
        SELECT 1 FROM public.expert_verification_payments
        WHERE user_id = p_user_id
          AND status = 'completed'
          AND amount = 5000
      )
    THEN
      RETURN jsonb_build_object('success', false, 'error', 'A confirmed 5,000 NC payment is required before approval');
    END IF;
  END IF;

  UPDATE public.profiles
  SET verification_status = p_status,
      verification_reviewed_at = now(),
      verification_reviewed_by = auth.uid()
  WHERE user_id = p_user_id;

  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_expert_verification(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_expert_verification(uuid, text) TO authenticated;

-- Remove client-side payment-record writes. Own/admin SELECT policies remain.
DROP POLICY IF EXISTS "Users can create their own verification payments" ON public.expert_verification_payments;
DROP POLICY IF EXISTS "Admins can update verification payments" ON public.expert_verification_payments;
REVOKE INSERT, UPDATE, DELETE ON public.expert_verification_payments FROM anon, authenticated;

-- Protect payment and final review state from browser-side profile updates.
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_is_admin boolean := COALESCE(public.is_admin_user(), false);
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND auth.uid() IS NOT NULL
     AND NOT v_is_admin
  THEN
    IF TG_OP = 'INSERT' THEN
      IF COALESCE(NEW.is_expert, false)
        OR NEW.expert_verified_at IS NOT NULL
        OR COALESCE(NEW.is_premium, false)
        OR NEW.premium_expires_at IS NOT NULL
        OR COALESCE(NEW.is_boosted, false)
        OR NEW.boost_expires_at IS NOT NULL
        OR COALESCE(NEW.business_verified, false)
        OR COALESCE(NEW.email_verified, false)
        OR COALESCE(NEW.email_confirmed, false)
        OR COALESCE(NEW.phone_verified, false)
        OR COALESCE(NEW.face_verified, false)
        OR NEW.face_verified_at IS NOT NULL
        OR COALESCE(NEW.identity_verified, false)
        OR NEW.identity_verified_at IS NOT NULL
        OR COALESCE(NEW.verification_level, 'none') <> 'none'
        OR COALESCE(NEW.verification_status, 'unverified') <> 'unverified'
        OR COALESCE(NEW.verification_payment_status, 'not_paid') <> 'not_paid'
        OR NEW.verification_reviewed_at IS NOT NULL
        OR NEW.verification_reviewed_by IS NOT NULL
        OR COALESCE(NEW.expert_level, 'new') <> 'new'
        OR NEW.partner_id IS NOT NULL
        OR COALESCE(NEW.connections_count, 0) <> 0
        OR COALESCE(NEW.completed_jobs_count, 0) <> 0
        OR COALESCE(NEW.average_rating, 0) <> 0
        OR COALESCE(NEW.rating_count, 0) <> 0
        OR COALESCE(NEW.total_earnings, 0) <> 0
        OR COALESCE(NEW.total_transactions, 0) <> 0
        OR NEW.premium_subscribed_at IS NOT NULL
        OR COALESCE(NEW.risk_score, 0) <> 0
        OR COALESCE(NEW.last_celo_balance, 0) <> 0
        OR COALESCE(NEW.last_cusd_balance, 0) <> 0
        OR COALESCE(NEW.last_usdt_balance, 0) <> 0
      THEN
        RAISE EXCEPTION 'Privilege, trust, and computed profile fields require trusted platform operations'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.is_expert IS DISTINCT FROM OLD.is_expert
        OR NEW.expert_verified_at IS DISTINCT FROM OLD.expert_verified_at
        OR NEW.is_premium IS DISTINCT FROM OLD.is_premium
        OR NEW.premium_expires_at IS DISTINCT FROM OLD.premium_expires_at
        OR NEW.is_boosted IS DISTINCT FROM OLD.is_boosted
        OR NEW.boost_expires_at IS DISTINCT FROM OLD.boost_expires_at
        OR NEW.business_verified IS DISTINCT FROM OLD.business_verified
        OR NEW.email_verified IS DISTINCT FROM OLD.email_verified
        OR NEW.email_confirmed IS DISTINCT FROM OLD.email_confirmed
        OR NEW.phone_verified IS DISTINCT FROM OLD.phone_verified
        OR NEW.face_verified IS DISTINCT FROM OLD.face_verified
        OR NEW.face_verified_at IS DISTINCT FROM OLD.face_verified_at
        OR NEW.identity_verified IS DISTINCT FROM OLD.identity_verified
        OR NEW.identity_verified_at IS DISTINCT FROM OLD.identity_verified_at
        OR NEW.verification_level IS DISTINCT FROM OLD.verification_level
        OR NEW.verification_payment_status IS DISTINCT FROM OLD.verification_payment_status
        OR NEW.verification_reviewed_at IS DISTINCT FROM OLD.verification_reviewed_at
        OR NEW.verification_reviewed_by IS DISTINCT FROM OLD.verification_reviewed_by
        OR (NEW.verification_status IS DISTINCT FROM OLD.verification_status
            AND (NEW.verification_status NOT IN ('submitted', 'unverified')
                 OR OLD.verification_status = 'verified'
                 OR (NEW.verification_status = 'submitted' AND NEW.is_expert IS DISTINCT FROM true)))
        OR NEW.expert_level IS DISTINCT FROM OLD.expert_level
        OR NEW.partner_id IS DISTINCT FROM OLD.partner_id
        OR NEW.connections_count IS DISTINCT FROM OLD.connections_count
        OR NEW.completed_jobs_count IS DISTINCT FROM OLD.completed_jobs_count
        OR NEW.average_rating IS DISTINCT FROM OLD.average_rating
        OR NEW.rating_count IS DISTINCT FROM OLD.rating_count
        OR NEW.total_earnings IS DISTINCT FROM OLD.total_earnings
        OR NEW.total_transactions IS DISTINCT FROM OLD.total_transactions
        OR NEW.premium_subscribed_at IS DISTINCT FROM OLD.premium_subscribed_at
        OR NEW.risk_score IS DISTINCT FROM OLD.risk_score
        OR NEW.last_celo_balance IS DISTINCT FROM OLD.last_celo_balance
        OR NEW.last_cusd_balance IS DISTINCT FROM OLD.last_cusd_balance
        OR NEW.last_usdt_balance IS DISTINCT FROM OLD.last_usdt_balance
      THEN
        RAISE EXCEPTION 'Privilege, trust, and computed profile fields require trusted platform operations'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
