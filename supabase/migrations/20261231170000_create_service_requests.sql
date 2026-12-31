-- Dedicated project/service requests, separate from ordinary support tickets.
create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  requester_name text not null,
  requester_email text not null,
  requester_phone text,
  category text not null,
  subject text not null,
  description text not null,
  budget text,
  timeline text,
  status text not null default 'submitted'
    check (status in ('submitted','under_review','needs_information','proposal_preparation','proposal_sent','accepted','in_progress','delivered','completed','declined')),
  quoted_amount numeric(14,2),
  quote_currency text not null default 'NGN',
  quote_details text,
  admin_notes text,
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists service_requests_user_created_idx
  on public.service_requests(user_id, created_at desc);
create index if not exists service_requests_status_created_idx
  on public.service_requests(status, created_at desc);

alter table public.service_requests enable row level security;

drop policy if exists "Customers view own service requests" on public.service_requests;
create policy "Customers view own service requests"
  on public.service_requests for select to authenticated
  using (auth.uid() = user_id);

-- Customers use narrowly scoped tracking RPCs; direct table reads would expose internal admin_notes.
drop policy if exists "Customers view own service requests" on public.service_requests;

drop policy if exists "Admins manage service requests" on public.service_requests;
create policy "Admins manage service requests"
  on public.service_requests for all to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());

revoke all on public.service_requests from anon, authenticated;
grant select on public.service_requests to authenticated;
grant update on public.service_requests to authenticated;

-- Public submission is mediated by this validating function; direct table inserts are denied.
create or replace function public.submit_service_request(
  p_name text,
  p_email text,
  p_phone text,
  p_category text,
  p_subject text,
  p_description text,
  p_budget text default null,
  p_timeline text default null
) returns table(reference_code text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_reference text;
  v_user_id uuid := auth.uid();
begin
  if length(trim(coalesce(p_name, ''))) < 2 or length(trim(coalesce(p_name, ''))) > 120 then
    raise exception 'Please enter your name.';
  end if;
  if length(trim(coalesce(p_email, ''))) > 254
     or trim(coalesce(p_email, '')) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Please enter a valid email address.';
  end if;
  if length(trim(coalesce(p_category, ''))) < 2 or length(trim(coalesce(p_category, ''))) > 100 then
    raise exception 'Please select a service category.';
  end if;
  if length(trim(coalesce(p_subject, ''))) < 3 or length(trim(coalesce(p_subject, ''))) > 160 then
    raise exception 'Please provide a short project title.';
  end if;
  if length(trim(coalesce(p_description, ''))) < 20 or length(trim(coalesce(p_description, ''))) > 8000 then
    raise exception 'Please describe your request in at least 20 characters.';
  end if;

  -- Avoid attaching a signed-in request to an unrelated email address.
  if v_user_id is not null and lower(trim(p_email)) <> lower(coalesce(auth.jwt()->>'email','')) then
    raise exception 'Use the email address connected to your NaijaLancers account.';
  end if;

  v_reference := 'NL-' || upper(encode(gen_random_bytes(32), 'hex'));
  insert into public.service_requests (
    reference_code, user_id, requester_name, requester_email, requester_phone,
    category, subject, description, budget, timeline
  ) values (
    v_reference, v_user_id, trim(p_name), lower(trim(p_email)), nullif(trim(coalesce(p_phone,'')), ''),
    trim(p_category), trim(p_subject), trim(p_description),
    nullif(trim(coalesce(p_budget,'')), ''), nullif(trim(coalesce(p_timeline,'')), '')
  );
  return query select v_reference;
end;
$$;

revoke all on function public.submit_service_request(text,text,text,text,text,text,text,text) from public;
grant execute on function public.submit_service_request(text,text,text,text,text,text,text,text) to anon, authenticated;

-- Guest tracking uses a 256-bit random bearer reference plus the submitted email as a second matching value.
-- The reference is the guest's secret credential; never expose it in admin notifications or public URLs.
create or replace function public.track_guest_service_request(p_email text, p_reference_code text)
returns table(reference_code text, subject text, category text, status text, created_at timestamptz, quote_amount numeric, quote_currency text, quote_details text)
language sql
security definer
set search_path = public
as $$
  select sr.reference_code, sr.subject, sr.category, sr.status, sr.created_at,
         sr.quoted_amount, sr.quote_currency, sr.quote_details
  from public.service_requests sr
  where sr.user_id is null
    and lower(sr.requester_email) = lower(trim(p_email))
    and upper(sr.reference_code) = upper(trim(p_reference_code))
  limit 1;
$$;

revoke all on function public.track_guest_service_request(text,text) from public;
grant execute on function public.track_guest_service_request(text,text) to anon, authenticated;

-- Let a guest claim their request after creating an account with the same email.
create or replace function public.claim_guest_service_request(p_reference_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt()->>'email',''));
  v_updated integer;
