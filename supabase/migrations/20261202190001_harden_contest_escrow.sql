-- Harden contest escrow: server-owned funding and winner transitions.
-- Apply through reviewed Supabase migration after PR review.

BEGIN;

CREATE OR REPLACE FUNCTION public.validate_contest_creation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_balance numeric;
  v_withdrawable numeric;
BEGIN
  IF auth.uid() IS NULL OR NEW.client_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You can only fund a contest for your own account';
  END IF;

  IF NEW.prize_amount IS NULL OR NEW.prize_amount <= 0 THEN
    RAISE EXCEPTION 'Contest prize must be greater than zero';
  END IF;

  SELECT COALESCE(p.wallet_balance, 0),
         COALESCE(p.balance_withdrawable, 0)
    INTO v_balance, v_withdrawable
  FROM public.profiles p
  WHERE p.user_id = NEW.client_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet profile not found';
  END IF;

  -- Contest escrow may only consume withdrawable funds. Non-withdrawable
  -- credits must never be silently converted or consumed by this feature.
  IF v_balance < NEW.prize_amount
     OR v_withdrawable < NEW.prize_amount THEN
    RAISE EXCEPTION 'Insufficient withdrawable balance for contest prize';
  END IF;

  UPDATE public.profiles
  SET wallet_balance = wallet_balance - NEW.prize_amount,
      balance_withdrawable = balance_withdrawable - NEW.prize_amount,
      updated_at = now()
  WHERE user_id = NEW.client_id
    AND wallet_balance >= NEW.prize_amount
    AND balance_withdrawable >= NEW.prize_amount;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contest funding failed; please refresh your wallet';
  END IF;

  -- Never accept client-supplied escrow or payout state on INSERT.
  NEW.escrow_funded := TRUE;
  NEW.escrow_amount_held := NEW.prize_amount;
  NEW.status := 'open';
  NEW.winner_id := NULL;
  NEW.winning_submission_id := NULL;
  NEW.prize_distribution_status := 'pending';
  NEW.prize_distributed_at := NULL;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.distribute_contest_prize()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_submission_freelancer uuid;
  v_amount numeric;
BEGIN
  IF NEW.status = 'completed'
     AND OLD.status IS DISTINCT FROM 'completed' THEN
    IF OLD.escrow_funded IS DISTINCT FROM TRUE
       OR COALESCE(OLD.escrow_amount_held, 0) <= 0
       OR OLD.escrow_amount_held IS DISTINCT FROM OLD.prize_amount
       OR OLD.prize_distribution_status IS DISTINCT FROM 'pending'
       OR NEW.winner_id IS NULL
       OR NEW.winning_submission_id IS NULL
       OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.prize_amount IS DISTINCT FROM OLD.prize_amount
       OR NEW.escrow_amount_held IS DISTINCT FROM OLD.escrow_amount_held
       OR NEW.escrow_funded IS DISTINCT FROM OLD.escrow_funded THEN
      RAISE EXCEPTION 'Contest escrow or payout state is invalid; manual review required';
    END IF;

    SELECT cs.freelancer_id
      INTO v_submission_freelancer
    FROM public.contest_submissions cs
    WHERE cs.id = NEW.winning_submission_id
      AND cs.contest_id = NEW.id
    FOR UPDATE;

    IF NOT FOUND OR v_submission_freelancer IS DISTINCT FROM NEW.winner_id THEN
      RAISE EXCEPTION 'Winner must match a submission belonging to this contest';
    END IF;

    v_amount := OLD.escrow_amount_held;

    UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) + v_amount,
        balance_withdrawable = COALESCE(balance_withdrawable, 0) + v_amount,
        updated_at = now()
    WHERE user_id = NEW.winner_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Winner wallet profile not found';
    END IF;

    INSERT INTO public.wallet_transactions
      (user_id, kind, amount, status, reference)
    VALUES
      (NEW.winner_id, 'contest_prize', v_amount, 'completed',
       'Contest prize: ' || NEW.title);

    INSERT INTO public.notifications
      (user_id, title, message, type, data)
    VALUES
      (NEW.winner_id, '🏆 Congratulations! You Won!',
       'You won the contest "' || NEW.title || '" and received NC ' || v_amount::text || '!',
       'contest',
       jsonb_build_object('contest_id', NEW.id, 'amount', v_amount));

    NEW.prize_distributed_at := now();
    NEW.prize_distribution_status := 'completed';
    NEW.escrow_funded := FALSE;
    NEW.escrow_amount_held := 0;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.refund_contest_escrow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_amount numeric;
