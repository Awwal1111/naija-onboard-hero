# Physical goods payments: NC only

## Product decision

Physical goods listings and orders use **NaijaLancers NC only**.

USDT is **not** a payment method for physical goods. Do not offer it on listing forms, checkout, order records, escrow records, payment instructions, or seller settlement. USDT may be mentioned in general help content or a conversation that explains crypto features already present elsewhere in NaijaLancers, but that explanation must clearly say it is not accepted for goods purchases and does not protect a goods order.

A goods listing and its order, item price snapshots, delivery fee, payment evidence, escrow hold, refund and seller settlement all use NC. There is no automatic NC↔USDT conversion. Do not describe NC as naira cash or show an NC hold as a naira-denominated payment.

## NC payment path — integration required, not yet enabled

The active SafePay database flow is NC-denominated:
- `safepay_payment_links.currency` defaults to `NC`.
- `create_safepay_payment_link` explicitly writes `NC`.
- `propose_safepay` debits the buyer's withdrawable NC balance, creates a SafePay transaction and adds an NC escrow hold.
- `release_safepay_funds` credits the seller's NC balance after buyer authorization.

However, the generic SafePay transaction is not sufficiently bound to a goods order. A goods-specific trusted RPC must atomically create the order, lock stock and price snapshots, create/bind the SafePay transaction and private goods hold. The existing buyer release function must not be allowed to release a goods order before goods delivery checks and dispute checks. The currently deployed release/refund Edge Functions also call RPC names absent from the active database; see `docs/SAFE_PAY_GOODS_RECONCILIATION.md`.

## Schema changes in this PR

The follow-up migration `20261228100000_goods_nc_usdt_currency_support.sql`:
- restricts goods listings, orders, order-item snapshots and private goods holds to `NC` only;
- keeps whole-unit NC amounts, matching the existing integer SafePay amount model;
- adds an explicit preflight guard so existing non-NC records are not silently relabelled;
- does not add USDT payment evidence fields or an on-chain goods payment path.

The backend workflow migration now adds goods-specific order funding, acceptance, dispatch, delivery, receipt release, dispute and admin resolution/refund RPCs. It also guards goods-linked SafePay transactions against generic SafePay state transitions. These RPCs are committed as migration code only: they have not been applied to any Supabase environment, and they are not yet verified by authenticated integration tests.

## Required state machine and security rules

- Goods listings display NC prices clearly; never imply that NC is NGN cash.
- Order creation locks the listing row, verifies availability, snapshots title/condition/unit price/currency and reserves stock atomically.
- NC funding is idempotent and bound to one goods order and its immutable amount/currency snapshot.
- Seller acceptance and dispatch do not release funds.
- Buyer receipt confirmation or a reviewed timeout policy may request release, but release must fail if delivery evidence is missing, an open dispute exists, or the hold does not match the order.
- Disputes freeze release. Admin resolution uses an audited, idempotent RPC.
- Refunds return NC through the verified goods-specific ledger.
- No direct API-role writes to orders, deliveries, disputes or private holds.
- Fail closed to manual review on amount mismatch, duplicate payment, missing hold, RPC mismatch or uncertain payment state.

## Not included / not launch-ready

- No checkout UI or money movement.
- No production migration/deployment or enabled checkout.
- No production migration/deployment.
- No USDT payment, custody, escrow, conversion or seller settlement for goods.

This PR provides the NC-only currency schema and integration contract. It is not authorization to merge, deploy, or enable checkout.
