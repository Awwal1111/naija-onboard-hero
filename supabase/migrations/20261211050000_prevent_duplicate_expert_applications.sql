-- A member cannot submit a new expert application while one is under review or already approved.
-- Applies to new rows only; existing rows (including one member with two approved applications) are untouched.
create or replace function public.prevent_duplicate_expert_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.expert_applications a
    where a.user_id = new.user_id
      and a.status in ('pending', 'approved')
  ) then
    raise exception 'You already have an expert application that is under review or approved.'
      using errcode = '23505';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_duplicate_expert_application() from public, anon, authenticated;

drop trigger if exists prevent_duplicate_expert_application_trigger on public.expert_applications;
create trigger prevent_duplicate_expert_application_trigger
  before insert on public.expert_applications
  for each row execute function public.prevent_duplicate_expert_application();

-- Backstop for two submissions at the same instant (a double tap or two tabs):
-- at most one pending application per member.
create unique index if not exists expert_applications_one_pending_per_user
  on public.expert_applications (user_id)
  where status = 'pending';
