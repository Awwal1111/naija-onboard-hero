-- Internal NaijaLancers operations case register.
-- Apply only after review and explicit deployment approval.
-- Private schema keeps operations records out of the public Data API.

create schema if not exists private;

create table if not exists private.operations_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  support_ticket_id uuid references public.support_tickets(id) on delete set null,
  feature_key text not null,
  issue_fingerprint text,
  summary text not null,
  status text not null default 'new'
    check (status in (
      'new','investigating','awaiting_user','in_progress',
      'fixed_pending_verification','fixed_verified','escalated_owner','closed'
    )),
  severity text not null default 'normal'
    check (severity in ('low','normal','high','critical')),
  source text not null default 'platform_review',
  gmail_thread_id text,
  last_gmail_message_id text,
  last_activity_at timestamptz not null default now(),
  next_action text,
  next_action_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint operations_cases_summary_nonempty check (length(btrim(summary)) > 0),
  constraint operations_cases_feature_nonempty check (length(btrim(feature_key)) > 0)
);

comment on table private.operations_cases is
  'Internal support/operations cases. Never expose to end-user clients.';
comment on column private.operations_cases.gmail_thread_id is
  'Exact Gmail thread ID used to attach later replies to the same case. Do not store full email bodies here.';
comment on column private.operations_cases.issue_fingerprint is
  'Stable, non-sensitive issue key used to avoid duplicate open cases for the same user and feature.';

create unique index if not exists operations_cases_gmail_thread_uidx
  on private.operations_cases (gmail_thread_id)
  where gmail_thread_id is not null;

create unique index if not exists operations_cases_open_issue_uidx
  on private.operations_cases (user_id, feature_key, issue_fingerprint)
  where user_id is not null
    and issue_fingerprint is not null
    and status not in ('fixed_verified','closed');

create index if not exists operations_cases_status_activity_idx
  on private.operations_cases (status, last_activity_at desc);

create index if not exists operations_cases_user_activity_idx
  on private.operations_cases (user_id, last_activity_at desc);

create table if not exists private.operations_case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references private.operations_cases(id) on delete cascade,
  event_type text not null
    check (event_type in (
      'case_created','investigation','user_message','email_sent',
      'action_taken','verification','status_changed','escalation','note'
    )),
  actor_type text not null
    check (actor_type in ('user','operations','system','owner')),
  summary text not null,
  gmail_message_id text,
  external_event_id text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint operations_case_events_summary_nonempty check (length(btrim(summary)) > 0)
);

comment on table private.operations_case_events is
  'Append-only operational history; store concise summaries and message IDs, not full private correspondence.';

create unique index if not exists operations_case_events_external_uidx
  on private.operations_case_events (external_event_id)
  where external_event_id is not null;

-- Gmail message IDs are independently unique so retries cannot duplicate a
-- user reply even when an upstream caller omits external_event_id.
create unique index if not exists operations_case_events_gmail_message_uidx
  on private.operations_case_events (gmail_message_id)
  where gmail_message_id is not null;

create index if not exists operations_case_events_case_time_idx
  on private.operations_case_events (case_id, occurred_at asc);

alter table private.operations_cases enable row level security;
alter table private.operations_case_events enable row level security;

revoke all on schema private from public, anon, authenticated;
revoke all on private.operations_cases from public, anon, authenticated;
revoke all on private.operations_case_events from public, anon, authenticated;

grant usage on schema private to service_role;
grant select, insert, update on private.operations_cases to service_role;
grant select, insert on private.operations_case_events to service_role;


-- Narrow server-side RPC surface for the trusted operations Edge Function.
-- These functions run as the caller (SECURITY INVOKER); only service_role
-- receives EXECUTE and private-schema table privileges.

create or replace function public.operations_case_create_or_get(
  p_user_id uuid,
  p_support_ticket_id uuid,
  p_feature_key text,
  p_issue_fingerprint text,
  p_summary text,
  p_source text,
  p_gmail_thread_id text
) returns uuid
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $$
declare
  v_case_id uuid;
