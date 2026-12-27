# Atomic Celo deposit settlement — review notes

## Scope

This change adds a database settlement primitive for a Celo deposit that has already been independently verified against Celo mainnet. It is not a complete production repair by itself.

The function `public.settle_verified_celo_deposit`:

- Locks the exact `crypto_transactions` row.
- Accepts only a real 32-byte EVM transaction hash and a row in `detected` or `pending_credit`.
- Checks that the transaction wallet matches the user's current profile wallet.
- Writes the NC ledger entry, updates both profile balances, and marks the crypto transaction completed in one database transaction.
- Uses a deterministic chain-hash reference and a unique partial index to make retries idempotent.
- Is executable only by `service_role`; clients cannot call it directly.

## Important: do not deploy this migration alone

The current `check-celo-deposits` Edge Function still contains the legacy balance-difference credit path. It must be replaced or safely disabled and the trusted webhook/settlement flow must be integrated before this migration is applied to production. Otherwise the old path remains capable of crediting without an exact transaction hash.

This PR deliberately does not change balances, historical transactions, pending Quidax records, Pretium, SafePay, or production configuration.

## Required follow-up before production

1. Update the Celo deposit flow so only the authenticated Alchemy webhook's exact, on-chain-verified transaction row can be settled.
2. Remove balance-difference-based crediting and the five-minute "any recent deposit" duplicate heuristic from `check-celo-deposits`.
3. Ensure the webhook inserts are idempotent under concurrent delivery; the new unique hash index provides the database backstop.
4. Move exchange-rate calculation to the trusted server path and call this RPC only after on-chain verification.
5. Preserve existing sweep and notification behavior only after verifying that it cannot create a second wallet credit or sweep unrelated funds.
6. Test in a non-production Supabase project before applying to the active project.

## Acceptance tests

- Same verified transaction submitted twice: one ledger row and one balance credit.
- Two concurrent settlement calls for the same transaction: one ledger row and one balance credit.
- Different transaction hashes for the same amount/user: both may settle; amount/time similarity must not suppress a legitimate deposit.
- Synthetic `DEP-...` references: rejected.
- Wrong user wallet, unsupported asset, failed/unverified receipt, zero/negative amount: rejected before settlement.
- Missing profile or ledger insert failure: the entire database transaction rolls back.
- Authenticated/anonymous users cannot execute the settlement RPC.
- Existing historical transactions and pending Quidax records remain unchanged.

## Reconciliation remains separate

The pending Quidax on-ramp/off-ramp records must not be auto-completed, refunded, or deleted. Compare them with Quidax's provider export when received. The known December security-reversal records must remain intact as incident evidence.


## Follow-up code inspection (2026-12-27)

The current branch's Edge Function source was inspected directly:

- `check-celo-deposits` still reads current wallet token/native balances, compares them with `profiles.last_*_balance`, creates synthetic `DEP-...` references, and directly updates `profiles.wallet_balance` and `balance_withdrawable`. It also writes a separate ledger row and can mark the latest pending Quidax row completed without matching a provider reference. This entire credit path must be removed before the checker can be considered safe.
- Its per-user lock is implemented as a read-then-upsert in `system_settings`, not an atomic lock. The five-minute check for any completed transaction of the same asset can suppress a distinct valid deposit.
- `celo-deposit-webhook` verifies the Alchemy HMAC and fetches the Celo receipt/transaction, then writes the transaction as `detected`; it explicitly does not credit. It currently ignores insert errors and uses a read-before-insert duplicate check. The unique transaction-hash index is the database-level backstop, but the handler must handle a unique conflict as an idempotent retry rather than treating an unprocessed event as settled.
- The webhook's current Quidax update is based on wallet address and status, not a provider transaction/reference match. It must not be used as evidence that a Quidax on-ramp is complete.

The active project's live schema was checked read-only. It confirms the fields used by the settlement RPC exist: `wallet_transactions.currency`, `metadata`, `reference`; `crypto_transactions.id`, `tx_hash`, `status`, amount and asset fields; and `profiles.celo_wallet_address`, `wallet_balance`, `balance_withdrawable`. No production schema or data was changed.

## Integration gate — intentionally not bypassed

Do not wire the RPC into the webhook until the implementation also has all of the following:

1. A fail-closed, trusted NGN valuation path for each supported asset (stablecoin valuation and CELO/USD pricing); do not use the legacy hard-coded fallback rates.
2. Insert/select handling that obtains the exact transaction row ID, handles concurrent Alchemy retries, and only settles the row created for that exact verified transaction hash.
3. A clear policy for the existing token sweep. The old checker sends gas from the master wallet and sweeps the user's full token balance, which may include funds unrelated to the triggering deposit. It must not be carried over unchanged.
4. Notification delivery only after the settlement RPC reports `credited: true`; a retry that reports already completed must not send a second credit notification.
5. A read-only/pending response for existing frontend calls to `check-celo-deposits`, with no balance-difference credit, no synthetic transaction, no Quidax status mutation, and no sweep.
6. Tests for webhook redelivery, simultaneous events, two separate deposits with equal amounts, failed FX lookup, unsupported tokens, wrong wallet, missing receipt, and ledger/RPC failures.

The live schema check is not a migration test. The migration and new Edge Function flow still need automated tests and a non-production Supabase rehearsal. No production changes have been made.
