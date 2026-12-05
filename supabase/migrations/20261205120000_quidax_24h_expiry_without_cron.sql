-- Replace cron-driven Quidax cancellation with a read-time 24-hour expiry label.
-- The underlying provider transaction stays pending so a late, genuine payment can
-- still be reconciled by Quidax/Celo webhooks and the existing wallet-credit flow.
do $$
declare
  v_job record;
begin
  for v_job in
    select jobid from cron.job
    where jobname = 'expire-stale-quidax-onramps'
       or command ilike '%expire_stale_quidax_onramps%'
  loop
    perform cron.unschedule(v_job.jobid);
  end loop;
end $$;

drop function if exists public.expire_stale_quidax_onramps();

create or replace function public.admin_list_problem_transactions(
  p_days int default 90,
  p_limit int default 500
) returns table (
  id text, source text, category text, problem text, status text,
  user_id uuid, user_name text, amount numeric, currency text,
  reference text, reason text, created_at timestamptz, details jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin_user() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  return query
  with u as (
    select * from (
      select w.id::text, 'wallet'::text src,
        case
          when w.kind ilike '%withdraw%' then 'withdrawal'
          when w.kind ilike '%deposit%' then 'deposit'
          when w.kind ilike '%transfer%' or w.kind ilike '%send%' then 'transfer'
          when w.kind ilike '%airtime%' or w.kind ilike '%data%' or w.kind ilike '%bill%' then 'purchase'
          when w.kind ilike '%swap%' or w.kind ilike '%sell%' or w.kind ilike '%buy%' then 'swap'
          else 'other' end cat,
        case when w.status = 'failed' or w.kind ilike '%\_failed' then 'failed' else 'stuck' end prob,
        w.status st, w.user_id uid, w.amount amt, w.currency cur, w.reference ref,
        coalesce(w.metadata->>'error', w.metadata->>'reason', w.metadata->'vtu_response'->>'message', w.kind) why,
        w.created_at ts, jsonb_build_object('kind', w.kind, 'provider', w.metadata->>'provider') det
      from wallet_transactions w
      where w.created_at > now() - make_interval(days => p_days)
        and (w.status = 'failed' or w.kind ilike '%\_failed'
             or (w.status = 'pending' and w.created_at < now() - interval '30 minutes' and w.kind <> 'test'))

      union all
      select c.id::text, 'crypto', 'swap', 'failed', c.status, c.user_id,
        c.naira_amount, 'NGN', c.tx_hash, c.error_message, c.created_at,
        jsonb_build_object('type', c.transaction_type, 'crypto_amount', c.crypto_amount, 'crypto', c.crypto_currency)
      from crypto_transactions c
      where c.status = 'failed' and c.created_at > now() - make_interval(days => p_days)

      union all
      select q.id::text, 'quidax',
        case when q.transaction_type ilike '%withdraw%' then 'withdrawal'
             when q.transaction_type ilike '%deposit%' or q.transaction_type = 'on_ramp' then 'deposit'
             else 'swap' end,
        case when q.status = 'failed' then 'failed'
             when q.status = 'pending' and q.transaction_type = 'on_ramp'
               and q.created_at < now() - interval '24 hours' then 'expired'
             else 'stuck' end,
        case when q.status = 'pending' and q.transaction_type = 'on_ramp'
               and q.created_at < now() - interval '24 hours' then 'expired'
             else q.status end,
        q.user_id, q.fiat_amount, q.fiat_currency, q.reference,
        coalesce(q.quidax_data->>'message', q.quidax_data->>'error', q.transaction_type), q.created_at,
        jsonb_build_object('type', q.transaction_type, 'token', q.token, 'token_amount', q.token_amount,
                           'provider_status_unchanged', true)
      from quidax_transactions q
      where q.created_at > now() - make_interval(days => p_days)
        and (q.status = 'failed'
             or (q.status = 'pending' and q.transaction_type = 'on_ramp'
                 and q.created_at < now() - interval '24 hours')
             or (q.status = 'pending' and q.transaction_type <> 'on_ramp'
                 and q.created_at < now() - interval '1 hour'))

      union all
      select p.id::text, 'pretium',
        case when p.type ilike '%withdraw%' or p.type ilike '%off%' then 'withdrawal'
             when p.type ilike '%deposit%' or p.type ilike '%on%' then 'deposit' else 'other' end,
        'failed', p.status, p.user_id, p.fiat_amount, p.currency, p.reference,
        coalesce(p.metadata->>'error', p.metadata->>'message', 'Provider reported failure'), p.created_at,
        jsonb_build_object('type', p.type, 'bank_code', p.bank_code)
      from pretium_transactions p
      where p.status = 'failed' and p.created_at > now() - make_interval(days => p_days)

      union all
      select r.id::text, 'reloadly', 'purchase',
        case when r.status = 'refunded' then 'refunded' when r.status = 'failed' then 'failed' else 'stuck' end,
        r.status, r.user_id, r.nc_amount, 'NC', r.reloadly_transaction_id, r.failure_reason, r.created_at,
        jsonb_build_object('product', r.product_type, 'recipient', r.recipient)
      from reloadly_transactions r
      where r.created_at > now() - make_interval(days => p_days)
        and (r.status in ('failed','refunded') or (r.status = 'pending' and r.created_at < now() - interval '1 hour'))

      union all
      select y.id::text, 'payout', 'withdrawal',
        case when y.status = 'rejected' then 'rejected' else 'stuck' end,
        y.status, y.user_id, y.amount, 'NGN', y.provider_reference, y.admin_notes, y.created_at,
        jsonb_build_object('method', y.method)
      from payouts y
      where y.created_at > now() - make_interval(days => p_days)
        and (y.status = 'rejected' or (y.status = 'pending' and y.created_at < now() - interval '24 hours'))

      union all
      select m.id::text, 'manual_deposit', 'deposit',
        case when m.status = 'rejected' then 'rejected' else 'stuck' end,
        m.status, m.user_id, m.amount_claimed, 'NGN', m.transaction_reference, m.admin_notes, m.created_at,
        '{}'::jsonb
      from manual_deposits m
      where m.created_at > now() - make_interval(days => p_days)
        and (m.status = 'rejected' or (m.status = 'pending' and m.created_at < now() - interval '24 hours'))
    ) x(id, src, cat, prob, st, uid, amt, cur, ref, why, ts, det)
  )
  select u.id, u.src, u.cat, u.prob, u.st, u.uid,
         coalesce(pr.full_name, pr.username), u.amt, u.cur, u.ref, u.why, u.ts, u.det
  from u
  left join profiles pr on pr.user_id = u.uid
  order by u.ts desc
  limit least(greatest(p_limit, 1), 2000);
end;
$$;

revoke all on function public.admin_list_problem_transactions(int, int) from public, anon;
grant execute on function public.admin_list_problem_transactions(int, int) to authenticated;
