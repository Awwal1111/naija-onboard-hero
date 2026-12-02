-- Preserve withdrawable/non-withdrawable classification across every NC transfer.
-- Enforce transfer eligibility inside the database so Edge Functions cannot bypass it.

CREATE OR REPLACE FUNCTION public.transfer_funds(
  sender_id uuid,
  recipient_email text,
  amount numeric,
  pin_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_role text := coalesce(auth.role(), '');
  v_recipient_id uuid;
  v_recipient_name text;
  v_sender_withdrawable numeric := 0;
  v_sender_non_withdrawable numeric := 0;
  v_sender_wallet numeric := 0;
  v_take_withdrawable numeric := 0;
  v_take_non_withdrawable numeric := 0;
  v_pin_hash text;
  v_attempts public.withdrawal_pin_attempts%ROWTYPE;
  v_created_at timestamptz;
  v_full_name text;
  v_profession text;
  v_state_name text;
  v_lga_name text;
  v_country_code text;
  v_phone_country_code text;
  v_risk_score numeric := 0;
  v_reference text := 'transfer:' || gen_random_uuid()::text;
BEGIN
  -- Authenticated direct calls may only transfer their own funds.
  -- Service-role callers are trusted server functions and must authenticate the user first.
  IF v_actor IS NULL AND v_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;
  IF v_actor IS NOT NULL AND sender_id IS DISTINCT FROM v_actor THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid sender');
  END IF;

  IF sender_id IS NULL OR amount IS NULL
     OR amount::text IN ('NaN','Infinity','-Infinity')
     OR amount <= 0 OR amount > 1000000000
     OR round(amount, 2) <> amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;
  IF recipient_email IS NULL OR length(btrim(recipient_email)) < 6
     OR length(btrim(recipient_email)) > 254 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid recipient');
  END IF;
  IF pin_hash IS NULL OR pin_hash !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'PIN must be 4 digits');
  END IF;

  -- Resolve recipient before locking both profile rows in a consistent order.
  SELECT u.id, coalesce(p.full_name, 'NaijaLancers User')
    INTO v_recipient_id, v_recipient_name
  FROM auth.users u
  JOIN public.profiles p ON p.user_id = u.id
  WHERE lower(u.email) = lower(btrim(recipient_email))
    AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
  LIMIT 1;

  IF v_recipient_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Recipient not found');
  END IF;
  IF sender_id = v_recipient_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot transfer to yourself');
  END IF;

  -- Lock sender and recipient profiles in deterministic order to prevent lost updates.
  PERFORM 1
  FROM public.profiles p
  WHERE p.user_id IN (sender_id, v_recipient_id)
  ORDER BY p.user_id
  FOR UPDATE;

  SELECT u.created_at,
         p.full_name, p.profession, p.state_name, p.lga_name,
         p.country_code, p.phone_country_code,
         coalesce(p.risk_score, 0),
         coalesce(p.balance_withdrawable, 0),
         coalesce(p.balance_non_withdrawable, 0),
         coalesce(p.wallet_balance, 0)
    INTO v_created_at, v_full_name, v_profession, v_state_name, v_lga_name,
         v_country_code, v_phone_country_code,
         v_risk_score, v_sender_withdrawable, v_sender_non_withdrawable, v_sender_wallet
  FROM auth.users u
  JOIN public.profiles p ON p.user_id = u.id
  WHERE u.id = sender_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sender not found');
  END IF;

  -- New accounts cannot move funds during their first 24 hours.
  IF v_created_at > now() - interval '24 hours' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Transfers are available after your account is at least 24 hours old.');
  END IF;

  -- Core profile fields apply globally. State and LGA are required only for Nigeria,
  -- where the product's location fields represent Nigerian administrative areas.
  -- For older Nigerian profiles with a blank country_code, +234 is a safe fallback.
  IF nullif(btrim(coalesce(v_full_name, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_profession, '')), '') IS NULL
     OR (
       coalesce(nullif(upper(btrim(v_country_code)), ''),
                CASE WHEN btrim(coalesce(v_phone_country_code, '')) = '+234' THEN 'NG' END,
                '') IN ('NG', 'NIGERIA')
       AND (
         nullif(btrim(coalesce(v_state_name, '')), '') IS NULL
         OR nullif(btrim(coalesce(v_lga_name, '')), '') IS NULL
       )
     ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Complete your profile before transferring funds.');
  END IF;

  -- Risk score is on a 0-100 scale. Scores above 20 are held for review.
  IF v_risk_score > 20 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Transfers are temporarily restricted while we review account security.');
  END IF;

  -- Serialize PIN attempts per account to stop concurrent brute-force attempts.
  INSERT INTO public.withdrawal_pin_attempts(user_id)
  VALUES (sender_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_attempts
  FROM public.withdrawal_pin_attempts
  WHERE user_id = sender_id
  FOR UPDATE;

  IF v_attempts.locked_until > now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Too many incorrect PIN attempts. Try again after 15 minutes.');
  END IF;
  IF v_attempts.locked_until IS NOT NULL AND v_attempts.locked_until <= now() THEN
    UPDATE public.withdrawal_pin_attempts
    SET failed_attempts = 0, locked_until = NULL, updated_at = now()
    WHERE user_id = sender_id;
  END IF;

  SELECT s.transaction_pin_hash INTO v_pin_hash
  FROM public.user_secrets s
  WHERE s.user_id = sender_id;

  IF v_pin_hash IS NULL OR v_pin_hash = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Please set up your transaction PIN in Settings first');
  END IF;

  IF public.crypt(pin_hash, v_pin_hash) <> v_pin_hash THEN
    UPDATE public.withdrawal_pin_attempts
    SET failed_attempts = failed_attempts + 1,
        locked_until = CASE WHEN failed_attempts + 1 >= 5
                            THEN now() + interval '15 minutes' ELSE NULL END,
        updated_at = now()
    WHERE user_id = sender_id;
    RETURN jsonb_build_object('success', false, 'error', 'Incorrect PIN');
  END IF;

  IF v_sender_wallet < amount
     OR (v_sender_withdrawable + v_sender_non_withdrawable) < amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  -- Spend withdrawable funds first, then non-withdrawable funds.
  -- Crucially, each portion arrives in the recipient's matching balance bucket.
  v_take_withdrawable := least(v_sender_withdrawable, amount);
  v_take_non_withdrawable := amount - v_take_withdrawable;

  UPDATE public.profiles
  SET balance_withdrawable = coalesce(balance_withdrawable, 0) - v_take_withdrawable,
      balance_non_withdrawable = coalesce(balance_non_withdrawable, 0) - v_take_non_withdrawable,
      wallet_balance = coalesce(wallet_balance, 0) - amount,
      updated_at = now()
  WHERE user_id = sender_id
    AND coalesce(balance_withdrawable, 0) >= v_take_withdrawable
    AND coalesce(balance_non_withdrawable, 0) >= v_take_non_withdrawable
    AND coalesce(wallet_balance, 0) >= amount;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  UPDATE public.profiles
  SET balance_withdrawable = coalesce(balance_withdrawable, 0) + v_take_withdrawable,
      balance_non_withdrawable = coalesce(balance_non_withdrawable, 0) + v_take_non_withdrawable,
      wallet_balance = coalesce(wallet_balance, 0) + amount,
      updated_at = now()
  WHERE user_id = v_recipient_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recipient profile unavailable';
  END IF;

  INSERT INTO public.wallet_transactions(user_id, amount, currency, kind, status, reference, metadata)
  VALUES
    (sender_id, -amount, 'NC', 'transfer_out', 'completed', v_reference,
      jsonb_build_object(
        'recipient_user_id', v_recipient_id,
        'recipient_name', v_recipient_name,
        'withdrawable_amount', v_take_withdrawable,
        'non_withdrawable_amount', v_take_non_withdrawable
      )),
    (v_recipient_id, amount, 'NC', 'transfer_in', 'completed', v_reference,
      jsonb_build_object(
        'sender_user_id', sender_id,
        'withdrawable_amount', v_take_withdrawable,
        'non_withdrawable_amount', v_take_non_withdrawable
      ));

  UPDATE public.withdrawal_pin_attempts
  SET failed_attempts = 0, locked_until = NULL, updated_at = now()
  WHERE user_id = sender_id;

  RETURN jsonb_build_object(
    'success', true,
    'recipient_name', v_recipient_name,
    'amount', amount,
    'withdrawable_amount', v_take_withdrawable,
    'non_withdrawable_amount', v_take_non_withdrawable
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'transfer_funds failed: %', SQLERRM;
  RETURN jsonb_build_object('success', false, 'error', 'Transfer failed. Please try again.');
END;
$function$;

REVOKE ALL ON FUNCTION public.transfer_funds(uuid, text, numeric, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.transfer_funds(uuid, text, numeric, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.transfer_funds(uuid, text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_funds(uuid, text, numeric, text) TO service_role;
