-- Goods marketplace: support the platform's existing NC and USDT denominations.
-- This is schema-only. It does NOT activate checkout or money movement.
-- NC and USDT remain separate assets; no implicit conversion is permitted.

BEGIN;

ALTER TABLE public.goods_listings
  DROP CONSTRAINT IF EXISTS goods_listings_currency_check;
ALTER TABLE public.goods_listings
  ALTER COLUMN price TYPE numeric(24,8),
  ALTER COLUMN currency SET DEFAULT 'NC';
ALTER TABLE public.goods_listings
  ADD CONSTRAINT goods_listings_currency_check
    CHECK (currency IN ('NC', 'USDT')),
  ADD CONSTRAINT goods_listings_nc_whole_units_check
    CHECK (currency <> 'NC' OR price = trunc(price));

ALTER TABLE public.goods_orders
  DROP CONSTRAINT IF EXISTS goods_orders_currency_check;
ALTER TABLE public.goods_orders
  ALTER COLUMN subtotal TYPE numeric(24,8),
  ALTER COLUMN delivery_fee TYPE numeric(24,8),
  ALTER COLUMN total_amount TYPE numeric(24,8),
  ALTER COLUMN currency SET DEFAULT 'NC';
ALTER TABLE public.goods_orders
  ADD CONSTRAINT goods_orders_currency_check
    CHECK (currency IN ('NC', 'USDT')),
  ADD CONSTRAINT goods_orders_nc_whole_units_check
    CHECK (
      currency <> 'NC'
      OR (
        subtotal = trunc(subtotal)
        AND delivery_fee = trunc(delivery_fee)
        AND total_amount = trunc(total_amount)
      )
    );

ALTER TABLE public.goods_order_items
  ALTER COLUMN unit_price TYPE numeric(24,8),
  ALTER COLUMN line_total TYPE numeric(24,8),
  ADD COLUMN IF NOT EXISTS currency_snapshot text;

-- Snapshot the order currency on each existing item. The initial goods schema
-- allowed NGN only; after this migration new order creation must set the value.
UPDATE public.goods_order_items i
SET currency_snapshot = o.currency
FROM public.goods_orders o
WHERE o.id = i.order_id
  AND i.currency_snapshot IS NULL;

ALTER TABLE public.goods_order_items
  ALTER COLUMN currency_snapshot SET NOT NULL;
ALTER TABLE public.goods_order_items
  ADD CONSTRAINT goods_order_items_currency_snapshot_check
    CHECK (currency_snapshot IN ('NC', 'USDT')),
  ADD CONSTRAINT goods_order_items_nc_whole_units_check
    CHECK (
      currency_snapshot <> 'NC'
      OR (unit_price = trunc(unit_price) AND line_total = trunc(line_total))
    );

ALTER TABLE private.goods_order_escrow_holds
  DROP CONSTRAINT IF EXISTS goods_order_escrow_holds_currency_check;
ALTER TABLE private.goods_order_escrow_holds
  ALTER COLUMN amount TYPE numeric(24,8),
  ALTER COLUMN remaining_amount TYPE numeric(24,8),
  ALTER COLUMN currency SET DEFAULT 'NC';
ALTER TABLE private.goods_order_escrow_holds
  ADD CONSTRAINT goods_order_escrow_holds_currency_check
    CHECK (currency IN ('NC', 'USDT')),
  ADD CONSTRAINT goods_order_escrow_holds_nc_whole_units_check
    CHECK (
      currency <> 'NC'
      OR (amount = trunc(amount) AND remaining_amount = trunc(remaining_amount))
    );

-- Keep asset-specific evidence explicit. These fields are populated only by
-- trusted, audited payment-verification RPCs, never directly by clients.
ALTER TABLE private.goods_order_escrow_holds
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS usdt_network text,
  ADD COLUMN IF NOT EXISTS usdt_chain_id bigint,
  ADD COLUMN IF NOT EXISTS usdt_token_contract text,
  ADD COLUMN IF NOT EXISTS usdt_tx_hash text,
  ADD COLUMN IF NOT EXISTS usdt_custody_reference text;

ALTER TABLE private.goods_order_escrow_holds
  ADD CONSTRAINT goods_order_escrow_payment_method_check
    CHECK (
      payment_method IS NULL
      OR (currency = 'NC' AND payment_method = 'nc_safepay')
      OR (currency = 'USDT' AND payment_method = 'usdt_onchain')
    ),
  ADD CONSTRAINT goods_order_escrow_usdt_evidence_check
    CHECK (
      currency <> 'USDT'
      OR state <> 'held'
      OR (
        payment_method = 'usdt_onchain'
        AND usdt_network IS NOT NULL
        AND usdt_chain_id IS NOT NULL
        AND usdt_token_contract IS NOT NULL
        AND usdt_tx_hash IS NOT NULL
        AND usdt_custody_reference IS NOT NULL
      )
    ),
  ADD CONSTRAINT goods_order_escrow_nc_binding_check
    CHECK (
      currency <> 'NC'
      OR state <> 'held'
      OR (payment_method = 'nc_safepay' AND safepay_id IS NOT NULL)
    );

COMMENT ON COLUMN public.goods_listings.currency IS
  'Goods listing asset denomination: NC or USDT. No implicit FX conversion.';
COMMENT ON COLUMN public.goods_order_items.currency_snapshot IS
  'Immutable currency denomination copied from the order at creation.';
COMMENT ON COLUMN private.goods_order_escrow_holds.payment_method IS
  'Asset-specific payment rail: NC SafePay or verified on-chain USDT. Not client writable.';
COMMENT ON COLUMN private.goods_order_escrow_holds.usdt_tx_hash IS
  'Verified USDT transfer transaction hash; set only by trusted chain-verification logic.';

COMMIT;
