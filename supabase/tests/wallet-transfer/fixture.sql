\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '')
$$;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY, email text, created_at timestamptz NOT NULL,
  deleted_at timestamptz, banned_until timestamptz
);
CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  full_name text, profession text, state_name text, lga_name text,
  country_code text, phone_country_code text DEFAULT '+234',
  risk_score numeric DEFAULT 0, wallet_balance numeric DEFAULT 0,
  balance_withdrawable numeric DEFAULT 0, balance_non_withdrawable numeric DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.withdrawal_pin_attempts (
  user_id uuid PRIMARY KEY, failed_attempts integer DEFAULT 0,
  locked_until timestamptz, updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.user_secrets (user_id uuid PRIMARY KEY, transaction_pin_hash text);
CREATE TABLE public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  amount numeric NOT NULL, currency text NOT NULL DEFAULT 'NGN',
  kind text NOT NULL, status text NOT NULL DEFAULT 'completed'
    CHECK (status IN ('pending','completed','failed')),
  reference text, metadata jsonb, created_at timestamptz DEFAULT now()
);

CREATE TABLE public.transfer_idempotency (
  sender_id uuid NOT NULL, idempotency_key uuid NOT NULL,
  request_fingerprint text NOT NULL, result jsonb NOT NULL,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY(sender_id,idempotency_key)
);