begin
  if nullif(btrim(p_feature_key), '') is null
     or nullif(btrim(p_summary), '') is null then
    raise exception 'feature_key and summary are required' using errcode = '22023';
  end if;

  if p_gmail_thread_id is not null then
    select id into v_case_id
    from private.operations_cases
    where gmail_thread_id = p_gmail_thread_id;
    if v_case_id is not null then return v_case_id; end if;
  end if;

  if p_user_id is not null and p_issue_fingerprint is not null then
    select id into v_case_id
    from private.operations_cases
    where user_id = p_user_id
      and feature_key = p_feature_key
      and issue_fingerprint = p_issue_fingerprint
      and status not in ('fixed_verified','closed')
    order by last_activity_at desc
    limit 1;
    if v_case_id is not null then return v_case_id; end if;
  end if;

  insert into private.operations_cases
    (user_id, support_ticket_id, feature_key, issue_fingerprint, summary, source, gmail_thread_id)
  values
    (p_user_id, p_support_ticket_id, btrim(p_feature_key), p_issue_fingerprint,
     btrim(p_summary), coalesce(nullif(btrim(p_source), ''), 'platform_review'), p_gmail_thread_id)
  on conflict do nothing
  returning id into v_case_id;

  if v_case_id is null and p_gmail_thread_id is not null then
    select id into v_case_id from private.operations_cases where gmail_thread_id = p_gmail_thread_id;
  end if;
  if v_case_id is null and p_user_id is not null and p_issue_fingerprint is not null then
    select id into v_case_id from private.operations_cases
    where user_id = p_user_id and feature_key = p_feature_key
      and issue_fingerprint = p_issue_fingerprint
      and status not in ('fixed_verified','closed')
    order by last_activity_at desc limit 1;
  end if;
  if v_case_id is null then
    raise exception 'Could not create or locate operations case';
  end if;
  return v_case_id;
end;
$$;

create or replace function public.operations_case_append_event(
  p_case_id uuid,
  p_event_type text,
  p_actor_type text,
  p_summary text,
  p_gmail_message_id text default null,
  p_external_event_id text default null,
  p_metadata jsonb default '{}'::jsonb
) returns boolean
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $$
declare
  v_inserted integer;
begin
  insert into private.operations_case_events
    (case_id, event_type, actor_type, summary, gmail_message_id, external_event_id, metadata)
  values
    (p_case_id, p_event_type, p_actor_type, btrim(p_summary),
     p_gmail_message_id, p_external_event_id, coalesce(p_metadata, '{}'::jsonb))
  on conflict do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then return false; end if;

  update private.operations_cases
  set last_activity_at = now(),
      updated_at = now(),
      last_gmail_message_id = coalesce(p_gmail_message_id, last_gmail_message_id),
      status = case
        when p_event_type = 'user_message' and status in ('closed','fixed_verified','awaiting_user')
          then 'investigating'
        else status
      end,
      resolved_at = case
        when p_event_type = 'user_message' then null
        else resolved_at
      end
  where id = p_case_id;

  if not found then
    raise exception 'Operations case not found' using errcode = 'P0002';
  end if;
  return true;
end;
$$;

create or replace function public.operations_case_update_status(
  p_case_id uuid,
  p_status text,
  p_next_action text default null,
  p_next_action_at timestamptz default null
) returns boolean
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $ops$
declare
  v_previous_status text;
begin
  if p_status is null or p_status not in (
      'new','investigating','awaiting_user','in_progress',
      'fixed_pending_verification','fixed_verified','escalated_owner','closed'
  ) then
    raise exception 'Invalid operations case status' using errcode = '22023';
  end if;

  if p_status = 'fixed_verified' and not exists (
    select 1
    from private.operations_case_events
    where case_id = p_case_id
      and event_type = 'verification'
  ) then
    raise exception 'A verification event is required before marking a case fixed_verified'
      using errcode = '22023';
  end if;

  select status into v_previous_status
  from private.operations_cases
  where id = p_case_id
  for update;

  if not found then
    return false;
  end if;

  update private.operations_cases
  set status = p_status,
      next_action = p_next_action,
      next_action_at = p_next_action_at,
      resolved_at = case when p_status in ('fixed_verified','closed') then now() else null end,
      updated_at = now(),
      last_activity_at = now()
  where id = p_case_id;

  if v_previous_status is distinct from p_status then
    insert into private.operations_case_events
      (case_id, event_type, actor_type, summary, metadata)
    values (
      p_case_id,
      'status_changed',
      'operations',
      format('Case status changed from %s to %s', v_previous_status, p_status),
      jsonb_build_object('from', v_previous_status, 'to', p_status)
    );
  end if;

  return true;
end;
$ops$;

create or replace function public.operations_case_list_open(p_limit integer default 100)
returns setof private.operations_cases
language sql
stable
security invoker
set search_path = public, private, pg_temp
as $$
  select c.*
  from private.operations_cases c
  where c.status not in ('fixed_verified','closed')
  order by c.last_activity_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 250));
$$;

