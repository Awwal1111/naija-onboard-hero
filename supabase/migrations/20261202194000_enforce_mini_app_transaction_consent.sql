-- Enforce mini-app transaction consent in the database, not only the iframe UI.
CREATE OR REPLACE FUNCTION public.process_mini_app_payment(
  p_user_id uuid,
  p_mini_app_id uuid,
  p_amount numeric,
  p_description text,
  p_tx_ref text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_wallet numeric;
  v_withdrawable numeric;
  v_non_withdrawable numeric;
  v_developer_id uuid;
  v_rate numeric;
  v_developer_amount numeric;
  v_commission numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
  v_app_name text;
  v_existing public.mini_app_transactions%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR v_actor IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only pay from your own account');
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000000
     OR p_amount <> round(p_amount, 2)
     OR NULLIF(trim(COALESCE(p_tx_ref, '')), '') IS NULL
     OR length(p_tx_ref) > 128 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid payment details');
  END IF;

  SELECT * INTO v_existing
  FROM public.mini_app_transactions
  WHERE tx_ref = p_tx_ref;

  IF FOUND THEN
    IF v_existing.user_id = p_user_id
       AND v_existing.mini_app_id = p_mini_app_id
       AND v_existing.status = 'completed'
       AND v_existing.amount = p_amount THEN
      RETURN jsonb_build_object(
        'success', true, 'duplicate', true, 'tx_ref', v_existing.tx_ref,
        'developer_amount', v_existing.developer_amount,
        'commission_amount', v_existing.commission_amount
      );
    END IF;
    IF v_existing.user_id = p_user_id AND v_existing.mini_app_id = p_mini_app_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'This requestId was already used for a different payment amount');
    END IF;
    RETURN jsonb_build_object('success', false, 'error', 'Transaction reference already used');
  END IF;

  SELECT developer_id, commission_rate, app_name
  INTO v_developer_id, v_rate, v_app_name
  FROM public.mini_apps
  WHERE id = p_mini_app_id
    AND status = 'approved'
    AND COALESCE(is_internal, false) = false
  FOR SHARE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Mini app is not approved or available');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.mini_app_consents c
    WHERE c.user_id = p_user_id
      AND c.mini_app_id = p_mini_app_id
      AND c.transaction_access = true
      AND c.revoked_at IS NULL
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You have not granted this mini app permission to make transactions');
  END IF;

  IF v_developer_id = p_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot pay your own mini app');
  END IF;

  -- Lock both wallets in stable order to avoid deadlocks between payments.
  PERFORM 1
  FROM public.profiles
  WHERE user_id IN (p_user_id, v_developer_id)
  ORDER BY user_id
  FOR UPDATE;

  SELECT wallet_balance, balance_withdrawable, balance_non_withdrawable
  INTO v_wallet, v_withdrawable, v_non_withdrawable
  FROM public.profiles
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User wallet not found');
  END IF;

  IF COALESCE(v_wallet, 0) < p_amount
     OR COALESCE(v_withdrawable, 0) + COALESCE(v_non_withdrawable, 0) < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_developer_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Developer wallet not found');
  END IF;

  v_rate := COALESCE(v_rate, 0.10);
  IF v_rate < 0 OR v_rate > 1 THEN
    RAISE EXCEPTION 'Mini-app commission rate is invalid';
  END IF;

  v_commission := round(p_amount * v_rate, 2);
  v_developer_amount := p_amount - v_commission;
  v_deduct_withdrawable := LEAST(COALESCE(v_withdrawable, 0), p_amount);
  v_deduct_non_withdrawable := p_amount - v_deduct_withdrawable;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) - p_amount,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) - v_deduct_withdrawable,
      balance_non_withdrawable = COALESCE(balance_non_withdrawable, 0) - v_deduct_non_withdrawable,
      updated_at = now()
  WHERE user_id = p_user_id;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) + v_developer_amount,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) + v_developer_amount,
      updated_at = now()
  WHERE user_id = v_developer_id;

  UPDATE public.admin_wallet
  SET balance = balance + v_commission, updated_at = now()
  WHERE id = 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Platform commission wallet is unavailable';
  END IF;

  INSERT INTO public.mini_app_transactions (
    mini_app_id, user_id, amount, description, tx_ref, status,
    charge_type, developer_amount, commission_amount, developer_credited
  ) VALUES (
    p_mini_app_id, p_user_id, p_amount, left(COALESCE(p_description, 'Mini App Purchase'), 300),
    p_tx_ref, 'completed', 'one_time', v_developer_amount, v_commission, true
  );

  UPDATE public.mini_apps
  SET total_earnings = COALESCE(total_earnings, 0) + v_developer_amount,
      updated_at = now()
  WHERE id = p_mini_app_id;

  INSERT INTO public.wallet_transactions(user_id, currency, kind, amount, status, reference, metadata)
  VALUES
    (p_user_id, 'NC', 'mini_app_payment', -p_amount, 'completed', p_tx_ref,
      jsonb_build_object('mini_app_id', p_mini_app_id, 'description', left(COALESCE(p_description, ''), 300))),
    (v_developer_id, 'NC', 'mini_app_earning', v_developer_amount, 'completed', p_tx_ref,
      jsonb_build_object('mini_app_id', p_mini_app_id, 'description', left(COALESCE(p_description, ''), 300)));

  RETURN jsonb_build_object(
    'success', true, 'tx_ref', p_tx_ref,
    'developer_amount', v_developer_amount, 'commission_amount', v_commission
  );
END;
$function$;


REVOKE ALL ON FUNCTION public.process_mini_app_payment(uuid, uuid, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_mini_app_payment(uuid, uuid, numeric, text, text) TO authenticated;