BEGIN
  IF NEW.status = 'cancelled'
     AND OLD.status IS DISTINCT FROM 'cancelled'
     AND OLD.winner_id IS NULL
     AND OLD.escrow_funded IS TRUE THEN
    IF COALESCE(OLD.escrow_amount_held, 0) <= 0
       OR OLD.escrow_amount_held IS DISTINCT FROM OLD.prize_amount
       OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.prize_amount IS DISTINCT FROM OLD.prize_amount THEN
      RAISE EXCEPTION 'Contest refund escrow is invalid; manual review required';
    END IF;

    v_amount := OLD.escrow_amount_held;

    UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) + v_amount,
        balance_withdrawable = COALESCE(balance_withdrawable, 0) + v_amount,
        updated_at = now()
    WHERE user_id = OLD.client_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Contest owner wallet profile not found';
    END IF;

    INSERT INTO public.wallet_transactions
      (user_id, kind, amount, status, reference)
    VALUES
      (OLD.client_id, 'contest_refund', v_amount, 'completed',
       'Contest refund: ' || OLD.title);

    NEW.escrow_funded := FALSE;
    NEW.escrow_amount_held := 0;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.select_contest_winner(
  p_contest_id uuid,
  p_submission_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_contest public.contests%ROWTYPE;
  v_submission public.contest_submissions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_contest
  FROM public.contests
  WHERE id = p_contest_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Contest not found'; END IF;
  IF v_contest.client_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the contest owner can select the winner';
  END IF;
  IF v_contest.status NOT IN ('open', 'judging')
     OR v_contest.escrow_funded IS DISTINCT FROM TRUE
     OR COALESCE(v_contest.escrow_amount_held, 0) <= 0
     OR v_contest.prize_distribution_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Contest is not eligible for winner selection';
  END IF;

  SELECT * INTO v_submission
  FROM public.contest_submissions
  WHERE id = p_submission_id
    AND contest_id = p_contest_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Submission does not belong to this contest'; END IF;
  IF v_submission.freelancer_id = v_contest.client_id THEN
    RAISE EXCEPTION 'Contest owner cannot receive their own contest prize';
  END IF;
  IF v_submission.status NOT IN ('submitted', 'shortlisted') THEN
    RAISE EXCEPTION 'Submission is not eligible to win';
  END IF;

  UPDATE public.contests
  SET status = 'completed',
      winner_id = v_submission.freelancer_id,
      winning_submission_id = v_submission.id,
      updated_at = now()
  WHERE id = p_contest_id;

  UPDATE public.contest_submissions
  SET status = 'winner'
  WHERE id = p_submission_id
    AND contest_id = p_contest_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_contest_escrow(p_contest_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_contest public.contests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_contest
  FROM public.contests
  WHERE id = p_contest_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Contest not found'; END IF;
  IF v_contest.client_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the contest owner can cancel this contest';
  END IF;
  IF v_contest.status NOT IN ('draft', 'open', 'judging')
     OR v_contest.winner_id IS NOT NULL THEN
    RAISE EXCEPTION 'Contest can no longer be cancelled';
  END IF;

  UPDATE public.contests
  SET status = 'cancelled', updated_at = now()
  WHERE id = p_contest_id;
END;
$function$;

-- No browser role may directly alter contest state or payout fields.
-- Creation remains available through the INSERT policy and validated trigger.
REVOKE UPDATE ON TABLE public.contests FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.select_contest_winner(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_contest_winner(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_contest_escrow(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_contest_escrow(uuid) TO authenticated;

COMMIT;
