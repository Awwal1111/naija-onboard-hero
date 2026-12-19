-- Freelancer-owned campaign drafts and private OAuth connection storage.
create table if not exists public.ads_campaign_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gig_id uuid references public.jobs_services(id) on delete set null,
  platform text not null check (platform in ('google','meta','both')),
  campaign_name text not null check (char_length(campaign_name) between 2 and 120),
  ad_text text not null check (char_length(ad_text) between 1 and 500),
  landing_url text not null,
  daily_budget_ngn bigint not null check (daily_budget_ngn between 50000 and 100000000),
  status text not null default 'draft' check (status in ('draft','pending_review','active','paused','rejected','failed')),
  provider_campaign_ids jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ads_campaign_drafts enable row level security;
create policy "Users can read their own ad campaign drafts" on public.ads_campaign_drafts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create their own ad campaign drafts" on public.ads_campaign_drafts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own ad campaign drafts" on public.ads_campaign_drafts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own ad campaign drafts" on public.ads_campaign_drafts for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists ads_campaign_drafts_user_created_idx on public.ads_campaign_drafts(user_id, created_at desc);

-- OAuth credentials and one-time state are backend-only; never expose tokens through the Data API.
create table if not exists public.ads_provider_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google','meta')),
  provider_account_id text,
  account_name text,
  access_token_ciphertext text not null,
  refresh_token_ciphertext text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider)
);
alter table public.ads_provider_connections enable row level security;
revoke all on public.ads_provider_connections from anon, authenticated;

create table if not exists public.ads_oauth_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google','meta')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.ads_oauth_states enable row level security;
revoke all on public.ads_oauth_states from anon, authenticated;
