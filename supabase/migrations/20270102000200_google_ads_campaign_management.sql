-- Google Ads campaign management: user-owned campaigns, account metadata and reporting cache.
alter table public.ads_campaign_drafts
  add column if not exists google_customer_id text,
  add column if not exists google_campaign_resource_name text,
  add column if not exists google_campaign_id text,
  add column if not exists currency_code text,
  add column if not exists last_metrics_sync_at timestamptz,
  add column if not exists impressions bigint not null default 0,
  add column if not exists clicks bigint not null default 0,
  add column if not exists cost_micros bigint not null default 0,
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists keywords text[] not null default '{}';

create index if not exists ads_campaign_drafts_google_customer_idx
  on public.ads_campaign_drafts(user_id, google_customer_id, created_at desc);

-- Customer account metadata is safe to expose to the owning user; OAuth tokens remain backend-only.
create table if not exists public.ads_google_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_id text not null check (customer_id ~ '^[0-9]{10}
  descriptive_name text,
  currency_code text not null,
  manager boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(user_id, customer_id)
);
alter table public.ads_google_customers enable row level security;
drop policy if exists "Users can read their Google Ads customers" on public.ads_google_customers;
create policy "Users can read their Google Ads customers"
  on public.ads_google_customers for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.ads_google_customers from anon, authenticated;
grant select on public.ads_google_customers to authenticated;

-- Keep live campaign state separate from draft state.
alter table public.ads_campaign_drafts
  drop constraint if exists ads_campaign_drafts_status_check;
alter table public.ads_campaign_drafts
  add constraint ads_campaign_drafts_status_check
  check (status in ('draft','pending_review','active','paused','rejected','failed','removed'));
),
  descriptive_name text,
  currency_code text not null,
  manager boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(user_id, customer_id)
);
alter table public.ads_google_customers enable row level security;
drop policy if exists "Users can read their Google Ads customers" on public.ads_google_customers;
create policy "Users can read their Google Ads customers"
  on public.ads_google_customers for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.ads_google_customers from anon, authenticated;
grant select on public.ads_google_customers to authenticated;

-- Keep live campaign state separate from draft state.
alter table public.ads_campaign_drafts
  drop constraint if exists ads_campaign_drafts_status_check;
alter table public.ads_campaign_drafts
  add constraint ads_campaign_drafts_status_check
  check (status in ('draft','pending_review','active','paused','rejected','failed','removed'));
