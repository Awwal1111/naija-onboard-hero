-- Persistent, bidirectional user-to-job matching for internal and external vacancies.
create table if not exists public.job_user_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  job_source text not null check (job_source in ('internal', 'external')),
  job_id uuid not null,
  match_score integer not null check (match_score between 0 and 100),
  matched_skills text[] not null default '{}',
  match_reasons jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  calculated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_source, job_id)
);

create index if not exists job_user_matches_user_active_score_idx
  on public.job_user_matches (user_id, is_active, match_score desc);
create index if not exists job_user_matches_job_idx
  on public.job_user_matches (job_source, job_id, is_active);

alter table public.job_user_matches enable row level security;
drop policy if exists "Users can read their own job matches" on public.job_user_matches;
create policy "Users can read their own job matches"
  on public.job_user_matches for select to authenticated
  using (auth.uid() = user_id);
revoke all on public.job_user_matches from anon, authenticated;
grant select on public.job_user_matches to authenticated;

create table if not exists public.job_match_queue (
  id bigint generated always as identity primary key,
  event_key text not null unique,
  event_type text not null check (event_type in ('user', 'job')),
  user_id uuid,
  job_source text check (job_source in ('internal', 'external')),
  job_id uuid,
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  check (
    (event_type = 'user' and user_id is not null and job_source is null and job_id is null)
    or
    (event_type = 'job' and user_id is null and job_source is not null and job_id is not null)
  )
);
create index if not exists job_match_queue_pending_idx
  on public.job_match_queue (status, created_at) where status in ('pending', 'failed');
alter table public.job_match_queue enable row level security;
revoke all on public.job_match_queue from anon, authenticated;

create or replace function public.enqueue_user_job_matching()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_user_id uuid;
begin
  v_user_id := coalesce(new.user_id, old.user_id);
  insert into public.job_match_queue (event_key, event_type, user_id)
  values ('user:' || v_user_id::text, 'user', v_user_id)
  on conflict (event_key) do update
    set status = 'pending', attempts = 0, last_error = null, created_at = now(), processed_at = null;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$do$;

create or replace function public.enqueue_internal_job_matching()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.job_match_queue (event_key, event_type, job_source, job_id)
  values ('internal:' || new.id::text, 'job', 'internal', new.id)
  on conflict (event_key) do update
    set status = 'pending', attempts = 0, last_error = null, created_at = now(), processed_at = null;
  return new;
end;
$;

create or replace function public.enqueue_external_job_matching()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.job_match_queue (event_key, event_type, job_source, job_id)
  values ('external:' || new.id::text, 'job', 'external', new.id)
  on conflict (event_key) do update
    set status = 'pending', attempts = 0, last_error = null, created_at = now(), processed_at = null;
  return new;
end;
$do$;

drop trigger if exists profiles_enqueue_job_matching on public.profiles;
create trigger profiles_enqueue_job_matching
after insert or update of profession, bio, state_name, lga_name, country_code, user_mode
on public.profiles for each row execute function public.enqueue_user_job_matching();

drop trigger if exists skills_enqueue_job_matching on public.skills;
create trigger skills_enqueue_job_matching
after insert or update or delete on public.skills
for each row execute function public.enqueue_user_job_matching();

drop trigger if exists job_posts_enqueue_matching on public.job_posts;
create trigger job_posts_enqueue_matching
after insert or update of title, description, required_skills, status, moderation_status, location, is_remote, application_deadline
on public.job_posts for each row execute function public.enqueue_internal_job_matching();

drop trigger if exists external_jobs_enqueue_matching on public.external_job_listings;
create trigger external_jobs_enqueue_matching
after insert or update of title, description, required_skills, status, location, work_arrangement, eligibility, selected_countries, deadline_at, expires_at
on public.external_job_listings for each row execute function public.enqueue_external_job_matching();

-- Backfill existing users and currently available vacancies. The worker will process
-- these in batches; it does not run a large matching loop inside this migration.
insert into public.job_match_queue (event_key, event_type, user_id)
select 'user:' || p.user_id::text, 'user', p.user_id
from public.profiles p
where coalesce(p.user_mode, 'both') in ('freelancer', 'both')
on conflict (event_key) do update
  set status = 'pending', attempts = 0, last_error = null, created_at = now(), processed_at = null;
