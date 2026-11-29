-- Make personal referral attribution single-use and rewards atomic.
-- Internal SECURITY DEFINER logic stays in the non-exposed private schema.
-- The public RPC wrappers are SECURITY INVOKER and callable only by service_role.

DROP TRIGGER IF EXISTS check_referral_reward_trigger ON public.profiles;

-- These legacy SECURITY DEFINER routines are trigger helpers, not public RPCs.
-- Keep the profile insert trigger working while removing direct API execution.
REVOKE ALL ON FUNCTION public.assign_referral_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_referral_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_referral_reward() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Users can create referrals they are part of" ON public.referrals;
DROP POLICY IF EXISTS "Users can insert their own referrals" ON public.referrals;

-- Live-project inspection found no duplicate referee_id values. This index
-- enforces the one-referrer-per-account rule at the database level.
CREATE UNIQUE INDEX IF NOT EXISTS referrals_one_referrer_per_referee
  ON public.referrals (referee_id);

CREATE OR REPLACE FUNCTION private.create_pending_referral(
  p_referrer_id UUID,
  p_referee_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_profile_id UUID;
BEGIN
  IF p_referrer_id IS NULL OR p_referee_id IS NULL OR p_referrer_id = p_referee_id THEN
    RAISE EXCEPTION 'Cannot refer yourself';
  END IF;

  -- Serialize attempts for the same new account, including simultaneous requests.
  SELECT user_id INTO v_profile_id
  FROM public.profiles
  WHERE user_id = p_referee_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Referee profile not found'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_referrer_id) THEN
    RAISE EXCEPTION 'Referrer profile not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.referrals WHERE referee_id = p_referee_id) THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.referrals (referrer_id, referee_id, status, points_earned)
  VALUES (p_referrer_id, p_referee_id, 'pending', 0);

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION private.complete_pending_referral_reward(p_referee_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_referral public.referrals%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_reward CONSTANT NUMERIC := 50;
BEGIN
  -- Lock the referee profile first, matching create_pending_referral() and
  -- the profile trigger's lock order to avoid referral/profile deadlocks.
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = p_referee_id
  FOR UPDATE;

  IF NOT FOUND THEN RETURN FALSE; END IF;

  SELECT * INTO v_referral
  FROM public.referrals
  WHERE referee_id = p_referee_id AND status = 'pending'
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN RETURN FALSE; END IF;

  IF NULLIF(BTRIM(v_profile.full_name), '') IS NULL
    OR NULLIF(BTRIM(v_profile.profession), '') IS NULL
    OR NULLIF(BTRIM(v_profile.phone_number), '') IS NULL
    OR NULLIF(BTRIM(v_profile.bio), '') IS NULL
    OR NULLIF(BTRIM(v_profile.state_name), '') IS NULL
    OR NULLIF(BTRIM(v_profile.lga_name), '') IS NULL
  THEN
    RETURN FALSE;
  END IF;

  -- All reward effects commit or roll back together. The pending-row lock and
  -- status transition make repeated calls safe and prevent duplicate credits.
  UPDATE public.referrals
  SET status = 'completed',
      points_earned = 50,
      completed_at = now()
  WHERE id = v_referral.id AND status = 'pending';

  IF NOT FOUND THEN RETURN FALSE; END IF;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) + v_reward
  WHERE user_id IN (v_referral.referee_id, v_referral.referrer_id);

  IF (SELECT COUNT(*) FROM public.profiles
      WHERE user_id IN (v_referral.referee_id, v_referral.referrer_id)) <> 2 THEN
    RAISE EXCEPTION 'Referral reward account missing';
  END IF;

  INSERT INTO public.wallet_transactions (user_id, kind, amount, status, reference)
  VALUES
    (v_referral.referee_id, 'referral_reward', v_reward, 'completed', 'Referral reward - new user completed profile'),
    (v_referral.referrer_id, 'referral_reward', v_reward, 'completed', 'Referral reward - invited user completed profile');

  INSERT INTO public.notifications (user_id, title, message, type)
  VALUES
    (v_referral.referrer_id, '🎉 Referral Completed!', 'Your referral completed their profile! You earned ₦50 NC.', 'referral');

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION private.try_complete_referral_after_profile_save()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.complete_pending_referral_reward(NEW.user_id);
  RETURN NEW;
END;
$$;

-- The Edge Function calls these wrappers with the service-role client.
-- They are invoker functions, not exposed SECURITY DEFINER endpoints.
CREATE OR REPLACE FUNCTION public.create_pending_referral(
  p_referrer_id UUID,
  p_referee_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, private
AS $$
  SELECT private.create_pending_referral(p_referrer_id, p_referee_id);
$$;

CREATE OR REPLACE FUNCTION public.complete_pending_referral_reward(p_referee_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, private
AS $$
  SELECT private.complete_pending_referral_reward(p_referee_id);
$$;

DROP TRIGGER IF EXISTS try_complete_referral_after_profile_save ON public.profiles;
CREATE TRIGGER try_complete_referral_after_profile_save
AFTER INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION private.try_complete_referral_after_profile_save();

GRANT USAGE ON SCHEMA private TO service_role;
REVOKE ALL ON FUNCTION private.create_pending_referral(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.complete_pending_referral_reward(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.try_complete_referral_after_profile_save() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.create_pending_referral(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION private.complete_pending_referral_reward(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.create_pending_referral(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_pending_referral_reward(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_pending_referral(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_pending_referral_reward(UUID) TO service_role;

COMMENT ON FUNCTION public.complete_pending_referral_reward(UUID) IS
  'Service-role-only wrapper for the internal atomic referral reward operation.';
