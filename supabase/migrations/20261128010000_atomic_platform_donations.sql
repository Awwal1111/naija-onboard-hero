-- Atomic platform donations: wallet debit, platform credit, donation row,
-- and wallet ledger entry commit or roll back together.
CREATE OR REPLACE FUNCTION public.donate_to_platform(
  p_amount numeric,
  p_message text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_wallet_balance numeric;
  v_withdrawable_balance numeric;
  v_message text := NULLIF(left(trim(COALESCE(p_message, '')), 500), '');
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000
     OR p_amount <> round(p_amount, 2) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Enter a valid donation amount');
  END IF;

  SELECT wallet_balance, balance_withdrawable
    INTO v_wallet_balance, v_withdrawable_balance
  FROM public.profiles
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  IF COALESCE(v_wallet_balance, 0) < p_amount
     OR COALESCE(v_withdrawable_balance, 0) < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient withdrawable NC balance');
  END IF;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) - p_amount,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) - p_amount,
      updated_at = now()
  WHERE user_id = v_user_id;

  INSERT INTO public.admin_wallet (id, balance, updated_at)
  VALUES (1, p_amount, now())
  ON CONFLICT (id) DO UPDATE
    SET balance = COALESCE(public.admin_wallet.balance, 0) + EXCLUDED.balance,
        updated_at = now();

  INSERT INTO public.donations (user_id, amount, message)
  VALUES (v_user_id, p_amount, v_message);

  INSERT INTO public.wallet_transactions
    (user_id, kind, amount, status, reference, metadata)
  VALUES
    (v_user_id, 'donation', -p_amount, 'completed',
     'Donation to platform',
     jsonb_build_object('message', v_message));

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.donate_to_platform(numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.donate_to_platform(numeric, text) TO authenticated;