insert into public.job_match_queue (event_key, event_type, job_source, job_id)
select 'internal:' || j.id::text, 'job', 'internal', j.id
from public.job_posts j
where j.status = 'open' and j.moderation_status = 'approved'
  and (j.application_deadline is null or j.application_deadline > now())
on conflict (event_key) do update
  set status = 'pending', attempts = 0, last_error = null, created_at = now(), processed_at = null;
insert into public.job_match_queue (event_key, event_type, job_source, job_id)
select 'external:' || j.id::text, 'job', 'external', j.id
from public.external_job_listings j
where j.status = 'published'
  and (j.deadline_at is null or j.deadline_at > now())
  and (j.expires_at is null or j.expires_at > now())
on conflict (event_key) do update
  set status = 'pending', attempts = 0, last_error = null, created_at = now(), processed_at = null;


-- Read-only RPC used by the existing job recommendation surface.
create or replace function public.get_my_job_matches(p_limit integer default 20, p_offset integer default 0)
returns table (
  id uuid, source text, title text, description text, company_name text, location text,
  budget_min numeric, budget_max numeric, job_type text, experience_level text,
  required_skills text[], is_remote boolean, created_at timestamptz, user_id uuid,
  poster_name text, poster_picture text, poster_profession text, relevance_score numeric,
  application_url text, match_reasons jsonb, matched_skills text[]
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  with available_jobs as (
    select j.id, 'internal'::text as source, j.title, j.description, j.company_name, j.location,
      j.budget_min::numeric, j.budget_max::numeric, j.job_type, j.experience_level,
      coalesce(j.required_skills, '{}'::text[]) as required_skills, coalesce(j.is_remote,false) as is_remote,
      j.created_at, j.user_id, p.full_name as poster_name, p.profile_picture_url as poster_picture,
      p.profession as poster_profession, j.external_url as application_url
    from public.job_posts j
    left join public.profiles p on p.user_id = j.user_id
    where j.status = 'open' and j.moderation_status = 'approved'
      and (j.application_deadline is null or j.application_deadline > now())
    union all
    select e.id, 'external'::text, e.title, e.description, e.company_name, e.location,
      null::numeric, null::numeric, e.employment_type, e.experience_level,
      e.required_skills, (e.work_arrangement ilike '%remote%'), coalesce(e.posted_at,e.created_at),
      null::uuid, e.company_name, null::text, null::text, e.application_url
    from public.external_job_listings e
    where e.status = 'published'
      and (e.deadline_at is null or e.deadline_at > now())
      and (e.expires_at is null or e.expires_at > now())
  )
  select j.id, j.source, j.title, j.description, j.company_name, j.location,
    j.budget_min, j.budget_max, j.job_type, j.experience_level, j.required_skills,
    j.is_remote, j.created_at, j.user_id, j.poster_name, j.poster_picture, j.poster_profession,
    m.match_score::numeric, j.application_url, m.match_reasons, m.matched_skills
  from public.job_user_matches m
  join available_jobs j on j.id = m.job_id and j.source = m.job_source
  where m.user_id = auth.uid() and m.is_active = true
  order by m.match_score desc, j.created_at desc
  limit least(greatest(coalesce(p_limit,20),1),100)
  offset greatest(coalesce(p_offset,0),0);
end;
$$;
revoke all on function public.get_my_job_matches(integer,integer) from public, anon;
grant execute on function public.get_my_job_matches(integer,integer) to authenticated;

-- The worker drains event rows every five minutes. It authenticates using the
-- same Vault-backed internal invocation helper as existing scheduled functions.
do $do$
begin
  if not exists (select 1 from cron.job where jobname = 'automatic-user-job-matching') then
    perform cron.schedule(
      'automatic-user-job-matching',
      '*/5 * * * *',
      $$select util.invoke_internal_function('match-users-and-jobs');$$
    );
  end if;
end;
$$;
