-- Widget cash-out uses three more workflow statuses: awaiting_wallet (NC reserved, waiting for the
-- widget's wallet details), verifying (checking them with Quidax) and releasing (restoring the NC
-- when nothing was sent). All existing statuses stay valid.
alter table public.quidax_transactions drop constraint if exists quidax_transactions_status_check;
alter table public.quidax_transactions add constraint quidax_transactions_status_check
  check (status = any (array[
    'pending','preparing','awaiting_confirmation','processing','crypto_received','on_hold',
    'needs_attention','expired','completed','success','failed','cancelled','rejected',
    'deposit_failed_aml','awaiting_wallet','verifying','releasing'
  ]::text[]));
