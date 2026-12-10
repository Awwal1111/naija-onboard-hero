-- MFA recovery codes: one-time, hashed, service-role-only storage.
create table if not exists public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  unique (user_id, code_hash)
);

create table if not exists public.mfa_recovery_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);

alter table public.mfa_recovery_codes enable row level security;
alter table public.mfa_recovery_attempts enable row level security;
revoke all on public.mfa_recovery_codes from anon, authenticated;
revoke all on public.mfa_recovery_attempts from anon, authenticated;
grant all on public.mfa_recovery_codes to service_role;
grant all on public.mfa_recovery_attempts to service_role;

create or replace function public.replace_mfa_recovery_codes(p_code_hashes text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'Verify your authenticator before generating recovery codes';
  end if;
  if coalesce(cardinality(p_code_hashes), 0) <> 10
     or exists (select 1 from unnest(p_code_hashes) h where h !~ '^[a-f0-9]{64}$')
     or (select count(distinct h) from unnest(p_code_hashes) h) <> 10 then
    raise exception 'Exactly ten unique valid recovery codes are required';
  end if;
  delete from public.mfa_recovery_codes where user_id = v_user_id;
  insert into public.mfa_recovery_codes(user_id, code_hash)
  select v_user_id, h from unnest(p_code_hashes) h;
  get diagnostics v_count = row_count;
  delete from public.mfa_recovery_attempts where user_id = v_user_id;
  return v_count;
end;
$$;

revoke all on function public.replace_mfa_recovery_codes(text[]) from public, anon;
grant execute on function public.replace_mfa_recovery_codes(text[]) to authenticated;

create or replace function public.consume_mfa_recovery_code(p_user_id uuid, p_code_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
  v_window timestamptz;
  v_deleted integer;
begin
  if p_user_id is null or p_code_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  insert into public.mfa_recovery_attempts(user_id, window_started_at, attempts)
  values (p_user_id, now(), 0)
  on conflict (user_id) do nothing;

  select attempts, window_started_at into v_attempts, v_window
  from public.mfa_recovery_attempts where user_id = p_user_id for update;

  if v_window < now() - interval '15 minutes' then
    update public.mfa_recovery_attempts
      set attempts = 0, window_started_at = now()
      where user_id = p_user_id;
    v_attempts := 0;
  end if;
  if v_attempts >= 5 then return false; end if;

  update public.mfa_recovery_attempts set attempts = attempts + 1 where user_id = p_user_id;
  delete from public.mfa_recovery_codes
    where user_id = p_user_id and code_hash = p_code_hash;
  get diagnostics v_deleted = row_count;
  if v_deleted = 1 then
    delete from public.mfa_recovery_attempts where user_id = p_user_id;
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.consume_mfa_recovery_code(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_mfa_recovery_code(uuid, text) to service_role;

-- Restore the just-consumed code if Auth factor removal fails partway through.
-- This is callable only by the trusted recovery Edge Function.
create or replace function public.restore_mfa_recovery_code(p_user_id uuid, p_code_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_code_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid recovery restoration request';
  end if;
  insert into public.mfa_recovery_codes(user_id, code_hash)
  values (p_user_id, p_code_hash)
  on conflict (user_id, code_hash) do nothing;
  delete from public.mfa_recovery_attempts where user_id = p_user_id;
end;
$$;

revoke all on function public.restore_mfa_recovery_code(uuid, text) from public, anon, authenticated;
grant execute on function public.restore_mfa_recovery_code(uuid, text) to service_role;


-- Clear unused codes only after the Authenticator factors have been removed.
-- Keeping them until then allows the recovery function to restore the consumed
-- code if Supabase Auth cannot remove a factor.
create or replace function public.clear_mfa_recovery_codes(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null then raise exception 'User is required'; end if;
  delete from public.mfa_recovery_codes where user_id = p_user_id;
  delete from public.mfa_recovery_attempts where user_id = p_user_id;
end;
$$;

revoke all on function public.clear_mfa_recovery_codes(uuid) from public, anon, authenticated;
grant execute on function public.clear_mfa_recovery_codes(uuid) to service_role;
