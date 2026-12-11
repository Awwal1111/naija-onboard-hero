-- Prevent duplicate NC ledger rows for the same user's Quidax cash-out.
-- Existing rows were checked for duplicates before applying this index.
create unique index if not exists wallet_transactions_quidax_sell_reference_uidx
  on public.wallet_transactions (user_id, reference)
  where kind = 'quidax_sell_pending' and reference is not null;

comment on index public.wallet_transactions_quidax_sell_reference_uidx
  is 'Idempotency guard for Quidax cash-out ledger entries; one row per user and merchant reference.';
