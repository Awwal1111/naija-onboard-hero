-- Universal SafePay payment links: trusted creation, public-safe lookup and PIN-protected funding.
-- This release supports direct SafePay links. The schema carries a context discriminator
-- so the same UI/API can be adapted to other escrow ledgers without merging their settlement rules.
BEGIN;

ALTER TABLE public.safepay_payment_links
  ADD COLUMN IF NOT EXISTS context_type text NOT NULL DEFAULT 'safepay',
  ADD COLUMN IF NOT EXISTS context_id uuid,
  ADD COLUMN IF NOT EXISTS title text;

ALTER TABLE public.safepay_payment_links
  DROP CONSTRAINT IF EXISTS safepay_payment_links_context_type_check;
ALTER TABLE public.safepay_payment_links
  ADD CONSTRAINT safepay_payment_links_context_type_check
  CHECK (context_type IN ('safepay'));

CREATE INDEX IF NOT EXISTS idx_safepay_payment_links_context
  ON public.safepay_payment_links(context_type, context_id)
  WHERE context_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_safepay_payment_link(
  p_amount integer,
  p_note text DEFAULT NULL,
  p_expires_hours integer DEFAULT 168
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_seller uuid := auth.uid();
  v_code text;
  v_id uuid;
BEGIN
  IF v_seller IS NULL THEN
    RETURN jsonb_build_object('success',false,'error','Authentication required');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000 THEN
    RETURN jsonb_build_object('success',false,'error','Enter a valid amount');
  END IF;
  IF p_note IS NOT NULL AND length(p_note) > 500 THEN
    RETURN jsonb_build_object('success',false,'error','Note is too long');
  END IF;
  IF p_expires_hours IS NULL OR p_expires_hours < 1 OR p_expires_hours > 720 THEN
    RETURN jsonb_build_object('success',false,'error','Expiry must be between 1 hour and 30 days');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=v_seller) THEN
    RETURN jsonb_build_object('success',false,'error','Complete your profile before requesting payment');
  END IF;

  v_code := lower(substr(replace(gen_random_uuid()::text,'-',''),1,20));
  INSERT INTO public.safepay_payment_links
    (seller_id,short_code,amount,currency,note,title,context_type,expires_at)
  VALUES
    (v_seller,v_code,p_amount,'NC',NULLIF(btrim(p_note),''),NULLIF(btrim(p_note),''),'safepay',
     now() + make_interval(hours => p_expires_hours))
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success',true,'id',v_id,'short_code',v_code,
    'expires_at',now() + make_interval(hours => p_expires_hours));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_safepay_payment_link(p_short_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link public.safepay_payment_links%ROWTYPE;
  v_seller_name text;
  v_seller_username text;
BEGIN
  IF p_short_code IS NULL OR p_short_code !~ '^[a-f0-9]{20}$' THEN
    RETURN jsonb_build_object('success',false,'error','Payment link not found');
  END IF;

  SELECT * INTO v_link
  FROM public.safepay_payment_links
  WHERE short_code=p_short_code
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success',false,'error','Payment link not found');
  END IF;

  SELECT COALESCE(NULLIF(p.full_name,''),'NaijaLancers user'), p.username
  INTO v_seller_name,v_seller_username
  FROM public.profiles p WHERE p.user_id=v_link.seller_id;

  IF v_link.status='pending' AND v_link.expires_at <= now() THEN
    UPDATE public.safepay_payment_links
    SET status='expired',updated_at=now()
    WHERE id=v_link.id AND status='pending';
    v_link.status := 'expired';
  END IF;

  RETURN jsonb_build_object(
    'success',true,'amount',v_link.amount,'currency',v_link.currency,
    'note',v_link.note,'title',v_link.title,'status',v_link.status,
    'expires_at',v_link.expires_at,'seller_name',v_seller_name,
    'seller_username',v_seller_username,
    'already_paid',v_link.status='funded'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.fund_safepay_payment_link(
  p_short_code text,
  p_pin text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payer uuid := auth.uid();
  v_link public.safepay_payment_links%ROWTYPE;
  v_pin_hash text;
  v_attempts public.withdrawal_pin_attempts%ROWTYPE;
  v_funding jsonb;
  v_safepay_id uuid;
  v_wallet_tx_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_created_at timestamptz;
BEGIN
  IF v_payer IS NULL THEN
    RETURN jsonb_build_object('success',false,'error','Sign in to pay this request');
  END IF;
  IF p_short_code IS NULL OR p_short_code !~ '^[a-f0-9]{20}$' THEN
    RETURN jsonb_build_object('success',false,'error','Payment link not found');
  END IF;
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success',false,'error','Enter your 4-digit transaction PIN');
  END IF;

  SELECT * INTO v_link FROM public.safepay_payment_links
  WHERE short_code=p_short_code FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','Payment link not found'); END IF;
  IF v_link.status <> 'pending' THEN
    RETURN jsonb_build_object('success',false,'error',
      CASE WHEN v_link.status='funded' THEN 'This payment link has already been paid'
           WHEN v_link.status='expired' THEN 'This payment link has expired'
           ELSE 'This payment link is no longer active' END);
  END IF;
  IF v_link.expires_at <= now() THEN
    UPDATE public.safepay_payment_links SET status='expired',updated_at=now() WHERE id=v_link.id;
    RETURN jsonb_build_object('success',false,'error','This payment link has expired');
  END IF;
  IF v_link.seller_id=v_payer THEN
    RETURN jsonb_build_object('success',false,'error','You cannot pay your own payment link');
  END IF;

  INSERT INTO public.withdrawal_pin_attempts(user_id)
  VALUES(v_payer) ON CONFLICT(user_id) DO NOTHING;
  SELECT * INTO v_attempts FROM public.withdrawal_pin_attempts
  WHERE user_id=v_payer FOR UPDATE;
  IF v_attempts.locked_until > now() THEN
    RETURN jsonb_build_object('success',false,'error','Too many incorrect PIN attempts. Try again in 15 minutes.');
  END IF;
  IF v_attempts.locked_until IS NOT NULL AND v_attempts.locked_until <= now() THEN
    UPDATE public.withdrawal_pin_attempts SET failed_attempts=0,locked_until=NULL,updated_at=now()
    WHERE user_id=v_payer;
  END IF;

  SELECT transaction_pin_hash INTO v_pin_hash
  FROM public.user_secrets WHERE user_id=v_payer;
  IF v_pin_hash IS NULL OR v_pin_hash='' THEN
    RETURN jsonb_build_object('success',false,'error','Set up your transaction PIN in Settings first');
  END IF;
  IF public.crypt(p_pin,v_pin_hash) <> v_pin_hash THEN
    UPDATE public.withdrawal_pin_attempts
    SET failed_attempts=failed_attempts+1,
        locked_until=CASE WHEN failed_attempts+1 >= 5 THEN now()+interval '15 minutes' ELSE NULL END,
        updated_at=now()
    WHERE user_id=v_payer;
    RETURN jsonb_build_object('success',false,'error','Incorrect PIN');
  END IF;

  SELECT p.* INTO v_profile
  FROM public.profiles p
  JOIN auth.users u ON u.id=p.user_id
  WHERE p.user_id=v_payer AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
  FOR UPDATE OF p;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','Your account is unavailable'); END IF;

  SELECT created_at INTO v_created_at FROM auth.users WHERE id=v_payer;
  IF v_created_at > now()-interval '24 hours' THEN
    RETURN jsonb_build_object('success',false,'error','Payments are available after your account is at least 24 hours old');
  END IF;
  IF COALESCE(v_profile.risk_score,0)>20 THEN
    RETURN jsonb_build_object('success',false,'error','Payments are temporarily restricted while we review account security');
  END IF;

  v_funding := public.propose_safepay(v_payer,v_link.seller_id,v_link.amount);
  IF COALESCE((v_funding->>'success')::boolean,false) IS NOT TRUE THEN
    RETURN jsonb_build_object('success',false,'error',COALESCE(v_funding->>'error','Payment could not be funded'));
  END IF;
  v_safepay_id := (v_funding->>'safepay_id')::uuid;

  SELECT id INTO v_wallet_tx_id FROM public.wallet_transactions
  WHERE safepay_id=v_safepay_id AND user_id=v_payer AND kind='escrow_hold'
  ORDER BY created_at DESC LIMIT 1;

  UPDATE public.safepay_transactions
  SET payment_link_id=v_link.id,
      funding_wallet_transaction_id=v_wallet_tx_id,
      expires_at=GREATEST(COALESCE(expires_at,now()+interval '7 days'),now()+interval '7 days'),
      updated_at=now()
  WHERE id=v_safepay_id;

  UPDATE public.safepay_payment_links
  SET status='funded',payer_id=v_payer,safepay_id=v_safepay_id,
      funding_wallet_transaction_id=v_wallet_tx_id,funded_at=now(),updated_at=now()
  WHERE id=v_link.id AND status='pending';

  UPDATE public.withdrawal_pin_attempts
  SET failed_attempts=0,locked_until=NULL,updated_at=now()
  WHERE user_id=v_payer;

  INSERT INTO public.notifications(user_id,type,title,message,data)
  VALUES
    (v_link.seller_id,'safepay_payment_link_paid','Payment secured',
      'A payment link was funded and the money is held in SafePay escrow.',
      jsonb_build_object('safepay_id',v_safepay_id,'payment_link_id',v_link.id)),
    (v_payer,'safepay_payment_link_paid','Payment secured',
      'Your payment is held in SafePay escrow until the work is completed and approved.',
      jsonb_build_object('safepay_id',v_safepay_id,'payment_link_id',v_link.id));

  RETURN jsonb_build_object('success',true,'safepay_id',v_safepay_id,
    'amount',v_link.amount,'status','proposed');
END;
$$;

REVOKE ALL ON FUNCTION public.create_safepay_payment_link(integer,text,integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.fund_safepay_payment_link(text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.get_safepay_payment_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_safepay_payment_link(integer,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fund_safepay_payment_link(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_safepay_payment_link(text) TO anon,authenticated,service_role;

COMMIT;
