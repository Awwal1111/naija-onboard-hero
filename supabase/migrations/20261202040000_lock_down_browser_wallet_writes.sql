-- Close browser-side wallet mutation paths before enabling wallet balance guards.
-- All balance changes below are server-authoritative, row-locked and ledgered atomically.

CREATE OR REPLACE FUNCTION public.create_user_referral_task(
  p_title text,
  p_description text,
  p_reward numeric,
  p_total_slots integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_cost numeric;
  v_task_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  IF p_title IS NULL OR length(trim(p_title)) < 3 OR length(trim(p_title)) > 120
     OR p_description IS NULL OR length(trim(p_description)) < 10 OR length(trim(p_description)) > 3000
     OR p_reward IS NULL OR p_reward < 20 OR p_reward > 100000
     OR p_reward <> round(p_reward, 2)
     OR p_total_slots IS NULL OR p_total_slots < 1 OR p_total_slots > 500
  THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid task details or reward settings');
  END IF;
  v_cost := p_reward * p_total_slots;
  IF v_cost > 10000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Task budget exceeds the allowed limit');
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;
  IF COALESCE(v_profile.wallet_balance, 0) < v_cost
     OR COALESCE(v_profile.balance_withdrawable, 0) < v_cost
  THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient withdrawable NC balance');
  END IF;

  INSERT INTO public.referral_tasks(
    title, description, reward, total_slots, done_slots,
    creator_id, is_admin_created, fee_paid, status
  ) VALUES (
    trim(p_title), trim(p_description), p_reward, p_total_slots, 0,
    v_user, false, v_cost, 'active'
  ) RETURNING id INTO v_task_id;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) - v_cost,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) - v_cost,
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.wallet_transactions(
    user_id, currency, amount, kind, status, reference, metadata
  ) VALUES (
    v_user, 'NC', -v_cost, 'task_creation_fee', 'completed',
    'Referral task creation: ' || v_task_id::text,
    jsonb_build_object('task_id', v_task_id, 'slots', p_total_slots, 'reward_per_slot', p_reward)
  );

  RETURN jsonb_build_object('success', true, 'task_id', v_task_id, 'amount', v_cost);
END;
$$;

