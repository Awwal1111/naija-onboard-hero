-- Reversible, auditable account restrictions for admin moderation.
-- Does not delete, freeze, or alter wallet balances, escrow, or ledger history.
CREATE TABLE IF NOT EXISTS public.account_restrictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 1000),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  lifted_by uuid REFERENCES auth.users(id),
  lifted_at timestamptz,
  lift_reason text,
  CONSTRAINT account_restrictions_active_unique UNIQUE (user_id, created_at)
);
CREATE INDEX IF NOT EXISTS account_restrictions_user_active_idx
  ON public.account_restrictions(user_id, expires_at) WHERE lifted_at IS NULL;
ALTER TABLE public.account_restrictions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view account restrictions" ON public.account_restrictions;
CREATE POLICY "Admins can view account restrictions"
  ON public.account_restrictions FOR SELECT TO authenticated
  USING (public.is_admin_user());

CREATE OR REPLACE FUNCTION public.is_account_restricted(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.account_restrictions r
    WHERE r.user_id = p_user_id
      AND r.lifted_at IS NULL
      AND (r.expires_at IS NULL OR r.expires_at > now())
  );
$$;
REVOKE ALL ON FUNCTION public.is_account_restricted(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_account_restricted(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_account_restriction(
  p_user_id uuid, p_reason text, p_lift boolean DEFAULT false, p_lift_reason text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'A valid target account is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Target account not found';
  END IF;
  IF p_lift THEN
    UPDATE public.account_restrictions
      SET lifted_by = auth.uid(), lifted_at = now(),
          lift_reason = NULLIF(trim(p_lift_reason), '')
    WHERE user_id = p_user_id AND lifted_at IS NULL
      AND (expires_at IS NULL OR expires_at > now());
    RETURN jsonb_build_object('success', true, 'action', 'unbanned');
  END IF;
  IF NULLIF(trim(p_reason), '') IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A ban reason of at least 3 characters is required';
  END IF;
  IF public.is_account_restricted(p_user_id) THEN
    RETURN jsonb_build_object('success', true, 'action', 'already_banned');
  END IF;
  INSERT INTO public.account_restrictions(user_id, reason, created_by)
    VALUES (p_user_id, trim(p_reason), auth.uid()) RETURNING id INTO v_id;
  RETURN jsonb_build_object('success', true, 'action', 'banned', 'restriction_id', v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_account_restriction(uuid,text,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_account_restriction(uuid,text,boolean,text) TO authenticated;

-- Replace the transfer RPC with the existing ledger-safe flow plus server-side
-- restriction checks for both parties. Preserve signature and response contract.
CREATE OR REPLACE FUNCTION public.transfer_funds(sender_id uuid, recipient_email text, amount numeric, pin_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public'
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  recipient_record RECORD;
  sender_balance numeric;
  sender_pin text;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  IF sender_id IS DISTINCT FROM authenticated_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid sender');
  END IF;
  IF public.is_account_restricted(authenticated_user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Your account is restricted. Contact NaijaLancers support.');
  END IF;
  IF amount IS NULL OR amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;
  SELECT p.balance_withdrawable, s.transaction_pin
    INTO sender_balance, sender_pin
  FROM public.profiles p
  LEFT JOIN public.user_secrets s ON s.user_id = p.user_id
  WHERE p.user_id = authenticated_user_id
  FOR UPDATE OF p;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Sender not found'); END IF;
  IF sender_pin IS NULL OR sender_pin = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Please set up your transaction PIN in Settings first');
  END IF;
  IF sender_pin <> pin_hash THEN RETURN jsonb_build_object('success', false, 'error', 'Incorrect PIN'); END IF;
  SELECT au.id AS user_id, au.email, p.full_name
    INTO recipient_record
  FROM auth.users au LEFT JOIN public.profiles p ON p.user_id = au.id
  WHERE lower(au.email) = lower(recipient_email) LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Recipient not found'); END IF;
  IF public.is_account_restricted(recipient_record.user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Recipient account is restricted and cannot receive transfers.');
  END IF;
  IF authenticated_user_id = recipient_record.user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot transfer to yourself');
  END IF;
  IF coalesce(sender_balance, 0) < amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;
  UPDATE public.profiles
    SET balance_withdrawable = balance_withdrawable - amount,
        wallet_balance = wallet_balance - amount, updated_at = now()
    WHERE user_id = authenticated_user_id;
  UPDATE public.profiles
    SET balance_withdrawable = coalesce(balance_withdrawable, 0) + amount,
        wallet_balance = coalesce(wallet_balance, 0) + amount, updated_at = now()
    WHERE user_id = recipient_record.user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recipient profile not found'; END IF;
  INSERT INTO public.wallet_transactions (user_id, kind, amount, status, reference)
  VALUES
    (authenticated_user_id, 'transfer_out', -amount, 'completed', 'Transfer to ' || coalesce(recipient_record.full_name, recipient_record.email)),
    (recipient_record.user_id, 'transfer_in', amount, 'completed', 'Transfer received');
  RETURN jsonb_build_object('success', true, 'recipient_name', coalesce(recipient_record.full_name, recipient_record.email), 'amount', amount);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', 'Transfer failed: ' || SQLERRM);
END;
$function$;
REVOKE ALL ON FUNCTION public.transfer_funds(uuid,text,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_funds(uuid,text,numeric,text) TO authenticated, service_role;
