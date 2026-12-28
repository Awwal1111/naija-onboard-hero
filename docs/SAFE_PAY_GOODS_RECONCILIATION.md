# SafePay reconciliation for the physical-goods marketplace

**Inspection date:** 2026-12-28  
**Project inspected:** active NaijaLancers Supabase project `jxybqmquymxkvxxpiuhv`  
**Scope:** read-only inspection. No database changes or money movement were performed.

## Confirmed SafePay denomination

The current SafePay payment-link schema has:
- `amount`: PostgreSQL `integer`
- `currency`: text with default `NC`
- `context_type`: default `safepay`
- `context_id`: UUID

The deployed database function `create_safepay_payment_link(integer, text, integer)` explicitly inserts currency `NC`. Its funding function passes the integer amount to `propose_safepay`. That function deducts the same integer from the buyer's withdrawable NC/wallet balances, stores it in `safepay_transactions.amount`, and increases the buyer's NC escrow hold. The existing SafePay release function then credits that integer amount to the seller's NC wallet balances.

**Decision:** SafePay currently moves NC units, not verified NGN cash. The physical-goods model is NC-only: listing prices, order totals and holds must be whole NC units. Do not convert, relabel or display NC amounts as naira. A SafePay-protected indicator must only appear after a goods-specific hold is actually verified.

## Settlement function mismatch

The active database contains `public.release_safepay_funds(uuid)`. It does **not** contain:
- `public.release_escrow_atomic(uuid, uuid)`
- `public.refund_escrow_atomic(uuid, uuid)`

However, the currently deployed `release-escrow` and `refund-escrow` Edge Functions call those missing RPC names. The Edge Functions therefore cannot be treated as a working settlement implementation until the deployed code and database function set are reconciled and tested.

The existing `release_safepay_funds(uuid)` function is buyer-authorized and checks the SafePay transaction and aggregate NC escrow hold. The goods receipt RPC invokes it only after validating the goods order, private order-bound hold, delivered state and absence of an open dispute. A trigger blocks generic SafePay lifecycle RPCs from changing the status of a goods-linked transaction; the guarded goods functions set a transaction-local flag for their own state transitions. This guard and its interactions still require non-production integration/regression tests.

## Goods marketplace implementation constraints

1. Goods listings, order totals and escrow holds are NC-only whole-unit amounts.
2. Do not fund a goods order through the generic SafePay payment-link flow. Use only the goods-specific NC funding RPC and its order-bound private hold.
3. Do not add NC↔USDT or NC↔NGN conversion to the goods checkout.
4. The goods workflow migration now creates a goods-specific transaction binding and private ledger. Funding binds the NC debit to the order and immutable amount/currency snapshot.
5. The goods receipt and admin dispute RPCs check delivery, buyer confirmation, open disputes, seller identity and the remaining held amount. Their transitions are locked and state-checked for idempotency.
6. Do not expose private escrow rows or grant direct API-role writes. Keep the existing goods-specific private ledger isolated from gig escrow.
7. Keep the goods checkout and SafePay-protected UI feature-disabled until the new goods workflow migration is applied to a disposable environment, the generic SafePay guard is regression-tested, and all authenticated lifecycle/security tests pass.

## Current status

- Read-only schema/function inspection: complete.
- Production migration: not applied.
- Goods-specific order/funding/delivery/release/dispute/refund RPC migration: authored in PR #292; not applied to an environment or integration-tested.
- Goods checkout/payment UI: not implemented.
- Production deployment: not performed.
