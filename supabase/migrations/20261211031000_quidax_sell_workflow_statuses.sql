-- Add the intermediate states required by the safe Quidax cash-out lifecycle.
alter table public.quidax_transactions
  drop constraint if exists quidax_transactions_status_check;
alter table public.quidax_transactions
  add constraint quidax_transactions_status_check
  check (status = any (array[
    'pending'::text, 'preparing'::text, 'awaiting_confirmation'::text,
    'processing'::text, 'needs_attention'::text, 'expired'::text,
    'completed'::text, 'success'::text, 'failed'::text, 'cancelled'::text
  ]));

alter table public.wallet_transactions
  drop constraint if exists wallet_transactions_status_check;
alter table public.wallet_transactions
  add constraint wallet_transactions_status_check
  check (status = any (array[
    'pending'::text, 'processing'::text, 'needs_attention'::text,
    'completed'::text, 'failed'::text
  ]));
