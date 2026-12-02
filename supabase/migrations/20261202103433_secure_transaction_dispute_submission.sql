create or replace function public.submit_transaction_dispute(
  p_transaction_id uuid,
  p_reason text,
  p_details text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_counterparty_id uuid := null;
  v_dispute_id uuid;
  v_metadata jsonb;
  v_kind text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_transaction_id is null
     or p_reason is null
     or length(btrim(p_reason)) < 3
     or length(p_reason) > 100
     or length(coalesce(p_details, '')) > 4000 then
    raise exception 'Please provide a valid reason and details';
  end if;

  select wt.metadata, wt.kind
    into v_metadata, v_kind
  from public.wallet_transactions wt
  where wt.id = p_transaction_id
    and wt.user_id = v_user_id;

  if not found then
    if not exists (
      select 1 from public.crypto_transactions ct
      where ct.id = p_transaction_id and ct.user_id = v_user_id
    ) then
      raise exception 'Transaction not found for your account';
    end if;
  else
    if v_kind = 'transfer_out'
       and coalesce(v_metadata->>'recipient_user_id', '') ~* '^[0-9a-f-]{36}$' then
      v_counterparty_id := (v_metadata->>'recipient_user_id')::uuid;
    elsif v_kind = 'transfer_in'
       and coalesce(v_metadata->>'sender_user_id', '') ~* '^[0-9a-f-]{36}$' then
      v_counterparty_id := (v_metadata->>'sender_user_id')::uuid;
    end if;
  end if;

  if exists (
    select 1 from public.transaction_disputes td
    where td.user_id = v_user_id
      and td.transaction_id = p_transaction_id
      and td.status in ('pending', 'investigating')
  ) then
    raise exception 'You already have an active report for this transaction';
  end if;

  insert into public.transaction_disputes (
    user_id, transaction_id, dispute_reason, dispute_details,
    dispute_type, counterparty_id, status
  )
  values (
    v_user_id, p_transaction_id, btrim(p_reason), nullif(btrim(coalesce(p_details, '')), ''),
    'generic', v_counterparty_id, 'pending'
  )
  returning id into v_dispute_id;

  return v_dispute_id;
end;
$$;

revoke all on function public.submit_transaction_dispute(uuid, text, text) from public, anon;
grant execute on function public.submit_transaction_dispute(uuid, text, text) to authenticated;

drop policy if exists "Users can create their own disputes" on public.transaction_disputes;
