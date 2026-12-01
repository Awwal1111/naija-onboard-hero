-- Atomic financial operations for escrow and NC savings.
-- These RPCs are service-role only and execute each balance/ledger mutation in one transaction.

CREATE TABLE IF NOT EXISTS public.escrow_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  escrow_id uuid NOT NULL UNIQUE REFERENCES public.escrow_payments(id),
  expert_cut numeric NOT NULL,
  platform_cut numeric NOT NULL,
  released_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.escrow_commissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.escrow_commissions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.escrow_commissions TO service_role;

CREATE OR REPLACE FUNCTION public.process_escrow_payment(
  p_escrow_id uuid,
  p_actor_id uuid,
  p_action text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_escrow public.escrow_payments%ROWTYPE;
  v_credit numeric;
  v_commission numeric := 0;
  v_kind text;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('refund', 'release') THEN
    RAISE EXCEPTION 'Invalid escrow action';
  END IF;

  SELECT * INTO v_escrow
  FROM public.escrow_payments
  WHERE id = p_escrow_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Escrow payment not found'; END IF;
  IF v_escrow.client_id = v_escrow.expert_id THEN
    RAISE EXCEPTION 'Self-dealing escrow is not allowed';
  END IF;
  IF v_escrow.amount IS NULL OR v_escrow.amount <= 0 THEN
    RAISE EXCEPTION 'Invalid escrow amount';
  END IF;
  IF v_escrow.status <> 'holding' THEN
    RAISE EXCEPTION 'Escrow payment is not in holding status';
  END IF;

  IF p_action = 'refund' THEN
    IF p_actor_id <> v_escrow.client_id AND p_actor_id <> v_escrow.expert_id THEN
      RAISE EXCEPTION 'Not authorized to request this refund';
    END IF;
    UPDATE public.escrow_payments
      SET status = 'refunded', refunded_at = now()
      WHERE id = p_escrow_id;
    v_credit := v_escrow.amount;
    v_kind := 'escrow_refund';
    IF NOT public.credit_user_balances(v_escrow.client_id, v_credit, 0) THEN RAISE EXCEPTION 'Client profile balance credit failed'; END IF;
    INSERT INTO public.wallets(user_id, balance)
      VALUES (v_escrow.client_id, v_credit)
      ON CONFLICT (user_id) DO UPDATE
      SET balance = public.wallets.balance + EXCLUDED.balance,
          last_update = now();
    INSERT INTO public.wallet_transactions(user_id, amount, kind, status, reference, metadata)
      VALUES (v_escrow.client_id, v_credit, v_kind, 'completed',
        'escrow-refund:' || p_escrow_id::text,
        jsonb_build_object('escrow_id', p_escrow_id, 'job_id', v_escrow.job_id));
  ELSE
    IF p_actor_id <> v_escrow.client_id THEN
      RAISE EXCEPTION 'Only the client can release escrow';
    END IF;
    UPDATE public.escrow_payments
      SET status = 'released', released_at = now()
      WHERE id = p_escrow_id;
    v_commission := round(v_escrow.amount * 0.05, 2);
    v_credit := v_escrow.amount - v_commission;
    v_kind := 'escrow_release';
    IF NOT public.credit_user_balances(v_escrow.expert_id, v_credit, 0) THEN RAISE EXCEPTION 'Expert profile balance credit failed'; END IF;
    INSERT INTO public.wallets(user_id, balance)
      VALUES (v_escrow.expert_id, v_credit)
      ON CONFLICT (user_id) DO UPDATE
      SET balance = public.wallets.balance + EXCLUDED.balance,
          last_update = now();
    INSERT INTO public.wallet_transactions(user_id, amount, kind, status, reference, metadata)
      VALUES (v_escrow.expert_id, v_credit, v_kind, 'completed',
        'escrow-release:' || p_escrow_id::text,
        jsonb_build_object('escrow_id', p_escrow_id, 'job_id', v_escrow.job_id));
    INSERT INTO public.escrow_commissions(escrow_id, expert_cut, platform_cut)
      VALUES (p_escrow_id, v_credit, v_commission);
  END IF;

  RETURN jsonb_build_object('success', true, 'action', p_action,
    'amount', v_escrow.amount, 'credited', v_credit, 'commission', v_commission);
END;
$$;

CREATE OR REPLACE FUNCTION public.process_nc_savings(
  p_user_id uuid,
  p_action text,
  p_amount numeric,
  p_apy numeric DEFAULT 5
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_position public.usdt_staking_positions%ROWTYPE;
  v_now timestamptz := now();
  v_days numeric;
  v_interest numeric;
  v_total_earned numeric;
  v_total_available numeric;
  v_remaining numeric;
  v_principal numeric;
  v_earned numeric;
BEGIN
  IF p_action NOT IN ('deposit', 'withdraw') OR p_amount IS NULL OR
     p_amount <= 0 OR p_amount = 'NaN'::numeric OR p_amount = 'Infinity'::numeric THEN
    RAISE EXCEPTION 'Invalid savings request';
  END IF;
  IF p_apy IS NULL OR p_apy < 0 OR p_apy > 100 THEN RAISE EXCEPTION 'Invalid APY'; END IF;

  SELECT * INTO v_profile FROM public.profiles
    WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;

  SELECT * INTO v_position FROM public.usdt_staking_positions
    WHERE user_id = p_user_id AND status = 'active'
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE;

  IF p_action = 'deposit' THEN
    IF p_amount < 100 THEN RAISE EXCEPTION 'Minimum deposit is 100 NC'; END IF;
    IF COALESCE(v_profile.balance_withdrawable, 0) < p_amount THEN
      RAISE EXCEPTION 'Insufficient withdrawable balance';
    END IF;
    UPDATE public.profiles
      SET wallet_balance = COALESCE(wallet_balance, 0) - p_amount,
          balance_withdrawable = COALESCE(balance_withdrawable, 0) - p_amount
      WHERE user_id = p_user_id;

    IF v_position.id IS NULL THEN
      INSERT INTO public.usdt_staking_positions
        (user_id, amount_staked, amount_earned, total_deposited, total_withdrawn, status, updated_at)
      VALUES (p_user_id, p_amount, 0, p_amount, 0, 'active', v_now);
    ELSE
      v_days := GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_position.updated_at)) / 86400.0);
      v_interest := COALESCE(v_position.amount_staked, 0) * (p_apy / 100.0 / 365.0) * v_days;
      UPDATE public.usdt_staking_positions
        SET amount_staked = amount_staked + p_amount,
            amount_earned = COALESCE(amount_earned, 0) + v_interest,
            total_deposited = COALESCE(total_deposited, 0) + p_amount,
            updated_at = v_now
        WHERE id = v_position.id;
    END IF;
    INSERT INTO public.staking_transactions(user_id, transaction_type, amount, status, completed_at)
      VALUES (p_user_id, 'deposit', p_amount, 'completed', v_now);
    INSERT INTO public.wallet_transactions(user_id, amount, currency, kind, status, reference, metadata)
      VALUES (p_user_id, -p_amount, 'NC', 'staking_deposit', 'completed',
        'savings-deposit:' || gen_random_uuid()::text, jsonb_build_object('amount', p_amount));
    RETURN jsonb_build_object('success', true, 'action', p_action, 'amount', p_amount);
  END IF;

  IF v_position.id IS NULL THEN RAISE EXCEPTION 'No active savings position found'; END IF;
  v_days := GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_position.updated_at)) / 86400.0);
  v_interest := COALESCE(v_position.amount_staked, 0) * (p_apy / 100.0 / 365.0) * v_days;
  v_total_earned := COALESCE(v_position.amount_earned, 0) + v_interest;
  v_total_available := COALESCE(v_position.amount_staked, 0) + v_total_earned;
  IF p_amount > v_total_available THEN RAISE EXCEPTION 'Insufficient savings balance'; END IF;

  UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) + p_amount,
        balance_withdrawable = COALESCE(balance_withdrawable, 0) + p_amount
    WHERE user_id = p_user_id;

  v_remaining := v_total_available - p_amount;
  IF v_remaining < 1 THEN
    UPDATE public.usdt_staking_positions SET amount_staked = 0, amount_earned = 0,
      total_withdrawn = COALESCE(total_withdrawn, 0) + p_amount,
      status = 'closed', updated_at = v_now WHERE id = v_position.id;
  ELSE
    v_principal := COALESCE(v_position.amount_staked, 0);
    v_earned := v_total_earned;
    IF p_amount <= v_earned THEN
      v_earned := v_earned - p_amount;
    ELSE
      v_principal := v_principal - (p_amount - v_earned);
      v_earned := 0;
    END IF;
    UPDATE public.usdt_staking_positions SET amount_staked = v_principal,
      amount_earned = v_earned,
      total_withdrawn = COALESCE(total_withdrawn, 0) + p_amount,
      updated_at = v_now WHERE id = v_position.id;
  END IF;

  INSERT INTO public.staking_transactions(user_id, position_id, transaction_type, amount, status, completed_at)
    VALUES (p_user_id, v_position.id, 'withdraw', p_amount, 'completed', v_now);
  INSERT INTO public.wallet_transactions(user_id, amount, currency, kind, status, reference, metadata)
    VALUES (p_user_id, p_amount, 'NC', 'staking_withdrawal', 'completed',
      'savings-withdrawal:' || gen_random_uuid()::text, jsonb_build_object('amount', p_amount));
  RETURN jsonb_build_object('success', true, 'action', p_action, 'amount', p_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.process_escrow_payment(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_escrow_payment(uuid, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.process_nc_savings(uuid, text, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_nc_savings(uuid, text, numeric, numeric) TO service_role;


-- A separate unique claim makes off-ramp refunds idempotent even if a provider
-- retries a failure event after an interrupted request.
CREATE TABLE IF NOT EXISTS public.quidax_refund_claims (
  reference text PRIMARY KEY REFERENCES public.quidax_transactions(reference),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  amount numeric NOT NULL CHECK (amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.quidax_refund_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quidax_refund_claims FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.quidax_refund_claims TO service_role;

CREATE OR REPLACE FUNCTION public.process_quidax_offramp_refund(p_reference text, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.quidax_transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_tx FROM public.quidax_transactions
    WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quidax transaction not found'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('failed', 'cancelled') OR v_tx.transaction_type <> 'off_ramp' THEN
    RAISE EXCEPTION 'Invalid off-ramp refund request';
  END IF;
  IF v_tx.status NOT IN ('pending', 'processing') THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true);
  END IF;

  INSERT INTO public.quidax_refund_claims(reference, user_id, amount)
    VALUES (v_tx.reference, v_tx.user_id, COALESCE(v_tx.fiat_amount, 0))
    ON CONFLICT (reference) DO NOTHING;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true);
  END IF;

  UPDATE public.quidax_transactions
    SET status = p_status, updated_at = now()
    WHERE reference = p_reference;

  IF NOT public.credit_user_balances(v_tx.user_id, COALESCE(v_tx.fiat_amount, 0), COALESCE(v_tx.fiat_amount, 0)) THEN
    RAISE EXCEPTION 'Profile balance refund failed';
  END IF;
  INSERT INTO public.wallet_transactions(user_id, amount, kind, status, reference, metadata)
    VALUES (v_tx.user_id, COALESCE(v_tx.fiat_amount, 0), 'refund', 'completed',
      'quidax-offramp-refund:' || v_tx.reference,
      jsonb_build_object('quidax_reference', v_tx.reference, 'transaction_type', 'off_ramp'));
  RETURN jsonb_build_object('success', true, 'duplicate', false, 'amount', v_tx.fiat_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.process_quidax_offramp_refund(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_quidax_offramp_refund(text, text) TO service_role;
