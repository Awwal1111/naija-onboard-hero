-- Unfinished Quidax naira deposits (user opened the checkout but never paid) stay
-- "pending" forever and clutter the admin problem list. Mark them cancelled after 6 hours.
-- Safe: NC is credited by celo-deposit-webhook when USDT actually arrives, not by this status.
create or replace function public.expire_stale_quidax_onramps()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  update quidax_transactions
  set status = 'cancelled',
      quidax_data = coalesce(quidax_data, '{}'::jsonb) || jsonb_build_object('auto_expired', true, 'reason', 'No payment confirmed within 6 hours'),
      updated_at = now()
  where transaction_type = 'on_ramp'
    and status = 'pending'
    and created_at < now() - interval '6 hours';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.expire_stale_quidax_onramps() from public, anon, authenticated;

select cron.schedule('expire-stale-quidax-onramps', '*/30 * * * *', 'select public.expire_stale_quidax_onramps()');
