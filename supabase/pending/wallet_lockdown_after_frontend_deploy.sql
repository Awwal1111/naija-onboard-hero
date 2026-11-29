-- WALLET LOCKDOWN
--
-- APPLY ONLY AFTER (1) migration 20261128230000_wallet_server_side_rpcs.sql is
-- applied and (2) the frontend that calls those RPCs is deployed.
-- Applying this earlier breaks the old browser flows that still write balances,
-- the ledger and verification state directly.
--
-- Supersedes (and replaces) the staged files
--   guard_profile_sensitive_fields.sql and lock_down_increment_wallet_balance.sql.
-- Production already enforces "no balance INCREASES from the browser"; this
-- finishes the job.

------------------------------------------------------------------------------
-- 1. Balances: the browser may not change them at all (increase OR decrease).
--    Every legitimate change now goes through a SECURITY DEFINER function, whose
--    current_user is the function owner, so this check does not apply to it.
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_wallet_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF COALESCE(NEW.wallet_balance,0) <> 0
         OR COALESCE(NEW.balance_withdrawable,0) <> 0
         OR COALESCE(NEW.balance_non_withdrawable,0) <> 0 THEN
        RAISE EXCEPTION 'Wallet balances cannot be set from the client' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
       OR NEW.balance_withdrawable IS DISTINCT FROM OLD.balance_withdrawable
       OR NEW.balance_non_withdrawable IS DISTINCT FROM OLD.balance_non_withdrawable THEN
      RAISE EXCEPTION 'Wallet balances can only be changed by trusted platform operations'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

------------------------------------------------------------------------------
-- 2. Verification state and streak: a user must not be able to mark their own
--    verification fee as paid (or their verification as submitted/verified), or
--    set their own streak. Admins keep access (AdminExpertVerification), as in
--    guard_profile_privilege_fields.
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_verification_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_is_admin boolean := COALESCE(public.is_admin_user(), false);
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND auth.uid() IS NOT NULL
     AND NOT v_is_admin
  THEN
    IF TG_OP = 'INSERT' THEN
      IF COALESCE(NEW.verification_status, 'unverified') <> 'unverified'
         OR COALESCE(NEW.verification_payment_status, 'not_paid') <> 'not_paid'
         OR COALESCE(NEW.current_streak, 0) <> 0
         OR COALESCE(NEW.login_count, 0) <> 0 THEN
        RAISE EXCEPTION 'Verification and streak fields require trusted platform operations'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verification_payment_status IS DISTINCT FROM OLD.verification_payment_status
       OR NEW.current_streak IS DISTINCT FROM OLD.current_streak
       OR NEW.login_count IS DISTINCT FROM OLD.login_count THEN
      RAISE EXCEPTION 'Verification and streak fields require trusted platform operations'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_profile_verification_state ON public.profiles;
CREATE TRIGGER trg_guard_profile_verification_state
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_verification_state();

------------------------------------------------------------------------------
-- 3. increment_wallet_balance: no browser caller remains (the NC games were
--    retired). Only the service role (validate-referral) may call it.
------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.increment_wallet_balance(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_wallet_balance(uuid, numeric) TO service_role;

------------------------------------------------------------------------------
-- 4. Ledger: append-only AND server-written. Users can read their own rows but
--    can no longer insert (forge) history. (UPDATE/DELETE were already revoked.)
------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Wallet insert by owner" ON public.wallet_transactions;
DROP POLICY IF EXISTS "wallet_owner_insert" ON public.wallet_transactions;
REVOKE INSERT ON public.wallet_transactions FROM anon, authenticated;

------------------------------------------------------------------------------
-- 5. Tables whose rows now come only from the RPCs / retired features
------------------------------------------------------------------------------
REVOKE INSERT ON public.donations FROM anon, authenticated;
REVOKE INSERT ON public.daily_signins FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.game_sessions FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.predictor_bets FROM anon, authenticated;
