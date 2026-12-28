-- Goods marketplace uses NaijaLancers NC only.
-- USDT is not a goods payment currency. It may be explained in help/conversation
-- content elsewhere in the app, but must never fund or settle a goods order.
-- Schema-only: this does NOT activate checkout or money movement.

BEGIN;

-- Do not silently relabel any pre-existing NGN goods records as NC.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.goods_listings WHERE currency <> 'NC')
     OR EXISTS (SELECT 1 FROM public.goods_orders WHERE currency <> 'NC')
     OR EXISTS (SELECT 1 FROM private.goods_order_escrow_holds WHERE currency <> 'NC') THEN
    RAISE EXCEPTION 'Goods currency migration stopped: non-NC records exist; reconcile them explicitly before applying.';
  END IF;
END;
$$;

ALTER TABLE public.goods_listings
  DROP CONSTRAINT IF EXISTS goods_listings_currency_check;
ALTER TABLE public.goods_listings
  ALTER COLUMN price TYPE numeric(24,8),
  ALTER COLUMN currency SET DEFAULT 'NC';
ALTER TABLE public.goods_listings
  ADD CONSTRAINT goods_listings_currency_check CHECK (currency = 'NC'),
  ADD CONSTRAINT goods_listings_nc_whole_units_check CHECK (price = trunc(price));

ALTER TABLE public.goods_orders
  DROP CONSTRAINT IF EXISTS goods_orders_currency_check;
ALTER TABLE public.goods_orders
  ALTER COLUMN subtotal TYPE numeric(24,8),
  ALTER COLUMN delivery_fee TYPE numeric(24,8),
  ALTER COLUMN total_amount TYPE numeric(24,8),
  ALTER COLUMN currency SET DEFAULT 'NC';
ALTER TABLE public.goods_orders
  ADD CONSTRAINT goods_orders_currency_check CHECK (currency = 'NC'),
  ADD CONSTRAINT goods_orders_nc_whole_units_check CHECK (
    subtotal = trunc(subtotal)
    AND delivery_fee = trunc(delivery_fee)
    AND total_amount = trunc(total_amount)
  );

ALTER TABLE public.goods_order_items
  ALTER COLUMN unit_price TYPE numeric(24,8),
  ALTER COLUMN line_total TYPE numeric(24,8),
  ADD COLUMN IF NOT EXISTS currency_snapshot text;

UPDATE public.goods_order_items i
SET currency_snapshot = o.currency
FROM public.goods_orders o
WHERE o.id = i.order_id
  AND i.currency_snapshot IS NULL;

ALTER TABLE public.goods_order_items
  ALTER COLUMN currency_snapshot SET NOT NULL;
ALTER TABLE public.goods_order_items
  ADD CONSTRAINT goods_order_items_currency_snapshot_check CHECK (currency_snapshot = 'NC'),
  ADD CONSTRAINT goods_order_items_nc_whole_units_check CHECK (
    unit_price = trunc(unit_price) AND line_total = trunc(line_total)
  );

ALTER TABLE private.goods_order_escrow_holds
  DROP CONSTRAINT IF EXISTS goods_order_escrow_holds_currency_check;
ALTER TABLE private.goods_order_escrow_holds
  ALTER COLUMN amount TYPE numeric(24,8),
  ALTER COLUMN remaining_amount TYPE numeric(24,8),
  ALTER COLUMN currency SET DEFAULT 'NC';
ALTER TABLE private.goods_order_escrow_holds
  ADD CONSTRAINT goods_order_escrow_holds_currency_check CHECK (currency = 'NC'),
  ADD CONSTRAINT goods_order_escrow_holds_nc_whole_units_check CHECK (
    amount = trunc(amount) AND remaining_amount = trunc(remaining_amount)
  );

COMMENT ON COLUMN public.goods_listings.currency IS
  'Physical goods are priced and paid in NaijaLancers NC only. USDT is not accepted for goods.';
COMMENT ON COLUMN public.goods_order_items.currency_snapshot IS
  'Immutable NC currency snapshot copied from the goods order at creation.';
COMMENT ON TABLE private.goods_order_escrow_holds IS
  'Private NC-only per-order goods escrow ledger; USDT is not a supported goods payment currency.';

COMMIT;
