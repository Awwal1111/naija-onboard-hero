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

create index if not exists operations_case_events_case_time_idx
  on private.operations_case_events (case_id, occurred_at asc);

alter table private.operations_cases enable row level security;
alter table private.operations_case_events enable row level security;

revoke all on schema private from public, anon, authenticated;
revoke all on private.operations_cases from public, anon, authenticated;
revoke all on private.operations_case_events from public, anon, authenticated;

grant usage on schema private to service_role;
grant select, insert, update, delete on private.operations_cases to service_role;
grant select, insert, update, delete on private.operations_case_events to service_role;
