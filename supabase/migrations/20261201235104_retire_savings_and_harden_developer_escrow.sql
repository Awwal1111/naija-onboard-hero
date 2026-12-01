-- Applied to production as migration 20261201235104.
-- Savings is retired: its history is moved to the private schema, not deleted.
BEGIN;
ALTER TABLE public.usdt_staking_positions SET SCHEMA private;
ALTER TABLE private.usdt_staking_positions RENAME TO retired_savings_positions_20261202;
ALTER TABLE public.staking_transactions SET SCHEMA private;
ALTER TABLE private.staking_transactions RENAME TO retired_savings_transactions_20261202;
DROP POLICY IF EXISTS "Users can insert their own staking positions" ON private.retired_savings_positions_20261202;
DROP POLICY IF EXISTS "Users can update their own staking positions" ON private.retired_savings_positions_20261202;
DROP POLICY IF EXISTS "Users can view their own staking positions" ON private.retired_savings_positions_20261202;
DROP POLICY IF EXISTS "Service role can manage staking transactions" ON private.retired_savings_transactions_20261202;
DROP POLICY IF EXISTS "Users can insert their own staking transactions" ON private.retired_savings_transactions_20261202;
DROP POLICY IF EXISTS "Users can view their own staking transactions" ON private.retired_savings_transactions_20261202;
REVOKE ALL PRIVILEGES ON TABLE private.retired_savings_positions_20261202 FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE private.retired_savings_transactions_20261202 FROM PUBLIC, anon, authenticated;
ALTER TABLE private.retired_savings_positions_20261202 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.retired_savings_transactions_20261202 ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Developers can manage own escrows" ON public.developer_escrows;
DROP POLICY IF EXISTS "Developers can view own escrows" ON public.developer_escrows;
REVOKE ALL PRIVILEGES ON TABLE public.developer_escrows FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.developer_escrows TO authenticated;
CREATE POLICY "Developers can view own escrows" ON public.developer_escrows
  FOR SELECT TO authenticated USING (auth.uid() = developer_id);
CREATE OR REPLACE FUNCTION public.release_developer_escrow(p_developer_id uuid, p_escrow_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_escrow public.developer_escrows%ROWTYPE;
  v_payee uuid;
  v_ref text;
BEGIN
  IF p_developer_id IS NULL OR p_escrow_id IS NULL OR length(trim(p_escrow_id)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid escrow identity');
  END IF;
  SELECT * INTO v_escrow FROM public.developer_escrows
  WHERE escrow_id = p_escrow_id AND developer_id = p_developer_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'Escrow not found'); END IF;
  IF v_escrow.status <> 'funded' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only funded escrow can be released');
  END IF;
  IF v_escrow.amount IS NULL OR v_escrow.amount <= 0 OR v_escrow.held_amount IS NULL
     OR v_escrow.held_amount <> v_escrow.amount OR v_escrow.funded_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Escrow funding does not reconcile; manual review required');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.wallet_transactions wt
    WHERE wt.user_id = p_developer_id AND wt.kind = 'developer_escrow_fund'
      AND wt.status = 'completed' AND wt.amount = -v_escrow.amount
      AND wt.reference = 'esc_fund_' || v_escrow.escrow_id
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Verified funding record missing; manual review required');
  END IF;
  v_payee := v_escrow.payee_user_id;
  IF v_payee IS NULL AND v_escrow.payee_email IS NOT NULL THEN
    SELECT p.user_id INTO v_payee FROM auth.users u
    JOIN public.profiles p ON p.user_id = u.id
    WHERE lower(u.email) = lower(v_escrow.payee_email) LIMIT 1;
  END IF;
  IF v_payee IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'Payee user not found'); END IF;
  UPDATE public.profiles SET wallet_balance = COALESCE(wallet_balance, 0) + v_escrow.held_amount,
    updated_at = now() WHERE user_id = v_payee;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payee profile not found'; END IF;
  UPDATE public.developer_escrows SET status = 'released', released_at = now(),
    payee_user_id = v_payee, payout_reference = 'esc_rel_' || v_escrow.escrow_id
  WHERE escrow_id = p_escrow_id AND developer_id = p_developer_id AND status = 'funded';
  IF NOT FOUND THEN RAISE EXCEPTION 'Escrow state changed during release'; END IF;
  v_ref := 'esc_rel_' || v_escrow.escrow_id;
  INSERT INTO public.wallet_transactions(user_id, amount, kind, status, reference, metadata)
  VALUES (v_payee, v_escrow.held_amount, 'developer_escrow_release', 'completed', v_ref,
    jsonb_build_object('escrow_id', v_escrow.escrow_id, 'developer_id', p_developer_id));
  RETURN jsonb_build_object('ok', true, 'escrow_id', v_escrow.escrow_id,
    'amount', v_escrow.held_amount, 'payee_user_id', v_payee, 'released_at', now());
END;
$function$;
REVOKE ALL ON FUNCTION public.fund_developer_escrow(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_developer_escrow(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.auto_release_developer_escrows() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fund_developer_escrow(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_developer_escrow(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.auto_release_developer_escrows() TO service_role;
DELETE FROM public.system_settings WHERE key = 'savings_apy';
COMMIT;
