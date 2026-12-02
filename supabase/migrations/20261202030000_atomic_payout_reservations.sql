-- Atomic, idempotent wallet reservation for payout requests.
-- This migration changes schema/function definitions only; it does not alter existing balances or payout rows.

ALTER TABLE public.payouts
  ADD COLUMN IF NOT EXISTS request_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS payouts_user_request_key_uidx
  ON public.payouts (user_id, request_key)
  WHERE request_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_payout_request(
  p_amount numeric,
  p_method text,
  p_bank_details jsonb,
  p_request_key uuid
)
RETURNS TABLE (
  payout_id uuid,
  transfer_reference text,
  was_existing boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_payout public.payouts%ROWTYPE;
  v_reference text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;
  IF p_request_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key is required' USING ERRCODE = '22023';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid payout amount' USING ERRCODE = '22023';
  END IF;
  IF p_method IS NULL OR p_method NOT IN ('bank', 'airtime') THEN
    RAISE EXCEPTION 'Unsupported payout method' USING ERRCODE = '22023';
  END IF;
  IF p_method = 'bank' AND (
    p_bank_details IS NULL
    OR NULLIF(btrim(p_bank_details->>'account_number'), '') IS NULL
    OR NULLIF(btrim(p_bank_details->>'bank_code'), '') IS NULL
    OR NULLIF(btrim(p_bank_details->>'account_name'), '') IS NULL
  ) THEN
    RAISE EXCEPTION 'Complete bank details are required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;

  -- A repeated request with the same key returns the original payout without
  -- reserving funds or creating another ledger entry.
  SELECT * INTO v_payout
  FROM public.payouts
  WHERE user_id = v_user_id AND request_key = p_request_key;

  IF FOUND THEN
    RETURN QUERY SELECT v_payout.id, v_payout.paystack_transfer_ref, true;
    RETURN;
  END IF;

  IF COALESCE(v_profile.balance_withdrawable, 0) < p_amount
     OR COALESCE(v_profile.wallet_balance, 0) < p_amount THEN
    RAISE EXCEPTION 'Insufficient withdrawable balance' USING ERRCODE = '23514';
  END IF;

  v_reference := 'payout_' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.payouts (
    user_id, amount, method, status, bank_details, paystack_transfer_ref, request_key
  ) VALUES (
    v_user_id, p_amount, p_method, 'pending',
    CASE WHEN p_method = 'bank' THEN p_bank_details ELSE NULL END,
    v_reference, p_request_key
  )
  RETURNING * INTO v_payout;

  UPDATE public.profiles
  SET balance_withdrawable = COALESCE(balance_withdrawable, 0) - p_amount,
      wallet_balance = COALESCE(wallet_balance, 0) - p_amount,
      updated_at = now()
  WHERE user_id = v_user_id;

  INSERT INTO public.wallet_transactions (
    user_id, amount, currency, kind, status, reference, metadata
  ) VALUES (
    v_user_id, -p_amount, 'NGN', 'withdrawal_pending', 'pending', v_reference,
    jsonb_build_object('payout_id', v_payout.id, 'method', p_method)
  );

  RETURN QUERY SELECT v_payout.id, v_reference, false;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_payout_request(numeric, text, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_payout_request(numeric, text, jsonb, uuid) TO authenticated;

COMMENT ON FUNCTION public.create_payout_request(numeric, text, jsonb, uuid)
IS 'Atomically reserves a users withdrawable balance, creates one pending payout and one matching ledger row; idempotent per user/request key.';
