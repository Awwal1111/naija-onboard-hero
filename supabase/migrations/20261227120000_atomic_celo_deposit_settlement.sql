-- Atomic, idempotent settlement for verified Celo deposits.
-- This migration is intentionally review-only until the Edge Function integration
-- and provider/on-chain verification tests are approved.

-- The Alchemy webhook records one row per real transaction hash. Historical
-- duplicate checks found no duplicate 0x transaction hashes in the active DB.
create unique index if not exists crypto_transactions_chain_tx_hash_uidx
  on public.crypto_transactions (lower(tx_hash))
  where tx_hash ~* '^0x[0-9a-f]{64}$';

-- A chain deposit ledger reference is deterministic and unique. This protects
-- the wallet ledger even if a caller retries settlement after a timeout.
create unique index if not exists wallet_transactions_celo_chain_reference_uidx
  on public.wallet_transactions (reference)
  where reference is not null and metadata->>'provider' = 'celo_chain';

create or replace function public.settle_verified_celo_deposit(
  p_crypto_transaction_id uuid,
  p_naira_amount numeric,
  p_exchange_rate numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_tx public.crypto_transactions%rowtype;
  v_profile public.profiles%rowtype;
  v_nc_amount numeric(20,2);
  v_reference text;
  v_ledger_id uuid;
begin
  if p_crypto_transaction_id is null
     or p_naira_amount is null or p_naira_amount <= 0
     or p_exchange_rate is null or p_exchange_rate <= 0
     or p_naira_amount::text in ('NaN', 'Infinity', '-Infinity')
     or p_exchange_rate::text in ('NaN', 'Infinity', '-Infinity') then
    raise exception 'Invalid Celo deposit settlement parameters'
      using errcode = '22023';
  end if;

  select * into v_tx
  from public.crypto_transactions
  where id = p_crypto_transaction_id
    and transaction_type = 'deposit'
  for update;

  if not found then
    raise exception 'Celo deposit transaction not found' using errcode = 'P0002';
  end if;

  if v_tx.status = 'completed' then
    return jsonb_build_object('credited', false, 'reason', 'already_completed',
                              'crypto_transaction_id', v_tx.id);
  end if;

  if v_tx.status not in ('detected', 'pending_credit')
     or v_tx.tx_hash is null
     or v_tx.tx_hash !~* '^0x[0-9a-f]{64}$'
     or v_tx.user_id = '00000000-0000-0000-0000-000000000000'::uuid
     or v_tx.crypto_amount <= 0
     or v_tx.crypto_currency not in ('USDT', 'cUSD', 'CELO') then
    raise exception 'Celo deposit is not eligible for settlement'
      using errcode = '22023';
  end if;

  select * into v_profile
  from public.profiles
  where user_id = v_tx.user_id
  for update;

  if not found or v_profile.celo_wallet_address is null
     or lower(v_profile.celo_wallet_address) <> lower(v_tx.wallet_address) then
    raise exception 'Celo deposit wallet does not match the user profile'
      using errcode = '23514';
  end if;

  v_nc_amount := round(p_naira_amount, 2);
  v_reference := 'CELO:' || lower(v_tx.tx_hash);

  insert into public.wallet_transactions
    (user_id, amount, currency, kind, status, reference, metadata)
  values
    (v_tx.user_id, v_nc_amount, 'NC', 'deposit', 'completed', v_reference,
     jsonb_build_object(
       'provider', 'celo_chain',
       'crypto_transaction_id', v_tx.id,
       'tx_hash', lower(v_tx.tx_hash),
       'crypto_amount', v_tx.crypto_amount,
       'crypto_currency', v_tx.crypto_currency,
       'naira_amount', p_naira_amount,
       'exchange_rate', p_exchange_rate,
       'settled_at', now()
     ))
  on conflict (reference)
    where reference is not null and metadata->>'provider' = 'celo_chain'
  do nothing
  returning id into v_ledger_id;

  if v_ledger_id is null then
    return jsonb_build_object('credited', false, 'reason', 'ledger_reference_exists',
                              'crypto_transaction_id', v_tx.id);
  end if;

  update public.profiles
  set wallet_balance = coalesce(wallet_balance, 0) + v_nc_amount,
      balance_withdrawable = coalesce(balance_withdrawable, 0) + v_nc_amount,
      updated_at = now()
  where user_id = v_tx.user_id;

  if not found then
    raise exception 'User profile disappeared during Celo deposit settlement';
  end if;

  update public.crypto_transactions
  set naira_amount = p_naira_amount,
      nc_amount = v_nc_amount,
      exchange_rate = p_exchange_rate,
      status = 'completed',
      completed_at = now(),
      error_message = null
  where id = v_tx.id;

  return jsonb_build_object('credited', true, 'nc_amount', v_nc_amount,
                            'crypto_transaction_id', v_tx.id,
                            'ledger_transaction_id', v_ledger_id,
                            'reference', v_reference);
end;
$function$;

revoke all on function public.settle_verified_celo_deposit(uuid, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.settle_verified_celo_deposit(uuid, numeric, numeric)
  to service_role;
