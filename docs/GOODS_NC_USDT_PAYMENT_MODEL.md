# Physical goods payments: NC + USDT

## Product decision

Physical goods listings and orders support two distinct NaijaLancers payment denominations:
- **NC** — existing NaijaLancers wallet balance and SafePay ecosystem.
- **USDT** — existing NaijaLancers crypto wallet / on-chain ecosystem.

A listing has exactly one currency. The buyer pays the order in that currency. The order, item price snapshots, delivery fee, payment evidence, escrow hold, refund and seller settlement all retain that same currency. There is no automatic NC↔USDT conversion in goods checkout.

Do not show NGN prices or imply that NC/USDT is NGN. If a future UI displays an indicative NGN equivalent, it must be informational only, use a fresh quoted rate, show the quote timestamp, and never change the amount charged.

## NC payment path — integration required, not yet enabled

The active SafePay database flow is NC-denominated:
- `safepay_payment_links.currency` defaults to `NC`.
- `create_safepay_payment_link` explicitly writes `NC`.
- `propose_safepay` debits the buyer's withdrawable NC balance, creates a SafePay transaction and adds an NC escrow hold.
- `release_safepay_funds` credits the seller's NC balance after buyer authorization.

However, the generic SafePay transaction is not sufficiently bound to a goods order. A goods-specific trusted RPC must atomically create the order, lock stock and price snapshots, create/bind the SafePay transaction and private goods hold. The existing buyer release function must not be allowed to release a goods order before goods delivery checks and dispute checks. The currently deployed release/refund Edge Functions also call RPC names absent from the active database; see `docs/SAFE_PAY_GOODS_RECONCILIATION.md`.

## USDT payment path — verification/custody design required

The repository and active database show existing USDT-related capabilities:
- `crypto_transactions` stores crypto amount/currency, naira and NC amounts, exchange rate, wallet address and transaction hash.
- the repository has Celo/EVM wallet-transfer support for USDT tokens.
- existing Quidax flows support USDT on-ramp/off-ramp quotes and transaction records.
- some crypto deposit flows convert settled crypto into NC wallet credit.

These capabilities do **not** by themselves prove that NaijaLancers currently has a production USDT escrow contract or a secure platform custody path for holding a buyer's USDT until goods delivery. A crypto deposit that credits NC is not a USDT goods escrow.

Before enabling USDT goods checkout, choose and verify one of these models:
1. A reviewed on-chain escrow contract with order-specific deposit, release, refund and dispute freeze; or
2. A reviewed platform-managed custody flow with secure key management, deposit-address attribution, chain confirmation policy, accounting and controlled settlement.

The chain, canonical USDT token contract, decimals, confirmation/finality policy, custody address, and supported wallet networks must be allowlisted from verified deployment configuration. Do not trust network, token contract, transaction hash, amount, or recipient supplied by the browser. A trusted verifier must check chain ID, token contract, recipient/custody address, transfer event, exact token amount, confirmations, replay/duplicate hash, and order reference before marking an order funded.

Do not send funds to a seller's personal wallet and call that SafePay protection. Direct wallet-to-wallet sales must be clearly labelled unprotected unless funds are actually held in the approved escrow/custody mechanism.

## Data model changes in this PR

The follow-up migration `20261228100000_goods_nc_usdt_currency_support.sql`:
- allows only `NC` or `USDT` on goods listings, orders and private goods holds;
- widens amounts to 8 decimal places for USDT;
- requires whole-unit amounts for NC, matching the existing integer SafePay amount model;
- snapshots the currency on order items;
- adds private USDT payment evidence fields (network, chain ID, token contract, transaction hash and custody reference);
- requires asset-specific evidence before a hold can be marked held.

The schema does not implement a payment verifier, custody contract, or settlement RPC. These remain disabled until audited and tested. The migration has not been applied to any Supabase environment.

## Required state machine and security rules

- A buyer selects NC or USDT before order creation. Seller's listing currency is immutable for that order.
- Order creation locks the listing row, verifies availability, snapshots title/condition/unit price/currency and reserves stock atomically.
- Payment funding is idempotent and bound to one order and one currency.
- No partial or cross-currency settlement. A refund returns the same asset denomination, subject to the actual custody rail.
- Seller acceptance and dispatch do not release funds.
- Buyer receipt confirmation or a reviewed timeout policy may request release, but release must fail if delivery evidence is missing, an open dispute exists, or the hold does not match the order.
- Disputes freeze release. Admin resolution uses an audited, idempotent RPC.
- No direct API-role writes to orders, deliveries, disputes or private holds.
- Fail closed to manual review on amount mismatch, wrong token/network, missing custody evidence, duplicate event, missing hold, RPC mismatch or uncertain payment state.

## Not included / not launch-ready

- No checkout UI or money movement.
- No USDT escrow contract or platform custody changes.
- No goods-specific NC SafePay funding/release/refund RPCs.
- No production migration/deployment.
- No automatic conversion between NC and USDT.

This PR provides the currency-aware schema and integration contract only. It is not authorization to merge, deploy, or enable checkout.
