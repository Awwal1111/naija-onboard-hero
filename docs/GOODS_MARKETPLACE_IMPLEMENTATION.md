# Physical Goods Marketplace — Implementation Plan

## Status

Draft foundation for developer review. This PR is intentionally additive and does not enable customer checkout, move money, or deploy a migration to production.

## Product scope

Add a third commerce surface to NaijaLancers alongside (not instead of):
- Services/gigs (`jobs_services`, `gig_orders`, existing workrooms and gig escrow).
- Digital products (`digital_products`, `digital_product_purchases` and downloads).
- Physical goods (`goods_listings`, `goods_orders` and delivery lifecycle).

Use the existing Supabase Auth user identity and `profiles` seller identity. Do not create a second account, wallet, or seller identity system.

## Included in this PR

- Additive schema for physical-goods listings, orders, immutable order-item snapshots, delivery records, disputes and a private goods escrow ledger.
- Public browsing is limited to active, moderation-approved listings.
- Sellers can create/delete their own drafts and edit their listings through a trusted RPC; admins approve or reject listings through a separate moderation RPC.
- Orders, order items, delivery records and disputes are readable only by the buyer/seller participants.
- No API role can directly insert/update/delete financial or order lifecycle rows.
- Existing gig and digital-product tables/functions are not altered.

## SafePay integration contract (required before checkout is enabled)

The goods checkout must use the existing SafePay funding and wallet infrastructure, but it must not reuse gig escrow holds or assume the generic SafePay payment-link context is goods-aware.

1. The trusted authenticated order RPC creates item snapshots after locking the listing row, validating seller, stock, NC price and fulfilment method, and decrementing/reserving stock atomically.
2. The goods funding RPC checks the transaction PIN and existing account-risk gates, then creates/associates the SafePay transaction and private `goods_order_escrow_holds` row in the same database transaction. The order becomes `paid` only after the NC debit and hold succeed.
3. SafePay transaction amounts and goods order totals are integer-valued NC units. Goods prices are whole NC units; do not interpret NC as NGN cash.
4. Seller acceptance activates the linked SafePay transaction; dispatch does not release funds. Buyer receipt confirmation triggers settlement only after seller delivery is recorded and no open dispute exists.
5. Auto-release, if later enabled, must use a separately approved delivery grace period and must be blocked by disputes, failed/returned delivery, or incomplete delivery evidence.
6. Refund/dispute resolution must lock order, hold, SafePay transaction and wallet rows in a consistent order. All state transitions must be idempotent and append a ledger/transaction record exactly once.
7. A missing or insufficient hold, missing seller profile, amount mismatch, duplicate provider event, or unknown payment state must fail closed into manual review. Never mint wallet balance from a client-supplied amount or screenshot.
8. The private escrow table must remain inaccessible to `anon`, `authenticated`, and direct service-role table access. Only narrowly granted, audited SECURITY DEFINER functions with empty search_path may mutate it.

## Delivery and dispute rules

- Support pickup and seller delivery; carrier name and tracking reference can be recorded for a delivery.
- Record dispatch and receipt evidence with timestamps and the actor identity.
- Buyer receipt confirmation must be an explicit authenticated action.
- Only a buyer or seller on the order may open a dispute; admins resolve it through a separately audited admin RPC.
- An open dispute freezes release and auto-release.
- Define return eligibility, inspection windows, partial refunds and delivery fee treatment before launch; these are policy decisions, not implicit assumptions.

## Frontend integration plan

- Add a dedicated Goods route and pages/components; do not rename or repurpose `/digital-products`.
- Reuse the current AuthProvider, profile identity, seller profile and existing image upload conventions.
- Add listing creation/editing, product detail, seller storefront, single-listing checkout (one listing per order), order detail, delivery timeline and dispute UI.
- Show a clear SafePay-protected badge only after the order is actually funded and the private hold is verified.
- Offer direct-contact listings only as a clearly labelled, unprotected option; do not represent direct transfers as SafePay-protected.

## Security and acceptance tests

