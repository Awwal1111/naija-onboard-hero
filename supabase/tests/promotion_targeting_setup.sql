-- Disposable PostgreSQL fixtures for promotion-targeting SQL tests only.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;

CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY,
  wallet_balance numeric NOT NULL DEFAULT 0,
  balance_withdrawable numeric NOT NULL DEFAULT 0,
  balance_non_withdrawable numeric NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now(),
  user_mode text,
  state_name text,
  lga_name text,
  area text,
  full_name text,
  profile_picture_url text,
  profession text,
  email_verified boolean DEFAULT false,
  phone_verified boolean DEFAULT false,
  face_verified boolean DEFAULT false,
  average_rating numeric,
  is_expert boolean DEFAULT false,
  is_premium boolean DEFAULT false,
  premium_expires_at timestamptz
);

CREATE TABLE public.posts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  content_type text,
  title text,
  content text,
  media_urls text[],
  metadata jsonb,
  likes_count integer DEFAULT 0,
  comments_count integer DEFAULT 0,
  shares_count integer DEFAULT 0,
  views_count integer DEFAULT 0,
  status text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  visibility text,
  boost_amount numeric DEFAULT 0,
  boosted_at timestamptz
);

CREATE TABLE public.jobs_services (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  title text,
  description text,
  price numeric,
  category text,
  photo_urls text[],
  status text,
  created_at timestamptz DEFAULT now(),
  boost_amount numeric DEFAULT 0,
  boosted_at timestamptz,
  average_rating numeric,
  review_count integer
);

CREATE TABLE public.job_posts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  company_name text,
  location text,
  budget_min numeric,
  budget_max numeric,
  job_type text,
  experience_level text,
  required_skills text[],
  is_remote boolean DEFAULT false,
  application_deadline timestamptz,
  applications_count integer DEFAULT 0,
  views_count integer DEFAULT 0,
  status text DEFAULT 'open',
  moderation_status text NOT NULL DEFAULT 'pending',
  featured boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_transactions (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  currency text NOT NULL DEFAULT 'NGN',
  kind text,
  amount numeric,
  status text,
  reference text,
  metadata jsonb
);

CREATE TABLE public.connections (user1_id uuid, user2_id uuid);

GRANT USAGE ON SCHEMA public, auth TO authenticated;