begin
  if auth.uid() is null or v_email = '' then
    raise exception 'Sign in before claiming a request.';
  end if;
  update public.service_requests
     set user_id = auth.uid(), updated_at = now()
   where user_id is null
     and lower(requester_email) = v_email
     and upper(reference_code) = upper(trim(p_reference_code));
  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.claim_guest_service_request(text) from public, anon;
grant execute on function public.claim_guest_service_request(text) to authenticated;

create or replace function public.set_service_requests_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists service_requests_updated_at on public.service_requests;
create trigger service_requests_updated_at
before update on public.service_requests
for each row execute function public.set_service_requests_updated_at();


-- Signed-in customers can track requests attached to their account.
create or replace function public.track_my_service_request(p_reference_code text)
returns table(reference_code text, subject text, category text, status text, created_at timestamptz, quote_amount numeric, quote_currency text, quote_details text)
language sql
security definer
set search_path = public
as $$
  select sr.reference_code, sr.subject, sr.category, sr.status, sr.created_at,
         sr.quoted_amount, sr.quote_currency, sr.quote_details
  from public.service_requests sr
  where auth.uid() is not null
    and sr.user_id = auth.uid()
    and upper(sr.reference_code) = upper(trim(p_reference_code))
  limit 1;
$$;
revoke all on function public.track_my_service_request(text) from public, anon;
grant execute on function public.track_my_service_request(text) to authenticated;

-- Customer acceptance is explicit; it never charges a wallet or initiates payment.
create or replace function public.accept_service_request_proposal(p_reference_code text, p_email text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  update public.service_requests
     set status = 'accepted', updated_at = now()
   where upper(reference_code) = upper(trim(p_reference_code))
     and status = 'proposal_sent'
     and (
       (auth.uid() is not null and user_id = auth.uid())
       or (user_id is null and lower(requester_email) = lower(trim(coalesce(p_email,''))))
     );
  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;
revoke all on function public.accept_service_request_proposal(text,text) from public;
grant execute on function public.accept_service_request_proposal(text,text) to anon, authenticated;


-- Notify only Admin/Super Admin accounts when a request arrives.
-- Candidate experts are not recipients and are never contacted by this workflow.
create or replace function public.notify_service_request_parties()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status_label text;
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, type, title, message, metadata)
    select distinct ur.user_id,
      'service_request_admin',
      'New service request received',
      'A new service request needs review: ' || new.subject || ' (' || new.reference_code || ').',
      jsonb_build_object('request_id', new.id, 'reference_code', new.reference_code, 'actionUrl', '/admin')
    from public.user_roles ur
    where ur.role in ('admin', 'super_admin');

    return new;
  end if;

  if tg_op = 'UPDATE'
     and (old.status is distinct from new.status
       or old.quoted_amount is distinct from new.quoted_amount
       or old.quote_details is distinct from new.quote_details) then
    v_status_label := replace(initcap(replace(new.status, '_', ' ')), ' ', ' ');
    if new.user_id is not null then
      insert into public.notifications (user_id, type, title, message, metadata)
      values (
        new.user_id,
        'service_request_update',
        'Your service request has been updated',
        'The status of "' || new.subject || '" is now ' || v_status_label || '. Check your request for the latest details.',
        jsonb_build_object('request_id', new.id, 'reference_code', new.reference_code, 'actionUrl', '/request-a-service')
      );
    end if;
    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_service_request_parties() from public, anon, authenticated;

drop trigger if exists service_request_admin_notification on public.service_requests;
create trigger service_request_admin_notification
after insert on public.service_requests
for each row execute function public.notify_service_request_parties();

drop trigger if exists service_request_customer_update_notification on public.service_requests;
create trigger service_request_customer_update_notification
after update of status, quoted_amount, quote_details on public.service_requests
for each row execute function public.notify_service_request_parties();
