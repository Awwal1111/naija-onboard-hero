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
