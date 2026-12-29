-- Minimal disposable PostgreSQL fixture for the physical-goods migrations.
-- No production data is used. The fixture mirrors only the dependencies that
-- the goods RPC definitions reference from the active Supabase project.

DO $$
BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END;
$$;
DO $$
BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END;
$$;
DO $$
BEGIN
  CREATE ROLE service_role NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END;
$$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE storage.buckets (
  id text PRIMARY KEY,
  name text NOT NULL,
  public boolean NOT NULL DEFAULT false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
CREATE TABLE storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL REFERENCES storage.buckets(id),
  name text NOT NULL,
  owner_id uuid,
  UNIQUE(bucket_id,name)
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION storage.foldername(p_name text)
RETURNS text[] LANGUAGE sql IMMUTABLE
AS $$ SELECT ARRAY(SELECT part FROM unnest(string_to_array(p_name, '/')) WITH ORDINALITY AS p(part,ord) WHERE ord < array_length(string_to_array(p_name, '/'),1) ORDER BY ord) $$;

CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  banned_until timestamptz
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  risk_score numeric DEFAULT 0,
  wallet_balance numeric DEFAULT 0,
  balance_withdrawable numeric DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.safepay_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid REFERENCES auth.users(id),
  seller_id uuid REFERENCES auth.users(id),
  amount integer NOT NULL,
  status text NOT NULL DEFAULT 'proposed',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  disputed_at timestamptz,
  dispute_reason text,
  released_at timestamptz,
  cancelled_at timestamptz,
  admin_ruling text
);

CREATE TABLE public.withdrawal_pin_attempts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_secrets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  transaction_pin_hash text
);

CREATE TABLE public.user_wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  balance integer DEFAULT 0,
  escrow_hold integer DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  safepay_id uuid REFERENCES public.safepay_transactions(id),
  kind text NOT NULL,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'NC',
  status text NOT NULL DEFAULT 'completed',
  reference text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);


CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT COALESCE(current_setting('app.test_admin', true), 'false') = 'true' $$;

CREATE OR REPLACE FUNCTION public.propose_safepay(
  p_buyer_id uuid, p_seller_id uuid, p_amount integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_buyer_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'buyer mismatch');
  END IF;
  UPDATE public.profiles
  SET wallet_balance=wallet_balance-p_amount,
      balance_withdrawable=balance_withdrawable-p_amount,
      updated_at=now()
  WHERE user_id=p_buyer_id
    AND wallet_balance>=p_amount
    AND balance_withdrawable>=p_amount;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'insufficient test balance');
  END IF;
  INSERT INTO public.safepay_transactions(buyer_id,seller_id,amount,status)
  VALUES(p_buyer_id,p_seller_id,p_amount,'proposed')
  RETURNING id INTO v_id;
  INSERT INTO public.user_wallets(user_id,balance,escrow_hold)
  VALUES(p_buyer_id,0,p_amount)
  ON CONFLICT(user_id) DO UPDATE
    SET escrow_hold=COALESCE(public.user_wallets.escrow_hold,0)+EXCLUDED.escrow_hold,
        updated_at=now();
  INSERT INTO public.wallet_transactions(user_id,safepay_id,kind,amount,currency,status,reference,metadata)
  VALUES(p_buyer_id,v_id,'escrow_hold',-p_amount,'NC','completed','Goods test hold',
    jsonb_build_object('seller_id',p_seller_id));
  RETURN jsonb_build_object('success',true,'safepay_id',v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_safepay(p_safepay_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.safepay_transactions
  SET status='active',updated_at=now()
  WHERE id=p_safepay_id AND seller_id=auth.uid() AND status='proposed';
  IF NOT FOUND THEN RAISE EXCEPTION 'SafePay accept stub rejected'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_safepay_funds(p_safepay_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tx public.safepay_transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_tx FROM public.safepay_transactions
  WHERE id=p_safepay_id FOR UPDATE;
  IF NOT FOUND OR v_tx.buyer_id IS DISTINCT FROM auth.uid() OR v_tx.status<>'complete' THEN
    RAISE EXCEPTION 'SafePay release stub rejected';
  END IF;
  UPDATE public.user_wallets
  SET escrow_hold=escrow_hold-v_tx.amount,updated_at=now()
  WHERE user_id=v_tx.buyer_id AND escrow_hold>=v_tx.amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Test escrow hold insufficient'; END IF;
  UPDATE public.profiles
  SET wallet_balance=wallet_balance+v_tx.amount,
      balance_withdrawable=balance_withdrawable+v_tx.amount,
      updated_at=now()
  WHERE user_id=v_tx.seller_id;
  INSERT INTO public.wallet_transactions(user_id,safepay_id,kind,amount,currency,status,reference)
  VALUES(v_tx.seller_id,p_safepay_id,'payment_received',v_tx.amount,'NC','completed','Goods test release');
  UPDATE public.safepay_transactions SET status='released',released_at=now(),updated_at=now()
  WHERE id=p_safepay_id;
END;
$$;
