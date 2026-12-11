-- Accept all documented Quidax lifecycle statuses used by the verified webhook.
alter table public.quidax_transactions
  drop constraint if exists quidax_transactions_status_check;
alter table public.quidax_transactions
  add constraint quidax_transactions_status_check
  check (status = any (array[
    'pending'::text, 'preparing'::text, 'awaiting_confirmation'::text,
    'processing'::text, 'crypto_received'::text, 'on_hold'::text,
    'needs_attention'::text, 'expired'::text, 'completed'::text,
    'success'::text, 'failed'::text, 'cancelled'::text,
    'rejected'::text, 'deposit_failed_aml'::text
  ]));