REVOKE ALL ON FUNCTION public.create_user_referral_task(text, text, numeric, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_user_referral_task(text, text, numeric, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_referral_submission(
  p_submission_id uuid,
  p_admin_comment text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_submission public.referral_submissions%ROWTYPE;
  v_task public.referral_tasks%ROWTYPE;
  v_reward numeric;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  SELECT * INTO v_submission
  FROM public.referral_submissions
  WHERE id = p_submission_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission not found');
  END IF;
  SELECT * INTO v_task
  FROM public.referral_tasks
  WHERE id = v_submission.task_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Task not found');
  END IF;
  IF NOT public.is_admin_user() AND v_task.creator_id IS DISTINCT FROM v_actor THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the task creator or an admin can approve this submission');
  END IF;
  IF v_submission.status <> 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission has already been reviewed');
  END IF;
  IF COALESCE(v_task.total_slots, 1) > 0
     AND COALESCE(v_task.done_slots, 0) >= v_task.total_slots
  THEN
    RETURN jsonb_build_object('success', false, 'error', 'All task slots have already been filled');
  END IF;
  v_reward := v_task.reward;
  IF v_reward IS NULL OR v_reward <= 0 OR v_reward > 100000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Task reward is invalid');
  END IF;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) + v_reward,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) + v_reward,
      updated_at = now()
  WHERE user_id = v_submission.user_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submitter wallet not found');
  END IF;

  UPDATE public.referral_submissions
  SET status = 'approved',
      approved_by = v_actor,
      approved_at = now(),
      admin_comment = COALESCE(NULLIF(left(trim(COALESCE(p_admin_comment, '')), 1000), ''), 'Approved and reward credited'),
      updated_at = now()
  WHERE id = p_submission_id;

  UPDATE public.referral_tasks
  SET done_slots = COALESCE(done_slots, 0) + 1,
      updated_at = now()
  WHERE id = v_task.id;

  INSERT INTO public.wallet_transactions(
    user_id, currency, amount, kind, status, reference, metadata
  ) VALUES (
    v_submission.user_id, 'NC', v_reward, 'task_reward', 'completed',
    'Referral task reward: ' || v_task.title,
    jsonb_build_object('task_id', v_task.id, 'submission_id', v_submission.id, 'approved_by', v_actor)
  );

  RETURN jsonb_build_object('success', true, 'reward', v_reward, 'user_id', v_submission.user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.approve_referral_submission(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_referral_submission(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.play_spin_wheel()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_prize numeric := 0;
  v_roll numeric := random();
  v_deduct_non_withdrawable numeric := 0;
  v_deduct_withdrawable numeric := 0;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = v_user
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;
  IF COALESCE(v_profile.wallet_balance, 0) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient NC balance');
  END IF;

  IF COALESCE(v_profile.balance_non_withdrawable, 0) >= 10 THEN
    v_deduct_non_withdrawable := 10;
  ELSE
    v_deduct_withdrawable := 10;
    IF COALESCE(v_profile.balance_withdrawable, 0) < 10 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient available balance');
    END IF;
  END IF;

  -- Prize selection is performed by PostgreSQL, never by the browser.
  -- 70% no prize, 20% NC 5, 9% NC 10, 1% NC 100.
  IF v_roll > 0.99 THEN
    v_prize := 100;
  ELSIF v_roll > 0.91 THEN
    v_prize := 10;
  ELSIF v_roll > 0.70 THEN
    v_prize := 5;
  END IF;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) - 10 + v_prize,
      balance_non_withdrawable = COALESCE(balance_non_withdrawable, 0) - v_deduct_non_withdrawable,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) - v_deduct_withdrawable + v_prize,
      updated_at = now()
  WHERE user_id = v_user;

  INSERT INTO public.wallet_transactions(user_id, currency, amount, kind, status, reference, metadata)
  VALUES (v_user, 'NC', -10, 'game_loss', 'completed', 'Spin Wheel entry fee', jsonb_build_object('source','server_spin'));
  IF v_prize > 0 THEN
    INSERT INTO public.wallet_transactions(user_id, currency, amount, kind, status, reference, metadata)
    VALUES (v_user, 'NC', v_prize, 'game_win', 'completed', 'Spin Wheel winnings', jsonb_build_object('source','server_spin'));
  END IF;

  RETURN jsonb_build_object('success', true, 'winnings', v_prize);
END;
$$;

REVOKE ALL ON FUNCTION public.play_spin_wheel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.play_spin_wheel() TO authenticated;

-- Auto-approval is a trusted scheduled job, never a browser-callable reward endpoint.
REVOKE ALL ON FUNCTION public.auto_approve_user_task_submissions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_approve_user_task_submissions() TO service_role;

-- Browser clients may no longer manufacture transaction history.
-- Edge Functions and database SECURITY DEFINER operations remain the writers.
REVOKE INSERT ON TABLE public.wallet_transactions FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.wallet_transactions TO service_role;

-- Prevent browser clients (including admins) from editing wallet balances directly.
CREATE OR REPLACE FUNCTION public.guard_profile_wallet_balances()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.wallet_balance := 0;
      NEW.balance_withdrawable := 0;
      NEW.balance_non_withdrawable := 0;
    ELSIF NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
       OR NEW.balance_withdrawable IS DISTINCT FROM OLD.balance_withdrawable
       OR NEW.balance_non_withdrawable IS DISTINCT FROM OLD.balance_non_withdrawable
    THEN
      RAISE EXCEPTION 'Wallet balances can only be changed by trusted wallet operations'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_wallet_balances ON public.profiles;
CREATE TRIGGER trg_guard_profile_wallet_balances
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_wallet_balances();

-- The legacy balance adjustment RPC is no longer a browser API. Trusted Edge Functions
-- use the service role; all browser purchases/rewards use purpose-built RPCs above.
REVOKE ALL ON FUNCTION public.increment_wallet_balance(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_wallet_balance(uuid, numeric) TO service_role;

-- Remove obsolete INSERT policies as well as the table privilege.
DROP POLICY IF EXISTS "Wallet insert by owner" ON public.wallet_transactions;
DROP POLICY IF EXISTS "wallet_owner_insert" ON public.wallet_transactions;

-- Remove inherited broad table privileges too. Wallet history is private:
-- authenticated users may SELECT through RLS; only trusted server operations write.
REVOKE ALL ON TABLE public.wallet_transactions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.wallet_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_transactions TO service_role;
