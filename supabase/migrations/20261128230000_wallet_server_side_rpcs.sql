-- Server-side RPCs for every browser-side wallet/profile writer.
--
-- SAFE TO APPLY BEFORE THE FRONTEND DEPLOY: this file only ADDS functions and
-- restates the guards that already exist in production (they were hotfixed
-- directly on the live project and were missing from the repo). It does not
-- revoke anything the current frontend still depends on.
--
-- Apply supabase/pending/wallet_lockdown_after_frontend_deploy.sql only AFTER the
-- matching frontend is live.
--
-- Conventions (same as purchase_digital_product):
--   * SECURITY DEFINER, search_path pinned to ''
--   * identity comes from auth.uid(), never from a parameter
--   * the profile row is locked FOR UPDATE before any balance is read
--   * ledger rows are written in the same transaction as the balance change

------------------------------------------------------------------------------
-- A. Restate the guards that already exist in production (no behaviour change)
------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_profile_wallet_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF COALESCE(NEW.wallet_balance,0) <> 0
         OR COALESCE(NEW.balance_withdrawable,0) <> 0
         OR COALESCE(NEW.balance_non_withdrawable,0) <> 0 THEN
        RAISE EXCEPTION 'Wallet balances cannot be set from the client' USING ERRCODE = '42501';
      END IF;
    ELSIF COALESCE(NEW.wallet_balance,0) > COALESCE(OLD.wallet_balance,0)
       OR COALESCE(NEW.balance_withdrawable,0) > COALESCE(OLD.balance_withdrawable,0)
       OR COALESCE(NEW.balance_non_withdrawable,0) > COALESCE(OLD.balance_non_withdrawable,0) THEN
      RAISE EXCEPTION 'Wallet balances cannot be increased from the client' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS profiles_guard_wallet_insert ON public.profiles;
CREATE TRIGGER profiles_guard_wallet_insert
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_wallet_columns();

DROP TRIGGER IF EXISTS profiles_guard_wallet_update ON public.profiles;
CREATE TRIGGER profiles_guard_wallet_update
  BEFORE UPDATE OF wallet_balance, balance_withdrawable, balance_non_withdrawable ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_wallet_columns();

CREATE OR REPLACE FUNCTION public.guard_profile_privilege_fields()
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
        OR NEW.verification_reviewed_at IS DISTINCT FROM OLD.verification_reviewed_at
        OR NEW.verification_reviewed_by IS DISTINCT FROM OLD.verification_reviewed_by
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

DROP TRIGGER IF EXISTS trg_guard_profile_privilege_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_privilege_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_fields();