revoke all on function public.operations_case_create_or_get(uuid,uuid,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.operations_case_append_event(uuid,text,text,text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.operations_case_update_status(uuid,text,text,timestamptz) from public, anon, authenticated;
revoke all on function public.operations_case_list_open(integer) from public, anon, authenticated;

grant execute on function public.operations_case_create_or_get(uuid,uuid,text,text,text,text,text) to service_role;
grant execute on function public.operations_case_append_event(uuid,text,text,text,text,text,jsonb) to service_role;
grant execute on function public.operations_case_update_status(uuid,text,text,timestamptz) to service_role;
grant execute on function public.operations_case_list_open(integer) to service_role;


-- One case may span multiple Gmail conversations. Keep every thread mapping,
-- rather than losing correlation when a user starts a fresh email thread.
create table if not exists private.operations_case_threads (
  gmail_thread_id text primary key,
  case_id uuid not null references private.operations_cases(id) on delete cascade,
  last_gmail_message_id text,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint operations_case_threads_thread_nonempty check (length(btrim(gmail_thread_id)) > 0)
);

create index if not exists operations_case_threads_case_idx
  on private.operations_case_threads (case_id, last_activity_at desc);

alter table private.operations_case_threads enable row level security;
revoke all on private.operations_case_threads from public, anon, authenticated;
grant select, insert on private.operations_case_threads to service_role;

create or replace function public.operations_case_create_or_get(
  p_user_id uuid,
  p_support_ticket_id uuid,
  p_feature_key text,
  p_issue_fingerprint text,
  p_summary text,
  p_source text,
  p_gmail_thread_id text
) returns uuid
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $$
declare
  v_case_id uuid;
begin
  if nullif(btrim(p_feature_key), '') is null
     or nullif(btrim(p_summary), '') is null then
    raise exception 'feature_key and summary are required' using errcode = '22023';
  end if;

  if p_gmail_thread_id is not null then
    select case_id into v_case_id
    from private.operations_case_threads
    where gmail_thread_id = p_gmail_thread_id;
    if v_case_id is null then
      select id into v_case_id from private.operations_cases
      where gmail_thread_id = p_gmail_thread_id;
    end if;
    if v_case_id is not null then return v_case_id; end if;
  end if;

  if p_user_id is not null and p_issue_fingerprint is not null then
    select id into v_case_id
    from private.operations_cases
    where user_id = p_user_id
      and feature_key = p_feature_key
      and issue_fingerprint = p_issue_fingerprint
      and status not in ('fixed_verified','closed')
    order by last_activity_at desc
    limit 1;
  end if;

  if v_case_id is null then
    insert into private.operations_cases
      (user_id, support_ticket_id, feature_key, issue_fingerprint, summary, source, gmail_thread_id)
    values
      (p_user_id, p_support_ticket_id, btrim(p_feature_key), p_issue_fingerprint,
       btrim(p_summary), coalesce(nullif(btrim(p_source), ''), 'platform_review'), p_gmail_thread_id)
    on conflict do nothing
    returning id into v_case_id;

    if v_case_id is null and p_gmail_thread_id is not null then
      select case_id into v_case_id from private.operations_case_threads
      where gmail_thread_id = p_gmail_thread_id;
      if v_case_id is null then
        select id into v_case_id from private.operations_cases where gmail_thread_id = p_gmail_thread_id;
      end if;
    end if;
    if v_case_id is null and p_user_id is not null and p_issue_fingerprint is not null then
      select id into v_case_id from private.operations_cases
      where user_id = p_user_id and feature_key = p_feature_key
        and issue_fingerprint = p_issue_fingerprint
        and status not in ('fixed_verified','closed')
      order by last_activity_at desc limit 1;
    end if;
  end if;

  if v_case_id is null then
    raise exception 'Could not create or locate operations case';
  end if;

  if p_gmail_thread_id is not null then
    insert into private.operations_case_threads (gmail_thread_id, case_id)
    values (p_gmail_thread_id, v_case_id)
    on conflict (gmail_thread_id) do nothing;
  end if;

  return v_case_id;
end;
$$;

drop function public.operations_case_list_open(integer);

create function public.operations_case_list_open(p_limit integer default 100)
returns setof jsonb
language sql
stable
security invoker
set search_path = public, private, pg_temp
as $$
  select to_jsonb(c)
  from private.operations_cases c
  where c.status not in ('fixed_verified','closed')
  order by c.last_activity_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 250));
$$;

revoke all on function public.operations_case_list_open(integer) from public, anon, authenticated;
grant execute on function public.operations_case_list_open(integer) to service_role;
