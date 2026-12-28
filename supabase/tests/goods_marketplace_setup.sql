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
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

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
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;

CREATE OR REPLACE FUNCTION public.propose_safepay(uuid, uuid, integer)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER
AS $$ SELECT jsonb_build_object('success', false, 'error', 'test fixture only') $$;

CREATE OR REPLACE FUNCTION public.accept_safepay(uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN; END $$;

CREATE OR REPLACE FUNCTION public.release_safepay_funds(uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN; END $$;