-- Production already has this hardened body; the repo's 2025-09-07 version was
-- an unauthenticated SECURITY DEFINER credit. Users may only debit themselves;
-- credits require the service role (validate-referral).
CREATE OR REPLACE FUNCTION public.increment_wallet_balance(target_user_id uuid, amount_to_add numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text := COALESCE(auth.role(), current_setting('request.jwt.claim.role', true));
BEGIN
  IF v_role IS DISTINCT FROM 'service_role' THEN
    IF auth.uid() IS NULL OR auth.uid() <> target_user_id THEN
      RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
    END IF;
    IF amount_to_add IS NULL OR amount_to_add > 0 THEN
      RAISE EXCEPTION 'Credits must be issued server-side' USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE public.profiles
  SET wallet_balance = wallet_balance + amount_to_add
  WHERE user_id = target_user_id
    AND wallet_balance + amount_to_add >= 0;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient balance or user not found';
  END IF;
END;
$function$;

------------------------------------------------------------------------------
-- B. Spin wheel: the dice are rolled on the server
------------------------------------------------------------------------------
-- Same cost and odds as the old browser code (70% nothing, 20% 5, 9% 10, 1% 100).
-- Cost comes from non-withdrawable first, then withdrawable; winnings go to
-- withdrawable. (The browser version refunded the entry fee whenever the cost was
-- paid from the withdrawable bucket and the player won, because it wrote a stale
-- balance. This version cannot do that.)
CREATE OR REPLACE FUNCTION public.play_spin_wheel()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  c_cost constant numeric := 10;
  v_wallet numeric;
  v_wd numeric;
  v_nwd numeric;
  v_from_nwd numeric := 0;
  v_from_wd numeric := 0;
  v_roll numeric;
  v_win numeric := 0;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT COALESCE(wallet_balance,0), COALESCE(balance_withdrawable,0), COALESCE(balance_non_withdrawable,0)
  INTO v_wallet, v_wd, v_nwd
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  IF v_wallet >= c_cost AND v_nwd >= c_cost THEN
    v_from_nwd := c_cost;
  ELSIF v_wallet >= c_cost AND v_wd >= c_cost THEN
    v_from_wd := c_cost;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance',
                              'needed', c_cost, 'available', GREATEST(v_nwd, v_wd));
  END IF;

  -- uniform in [0,1) from 32 random bits of a v4 UUID (CSPRNG-backed)
  v_roll := (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint)::numeric
            / 4294967296::numeric;

  IF v_roll > 0.99 THEN
    v_win := 100;
  ELSIF v_roll > 0.91 THEN
    v_win := 10;
  ELSIF v_roll > 0.70 THEN
    v_win := 5;
  END IF;

  UPDATE public.profiles
  SET wallet_balance = v_wallet - c_cost + v_win,
      balance_non_withdrawable = COALESCE(balance_non_withdrawable,0) - v_from_nwd,
      balance_withdrawable = COALESCE(balance_withdrawable,0) - v_from_wd + v_win,
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference)
  VALUES (v_user, 'game_loss', -c_cost, 'completed', 'Spin Wheel entry fee');

  IF v_win > 0 THEN
    INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference)
    VALUES (v_user, 'game_win', v_win, 'completed', 'Spin Wheel winnings');
  END IF;

  RETURN jsonb_build_object('success', true, 'winnings', v_win, 'cost', c_cost);
END;
$$;

------------------------------------------------------------------------------
-- C. Daily sign-in: reward and streak are computed on the server
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_daily_signin()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'utc')::date;
  v_cur integer;
  v_last date;
  v_streak integer := 1;
  v_reward numeric;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT COALESCE(current_streak, 0), last_signin_date
  INTO v_cur, v_last
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF EXISTS (SELECT 1 FROM public.daily_signins WHERE user_id = v_user AND signin_date = v_today) THEN
    RETURN jsonb_build_object('success', false, 'already_claimed', true,
                              'error', 'You have already signed in today');
  END IF;

  IF v_last = v_today - 1 THEN
    v_streak := v_cur + 1;
    IF v_streak > 7 THEN v_streak := 1; END IF;
  END IF;

  v_reward := v_streak * 5;   -- 5, 10, ... 35 NC

  INSERT INTO public.daily_signins(user_id, signin_date, reward_amount, streak_count, streak_bonus)
  VALUES (v_user, v_today, v_reward, v_streak, CASE WHEN v_streak > 1 THEN v_reward - 5 ELSE 0 END);

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance,0) + v_reward,
      balance_non_withdrawable = COALESCE(balance_non_withdrawable,0) + v_reward,
      current_streak = v_streak,
      last_signin_date = v_today,
      updated_at = now()
  WHERE user_id = v_user;

  RETURN jsonb_build_object('success', true, 'streak', v_streak, 'reward', v_reward);
END;
$$;