- Anonymous users can read only approved active listings.
- A seller cannot read or mutate another seller's drafts or listings.
- Sellers cannot directly change listing status or moderation status; publishing/moderation is server-controlled.
- A user cannot read another user's orders, order items, delivery records or disputes.
- API roles cannot directly create orders, alter order states, write delivery evidence, settle/refund, or access private escrow rows.
- Two buyers racing for the last unit cannot both purchase it.
- Price/stock changes between product view and checkout are revalidated server-side.
- Seller cannot confirm buyer receipt; buyer cannot mark dispatch.
- Delivery confirmation cannot release funds while a dispute is open.
- Duplicate funding webhooks and duplicate release/refund requests cannot double-credit a wallet.
- Amount/currency mismatch or missing hold fails closed and creates an auditable manual-review case.
- Regression tests confirm gigs, gig escrow, digital-product purchase/download, and existing SafePay flows are unchanged.

## Backend workflow added in this PR

The migration `20261228113000_goods_order_workflow_rpcs.sql` adds authenticated, SECURITY DEFINER RPCs for:
- Seller edits to their own listings and admin-only listing moderation with reviewer audit fields.
- Creating an order from an approved active listing, locking the listing row, snapshotting NC price/title/condition, and reserving stock atomically.
- Funding the order with NC through SafePay after transaction-PIN, failed-attempt throttling, account-age, account-status and risk checks.
- Cancelling an unpaid order and restoring reserved stock.
- Seller acceptance, dispatch evidence and delivery marking.
- Buyer receipt confirmation, which checks the matching private NC hold and absence of an open dispute before releasing funds.
- Buyer/seller dispute creation and admin-only dispute resolution, including seller release or buyer NC refund.
- A database trigger blocks generic SafePay lifecycle RPCs from changing the status of a goods-linked SafePay transaction. Goods lifecycle RPCs use a transaction-local internal flag for their guarded transitions.

The security contract assertions are in `supabase/tests/goods_marketplace_security_contract.sql`. They must be run after applying the migrations to a disposable test database. The PR still needs authenticated integration tests with seeded buyer/seller profiles and wallets, concurrency tests, and full regression tests before merge.

## Known blockers discovered during inspection

- The generic SafePay settlement functions have legacy behavior and must be regression-tested against the new goods-specific guard before production rollout.
- The deployed SafePay release/refund Edge Functions still call RPC names absent from the active database; this is a separate existing issue and must be fixed or clearly disabled before those endpoints are used.
- Existing gig escrow has a private per-order hold pattern. Goods must use a separate ledger and dedicated RPCs; do not reuse the gig ledger.
- Provider custody/settlement semantics and return/refund policy must be confirmed before describing escrow as legally or operationally protected.

## Rollout

1. Review the schema, RPCs and SafePay lifecycle guard.
2. Apply the additive migrations to a disposable/non-production Supabase project only.
3. Run `supabase/tests/goods_marketplace_security_contract.sql`.
4. Run authenticated lifecycle, concurrency, dispute/refund and existing SafePay/gig/digital-product regression tests.
5. Build the frontend behind a feature flag and test end-to-end.
6. Enable only for internal testing after all checks pass.
7. Launch only after finance, security and consumer-policy review.

## Required integration test scenarios before merge

- Buyer with valid PIN and sufficient NC can fund an order; wrong PIN increments the existing failed-attempt counter and lockout still works.
- Buyer without a transaction PIN, with a new account, banned/deleted account or risk score above the existing threshold cannot fund.
- Two buyers racing for the last unit result in exactly one successful order.
- A buyer cannot order their own listing or bypass active/approved moderation.
- A seller cannot accept another seller's order, dispatch before acceptance, or mark another seller's order delivered.
- Buyer cannot confirm receipt before seller delivery; seller cannot confirm buyer receipt.
- Generic `accept_safepay`, `mark_safepay_complete`, `release_safepay_funds`, cancellation and dispute RPCs cannot advance a goods-linked SafePay transaction.
- Open disputes freeze receipt release; admin resolution releases to the seller or refunds the buyer exactly once.
- Every goods-related wallet transaction is recorded as NC, not the legacy wallet_transactions default currency.
- Existing gig SafePay, digital purchases/downloads and non-goods SafePay lifecycle tests continue to pass.

## Explicit non-goals

- No production migration or deployment in this PR.
- No new wallet or payment provider.
- No changes to gig or digital-product business logic.
- No automatic release based solely on a seller marking an item delivered.
- No claim that a listing, seller, product or payment is verified unless the corresponding check has actually passed.
