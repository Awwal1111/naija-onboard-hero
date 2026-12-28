-- Independent external vacancy inventory for Local Daily Jobs.
-- This table is deliberately separate from client job posts, gigs, orders and contracts.

create table if not exists public.external_job_listings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company_name text not null,
  description text not null,
  location text,
  country_code text,
  work_arrangement text not null default 'onsite'
    check (work_arrangement in ('onsite', 'hybrid', 'remote')),
  employment_type text,
  experience_level text,
  required_skills text[] not null default '{}',
  source_name text not null,
  source_url text not null check (source_url ~* '^https?://'),
  application_url text not null check (application_url ~* '^https?://'),
  external_id text,
  eligibility text not null default 'unknown'
    check (eligibility in ('nigeria', 'worldwide', 'selected_countries', 'unknown')),
  selected_countries text[] not null default '{}',
  salary_text text,
  posted_at timestamptz,
  deadline_at timestamptz,
  last_verified_at timestamptz,
  expires_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'expired', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists external_job_listings_public_feed_idx
  on public.external_job_listings (status, posted_at desc, created_at desc);

create index if not exists external_job_listings_expiry_idx
  on public.external_job_listings (expires_at)
  where status = 'published';

create unique index if not exists external_job_listings_source_external_id_uidx
  on public.external_job_listings (lower(source_name), external_id)
  where external_id is not null and external_id <> '';

alter table public.external_job_listings enable row level security;

grant select on public.external_job_listings to anon, authenticated;
grant insert, update, delete on public.external_job_listings to authenticated;

drop policy if exists "Published external jobs are public" on public.external_job_listings;
create policy "Published external jobs are public"
  on public.external_job_listings
  for select
  to anon, authenticated
  using (
    status = 'published'
    and (expires_at is null or expires_at > now())
  );

drop policy if exists "Admins can view all external jobs" on public.external_job_listings;
create policy "Admins can view all external jobs"
  on public.external_job_listings
  for select
  to authenticated
  using (public.has_admin_access());

drop policy if exists "Admins can insert external jobs" on public.external_job_listings;
create policy "Admins can insert external jobs"
  on public.external_job_listings
  for insert
  to authenticated
  with check (public.has_admin_access());

drop policy if exists "Admins can update external jobs" on public.external_job_listings;
create policy "Admins can update external jobs"
  on public.external_job_listings
  for update
  to authenticated
  using (public.has_admin_access())
  with check (public.has_admin_access());

drop policy if exists "Admins can delete external jobs" on public.external_job_listings;
create policy "Admins can delete external jobs"
  on public.external_job_listings
  for delete
  to authenticated
  using (public.has_admin_access());

comment on table public.external_job_listings is
  'External job vacancies for Local Daily Jobs. Never use for client-posted jobs or freelance gigs.';