------------------------------------------------------------------------------
-- D. Donations
------------------------------------------------------------------------------
-- Spends non-withdrawable first, then withdrawable. The donation is credited to
-- the platform through credit_platform_revenue (the browser could not do this:
-- admin_wallet is admin-only, so the old flow debited donors and never credited
-- the platform).
CREATE OR REPLACE FUNCTION public.donate_to_platform(p_amount numeric, p_message text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_amt numeric := ROUND(COALESCE(p_amount, 0), 2);
  v_wallet numeric;
  v_wd numeric;
  v_nwd numeric;
  v_from_nwd numeric;
  v_from_wd numeric;
  v_donation uuid;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  IF v_amt <= 0 OR v_amt > 10000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  SELECT COALESCE(wallet_balance,0), COALESCE(balance_withdrawable,0), COALESCE(balance_non_withdrawable,0)
  INTO v_wallet, v_wd, v_nwd
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  v_from_nwd := LEAST(v_nwd, v_amt);
  v_from_wd := v_amt - v_from_nwd;
  IF v_wallet < v_amt OR v_wd < v_from_wd THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  UPDATE public.profiles
  SET wallet_balance = v_wallet - v_amt,
      balance_non_withdrawable = COALESCE(balance_non_withdrawable,0) - v_from_nwd,
      balance_withdrawable = COALESCE(balance_withdrawable,0) - v_from_wd,
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.donations(user_id, amount, message)
  VALUES (v_user, v_amt, NULLIF(left(btrim(COALESCE(p_message, '')), 500), ''))
  RETURNING id INTO v_donation;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (v_user, 'donation', -v_amt, 'completed', 'Donation to platform',
          jsonb_build_object('donation_id', v_donation));

  PERFORM public.credit_platform_revenue('donation', v_amt, v_user, v_donation::text, '{}'::jsonb);

  RETURN jsonb_build_object('success', true, 'amount', v_amt, 'donation_id', v_donation);
END;
$$;

------------------------------------------------------------------------------
-- E. Referral tasks: create (escrow the budget) and approve (pay the reward)
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_referral_task(
  p_title text, p_description text, p_reward numeric, p_total_slots integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_title text := btrim(COALESCE(p_title, ''));
  v_desc text := btrim(COALESCE(p_description, ''));
  v_total numeric;
  v_wallet numeric;
  v_wd numeric;
  v_task uuid;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  IF v_title = '' OR length(v_title) > 200 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid title');
  END IF;
  IF v_desc = '' OR length(v_desc) > 5000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid description');
  END IF;
  IF p_reward IS NULL OR p_reward < 20 OR p_reward > 1000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Minimum reward is 20 NC');
  END IF;
  IF p_total_slots IS NULL OR p_total_slots < 1 OR p_total_slots > 10000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid number of slots');
  END IF;

  v_total := p_reward * p_total_slots;

  SELECT COALESCE(wallet_balance,0), COALESCE(balance_withdrawable,0)
  INTO v_wallet, v_wd
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;
  IF v_wallet < v_total OR v_wd < v_total THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient withdrawable balance',
                              'needed', v_total);
  END IF;

  UPDATE public.profiles
  SET wallet_balance = v_wallet - v_total,
      balance_withdrawable = v_wd - v_total,
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.referral_tasks(title, description, reward, total_slots, done_slots,
                                    creator_id, is_admin_created, fee_paid, status)
  VALUES (v_title, v_desc, p_reward, p_total_slots, 0, v_user, false, v_total, 'active')
  RETURNING id INTO v_task;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (v_user, 'task_creation_fee', -v_total, 'completed',
          'Task creation: ' || v_title || ' (' || p_total_slots || ' slots x ' || p_reward || ' NC)',
          jsonb_build_object('task_id', v_task));

  RETURN jsonb_build_object('success', true, 'task_id', v_task, 'total_cost', v_total);
END;
$$;

-- Pays the submitter from the task budget. The creator already escrowed it at
-- creation (fee_paid); admin tasks are funded by the platform. The caller must be
-- the task creator or an admin, the reward and recipient come from the database,
-- and a submission can only be paid once.
CREATE OR REPLACE FUNCTION public.approve_referral_task_submission(
  p_submission_id uuid, p_comment text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean;
  v_sub public.referral_submissions%ROWTYPE;
  v_task public.referral_tasks%ROWTYPE;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  v_is_admin := COALESCE(public.is_admin_user(), false);

  SELECT * INTO v_sub FROM public.referral_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission not found');
  END IF;

  SELECT * INTO v_task FROM public.referral_tasks WHERE id = v_sub.task_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Task not found');
  END IF;

  IF NOT v_is_admin AND v_task.creator_id IS DISTINCT FROM v_caller THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;
  IF v_sub.user_id = v_caller THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot approve your own submission');
  END IF;
  IF v_sub.status IS DISTINCT FROM 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission is not pending');
  END IF;
  IF NOT v_is_admin AND COALESCE(v_task.done_slots, 0) >= COALESCE(v_task.total_slots, 1) THEN
    RETURN jsonb_build_object('success', false, 'error', 'All slots for this task are filled');
  END IF;
  IF v_task.reward IS NULL OR v_task.reward <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Task reward is invalid');
  END IF;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance,0) + v_task.reward,
      balance_withdrawable = COALESCE(balance_withdrawable,0) + v_task.reward,
      updated_at = now()
  WHERE user_id = v_sub.user_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Recipient wallet not found');
  END IF;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (v_sub.user_id, 'referral_task_reward', v_task.reward, 'completed',
          'Referral task reward: ' || v_task.title,
          jsonb_build_object('task_id', v_task.id, 'submission_id', v_sub.id));

  UPDATE public.referral_submissions
  SET status = 'approved',
      approved_by = v_caller,
      approved_at = now(),
      admin_comment = COALESCE(NULLIF(btrim(p_comment), ''),
        CASE WHEN v_is_admin THEN 'Task approved and reward credited'
             ELSE 'Approved by task creator' END),
      updated_at = now()
  WHERE id = v_sub.id;

  UPDATE public.referral_tasks
  SET done_slots = COALESCE(done_slots, 0) + 1, updated_at = now()
  WHERE id = v_task.id;

  RETURN jsonb_build_object('success', true, 'user_id', v_sub.user_id, 'reward', v_task.reward,
                            'task_title', v_task.title, 'proof_url', v_sub.proof_url);
END;
$$;

------------------------------------------------------------------------------
-- F. Expert verification: submit, and pay the fee (fee amount lives here)
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_expert_verification(p_description text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_status text;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT verification_status INTO v_status
  FROM public.profiles WHERE user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;
  IF v_status = 'verified' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Already verified');
  END IF;

  UPDATE public.profiles
  SET verification_status = 'submitted',
      verification_description = left(btrim(COALESCE(p_description, '')), 4000),
      verification_submitted_at = now(),
      updated_at = now()
  WHERE user_id = v_user;

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.pay_expert_verification_fee()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  c_fee constant numeric := 5000;
  v_wallet numeric;
  v_wd numeric;
  v_nwd numeric;
  v_paid text;
  v_from_nwd numeric;
  v_from_wd numeric;
  v_payment uuid;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT COALESCE(wallet_balance,0), COALESCE(balance_withdrawable,0),
         COALESCE(balance_non_withdrawable,0), verification_payment_status
  INTO v_wallet, v_wd, v_nwd, v_paid
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;
  IF v_paid = 'paid' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Verification fee already paid');
  END IF;

  v_from_nwd := LEAST(v_nwd, c_fee);
  v_from_wd := c_fee - v_from_nwd;
  IF v_wallet < c_fee OR v_wd < v_from_wd THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance', 'needed', c_fee);
  END IF;

  UPDATE public.profiles
  SET wallet_balance = v_wallet - c_fee,
      balance_non_withdrawable = COALESCE(balance_non_withdrawable,0) - v_from_nwd,
      balance_withdrawable = COALESCE(balance_withdrawable,0) - v_from_wd,
      verification_payment_status = 'paid',
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference)
  VALUES (v_user, 'expert_verification_fee', -c_fee, 'completed', 'Expert Verification Fee Payment');

  INSERT INTO public.expert_verification_payments(user_id, amount, status, payment_method, completed_at)
  VALUES (v_user, c_fee, 'completed', 'wallet', now())
  RETURNING id INTO v_payment;

  PERFORM public.credit_platform_revenue('expert_verification_fee', c_fee, v_user, v_payment::text, '{}'::jsonb);

  RETURN jsonb_build_object('success', true, 'amount', c_fee);
END;
$$;

------------------------------------------------------------------------------
-- G. Admin tools: reward/credit amounts are re-derived on the server
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_adjust_wallet(
  p_user_id uuid, p_amount numeric, p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_wallet numeric;
  v_wd numeric;
  v_new_wallet numeric;
  v_new_wd numeric;
BEGIN
  IF v_admin IS NULL OR NOT COALESCE(public.is_admin_user(), false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;
  IF p_amount IS NULL OR p_amount = 0 OR abs(p_amount) > 100000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  SELECT COALESCE(wallet_balance,0), COALESCE(balance_withdrawable,0)
  INTO v_wallet, v_wd
  FROM public.profiles
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found');
  END IF;

  v_new_wallet := v_wallet + p_amount;
  IF v_new_wallet < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Balance cannot go below zero');
  END IF;
  v_new_wd := GREATEST(0, v_wd + p_amount);

  UPDATE public.profiles
  SET wallet_balance = v_new_wallet, balance_withdrawable = v_new_wd, updated_at = now()
  WHERE user_id = p_user_id;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (p_user_id, CASE WHEN p_amount > 0 THEN 'admin_credit' ELSE 'admin_debit' END,
          p_amount, 'completed',
          COALESCE(NULLIF(left(btrim(p_reason), 500), ''),
                   CASE WHEN p_amount > 0 THEN 'Admin added funds' ELSE 'Admin removed funds' END),
          jsonb_build_object('admin_id', v_admin));

  RETURN jsonb_build_object('success', true, 'wallet_balance', v_new_wallet,
                            'balance_withdrawable', v_new_wd);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_approve_manual_deposit(
  p_deposit_id uuid, p_amount numeric, p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_dep public.manual_deposits%ROWTYPE;
BEGIN
  IF v_admin IS NULL OR NOT COALESCE(public.is_admin_user(), false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  SELECT * INTO v_dep FROM public.manual_deposits WHERE id = p_deposit_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Deposit not found');
  END IF;
  IF v_dep.status IS DISTINCT FROM 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Deposit is not pending');
  END IF;

  -- Credit first: if the wallet is missing the whole transaction (including the
  -- status change) rolls back, so a deposit can never be "approved" and unpaid.
  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance,0) + p_amount,
      balance_withdrawable = COALESCE(balance_withdrawable,0) + p_amount,
      updated_at = now()
  WHERE user_id = v_dep.user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Depositor wallet not found';
  END IF;

  UPDATE public.manual_deposits
  SET status = 'approved', amount_approved = p_amount, admin_notes = p_notes,
      reviewed_by = v_admin, reviewed_at = now(), updated_at = now()
  WHERE id = v_dep.id;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (v_dep.user_id, 'deposit', p_amount, 'completed',
          'Manual deposit via Telegram - Approved by admin',
          jsonb_build_object('manual_deposit_id', v_dep.id, 'admin_id', v_admin));

  RETURN jsonb_build_object('success', true, 'user_id', v_dep.user_id, 'amount', p_amount);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_auto_approve_social_tasks(p_limit integer DEFAULT 10)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin uuid := auth.uid();
  r record;
  v_count integer := 0;
BEGIN
  IF v_admin IS NULL OR NOT COALESCE(public.is_admin_user(), false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  FOR r IN
    SELECT p.id, p.earner_id, COALESCE(t.reward, 0) AS reward
    FROM public.social_tasks_progress p
    LEFT JOIN public.social_tasks t ON t.id = p.task_id
    WHERE p.status = 'pending' AND p.screenshot_url IS NOT NULL
    ORDER BY p.created_at
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50)
    FOR UPDATE OF p SKIP LOCKED
  LOOP
    IF r.reward > 0 THEN
      UPDATE public.profiles
      SET wallet_balance = COALESCE(wallet_balance,0) + r.reward,
          balance_withdrawable = COALESCE(balance_withdrawable,0) + r.reward,
          updated_at = now()
      WHERE user_id = r.earner_id;
      IF NOT FOUND THEN
        CONTINUE;
      END IF;

      INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
      VALUES (r.earner_id, 'social_task_reward', r.reward, 'completed',
              'AI Auto-approved social task',
              jsonb_build_object('progress_id', r.id, 'admin_id', v_admin));
    END IF;

    UPDATE public.social_tasks_progress
    SET status = 'completed', updated_at = now()
    WHERE id = r.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'approved', v_count);
END;
$$;

------------------------------------------------------------------------------
-- H. Grants: signed-in users only (anon and PUBLIC cannot call these)
------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.play_spin_wheel() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_daily_signin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.donate_to_platform(numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_referral_task(text, text, numeric, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_referral_task_submission(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_expert_verification(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pay_expert_verification_fee() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_adjust_wallet(uuid, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_approve_manual_deposit(uuid, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_auto_approve_social_tasks(integer) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.play_spin_wheel() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_daily_signin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.donate_to_platform(numeric, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_referral_task(text, text, numeric, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_referral_task_submission(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_expert_verification(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pay_expert_verification_fee() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_adjust_wallet(uuid, numeric, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_approve_manual_deposit(uuid, numeric, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_auto_approve_social_tasks(integer) TO authenticated, service_role;
