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

**Decision:** SafePay currently moves NC units, not a verified NGN cash amount. The goods catalogue may show NGN prices, but no conversion rate, rounding rule, fee rule, or cash settlement path has been verified. Do not pass a goods NGN price directly into the existing SafePay amount parameter. Do not display a naira-denominated SafePay-protected badge for an NC-only hold.

## Settlement function mismatch

The active database contains `public.release_safepay_funds(uuid)`. It does **not** contain:
- `public.release_escrow_atomic(uuid, uuid)`
- `public.refund_escrow_atomic(uuid, uuid)`

However, the currently deployed `release-escrow` and `refund-escrow` Edge Functions call those missing RPC names. The Edge Functions therefore cannot be treated as a working settlement implementation until the deployed code and database function set are reconciled and tested.

The existing `release_safepay_funds(uuid)` function is buyer-authorized and checks the existing SafePay transaction and NC escrow hold. It is not a goods-specific settlement function and must not be reused to release a goods order without an explicit order-to-transaction binding, delivery checks, dispute freeze, and idempotency design.

## Goods marketplace implementation constraints

1. Keep the goods catalogue's NGN price separate from NC wallet balances.
2. Do not fund a goods order through the current generic SafePay payment-link flow.
3. Before offering protected checkout, choose and document one approved model:
   - NC-priced goods, with clear NC display and accounting; or
   - NGN-priced goods with a real NGN payment/custody/settlement provider and explicit reconciliation; or
   - a reviewed, rate-locked NC conversion flow with quote expiry, rounding, fees, refund conversion, and volatility handling.
4. Implement a goods-specific transaction binding and ledger. Funding must atomically bind the verified payment to the order and its immutable amount/currency snapshot.
5. Settlement must check the goods delivery record, buyer confirmation, open disputes, seller identity, and remaining held amount. All funding/release/refund transitions must be idempotent.
6. Do not expose private escrow rows or grant direct API-role writes. Keep the existing goods-specific private ledger isolated from gig escrow.
7. Keep the goods checkout and SafePay-protected UI feature-disabled until the payment model and deployed RPC mismatch are resolved and tested.

## Current status

- Read-only schema/function inspection: complete.
- Production migration: not applied.
- Goods-specific RPCs: not implemented.
- Goods checkout/payment UI: not implemented.
- Production deployment: not performed.
