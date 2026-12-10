-- Make escrow settlement and refund a single database transaction.
-- The Edge Functions authenticate the caller and pass the verified user id.
-- Only service_role may execute these SECURITY DEFINER entry points.

CREATE TABLE IF NOT EXISTS public.escrow_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  escrow_payment_id uuid NOT NULL UNIQUE REFERENCES public.escrow_payments(id),
  job_id uuid NOT NULL,
  client_id uuid NOT NULL,
  expert_id uuid NOT NULL,
  gross_amount numeric NOT NULL CHECK (gross_amount > 0),
  expert_amount numeric NOT NULL CHECK (expert_amount >= 0),
  platform_amount numeric NOT NULL CHECK (platform_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.escrow_commissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.escrow_commissions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.escrow_commissions TO service_role;

CREATE OR REPLACE FUNCTION public.release_escrow_atomic(
  p_escrow_id uuid,
  p_actor_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_escrow public.escrow_payments%ROWTYPE;
  v_commission numeric;
  v_expert_amount numeric;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated actor is required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_escrow
  FROM public.escrow_payments
  WHERE id = p_escrow_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Escrow payment not found';
  END IF;
  IF v_escrow.client_id <> p_actor_id THEN
    RAISE EXCEPTION 'Only the client can release this escrow' USING ERRCODE = '42501';
  END IF;
  IF v_escrow.status <> 'holding' THEN
    RAISE EXCEPTION 'Escrow payment is not in holding status';
  END IF;
  IF v_escrow.amount <= 0 THEN
    RAISE EXCEPTION 'Invalid escrow amount';
  END IF;

  v_commission := round(v_escrow.amount * 0.05, 2);
  v_expert_amount := v_escrow.amount - v_commission;

  INSERT INTO public.wallets (user_id, balance, last_update)
  VALUES (v_escrow.expert_id, v_expert_amount, now())
  ON CONFLICT (user_id) DO UPDATE
    SET balance = public.wallets.balance + EXCLUDED.balance,
        last_update = now();

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) + v_expert_amount,
      updated_at = now()
  WHERE user_id = v_escrow.expert_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expert profile not found; escrow settlement rolled back';
  END IF;

  INSERT INTO public.wallet_transactions
    (user_id, amount, currency, kind, status, reference, metadata)
  VALUES
    (v_escrow.expert_id, v_expert_amount, 'NGN', 'escrow_release', 'completed',
     'escrow:' || p_escrow_id::text,
     jsonb_build_object('escrow_id', p_escrow_id, 'job_id', v_escrow.job_id,
                        'gross_amount', v_escrow.amount, 'platform_commission', v_commission));

  INSERT INTO public.escrow_commissions
    (escrow_payment_id, job_id, client_id, expert_id, gross_amount, expert_amount, platform_amount)
  VALUES
    (v_escrow.id, v_escrow.job_id, v_escrow.client_id, v_escrow.expert_id,
     v_escrow.amount, v_expert_amount, v_commission);

  UPDATE public.escrow_payments
  SET status = 'released', released_at = now()
  WHERE id = p_escrow_id;

  RETURN jsonb_build_object('success', true, 'escrow_id', p_escrow_id,
                            'expert_id', v_escrow.expert_id,
                            'amount_released', v_escrow.amount,
                            'expert_amount', v_expert_amount,
                            'platform_commission', v_commission);
END;
$$;

CREATE OR REPLACE FUNCTION public.refund_escrow_atomic(
  p_escrow_id uuid,
  p_actor_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_escrow public.escrow_payments%ROWTYPE;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated actor is required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_escrow
  FROM public.escrow_payments
  WHERE id = p_escrow_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Escrow payment not found';
  END IF;
  IF p_actor_id <> v_escrow.client_id AND p_actor_id <> v_escrow.expert_id THEN
    RAISE EXCEPTION 'Unauthorized to refund this escrow' USING ERRCODE = '42501';
  END IF;
  IF v_escrow.status <> 'holding' THEN
    RAISE EXCEPTION 'Escrow payment is not in holding status';
  END IF;
  IF v_escrow.amount <= 0 THEN
    RAISE EXCEPTION 'Invalid escrow amount';
  END IF;

  INSERT INTO public.wallets (user_id, balance, last_update)
  VALUES (v_escrow.client_id, v_escrow.amount, now())
  ON CONFLICT (user_id) DO UPDATE
    SET balance = public.wallets.balance + EXCLUDED.balance,
        last_update = now();

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) + v_escrow.amount,
      updated_at = now()
  WHERE user_id = v_escrow.client_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client profile not found; escrow refund rolled back';
  END IF;

  INSERT INTO public.wallet_transactions
    (user_id, amount, currency, kind, status, reference, metadata)
  VALUES
    (v_escrow.client_id, v_escrow.amount, 'NGN', 'escrow_refund', 'completed',
     'escrow_refund:' || p_escrow_id::text,
     jsonb_build_object('escrow_id', p_escrow_id, 'job_id', v_escrow.job_id));

  UPDATE public.escrow_payments
  SET status = 'refunded', refunded_at = now()
  WHERE id = p_escrow_id;

  RETURN jsonb_build_object('success', true, 'escrow_id', p_escrow_id,
                            'client_id', v_escrow.client_id,
                            'amount_refunded', v_escrow.amount);
END;
$$;

REVOKE ALL ON FUNCTION public.release_escrow_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refund_escrow_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_escrow_atomic(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_escrow_atomic(uuid, uuid) TO service_role;
