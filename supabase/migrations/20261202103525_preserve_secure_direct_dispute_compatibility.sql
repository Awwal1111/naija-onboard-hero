create policy "Users can report only their own transactions"
on public.transaction_disputes
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and counterparty_id is null
  and (
    exists (
      select 1 from public.wallet_transactions wt
      where wt.id = transaction_id and wt.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.crypto_transactions ct
      where ct.id = transaction_id and ct.user_id = (select auth.uid())
    )
  )
);
