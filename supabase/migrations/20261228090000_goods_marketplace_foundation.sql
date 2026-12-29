-- Physical goods marketplace foundation.
-- Additive only: this migration does not alter gigs, digital products, wallets,
-- SafePay settlement functions, or existing payment flows.
-- Escrow rows are private and are intentionally not writable by API roles.
-- Funding/release/refund RPCs must be added only after SafePay amount-unit and
-- payment-provider custody semantics have been verified in a separate reviewed change.

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.goods_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 140),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 10000),
  category text NOT NULL CHECK (char_length(trim(category)) BETWEEN 2 AND 80),
  condition text NOT NULL CHECK (condition IN ('new', 'used', 'refurbished')),
  price numeric(24,8) NOT NULL CHECK (price > 0 AND price = trunc(price)),
  currency text NOT NULL DEFAULT 'NC' CHECK (currency = 'NC'),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0 AND quantity <= 100000),
  location_text text NOT NULL CHECK (char_length(trim(location_text)) BETWEEN 2 AND 160),
  images text[] NOT NULL DEFAULT '{}' CHECK (cardinality(images) <= 10),
  accepts_pickup boolean NOT NULL DEFAULT true,
  offers_delivery boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'paused', 'sold', 'removed')),
  moderation_status text NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
  moderation_reviewed_at timestamptz,
  moderation_reviewed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  moderation_note text CHECK (moderation_note IS NULL OR char_length(moderation_note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (accepts_pickup OR offers_delivery)
);

CREATE INDEX IF NOT EXISTS goods_listings_active_category_created_idx
  ON public.goods_listings (category, created_at DESC)
  WHERE status = 'active' AND moderation_status = 'approved';
CREATE INDEX IF NOT EXISTS goods_listings_seller_created_idx
  ON public.goods_listings (seller_id, created_at DESC);

ALTER TABLE public.goods_listings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.goods_listings FROM PUBLIC;
GRANT SELECT ON public.goods_listings TO anon, authenticated;
GRANT INSERT, DELETE ON public.goods_listings TO authenticated;

DROP POLICY IF EXISTS goods_listings_read_active_or_owner ON public.goods_listings;
CREATE POLICY goods_listings_read_active_or_owner
  ON public.goods_listings FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND moderation_status = 'approved')
    OR (auth.uid() IS NOT NULL AND seller_id = auth.uid())
  );

DROP POLICY IF EXISTS goods_listings_insert_owner_draft ON public.goods_listings;
CREATE POLICY goods_listings_insert_owner_draft
  ON public.goods_listings FOR INSERT TO authenticated
  WITH CHECK (
    seller_id = auth.uid()
    AND status = 'draft'
    AND moderation_status = 'pending'
  );

DROP POLICY IF EXISTS goods_listings_delete_owner_draft ON public.goods_listings;
CREATE POLICY goods_listings_delete_owner_draft
  ON public.goods_listings FOR DELETE TO authenticated
  USING (seller_id = auth.uid() AND status = 'draft');

CREATE TABLE IF NOT EXISTS public.goods_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN (
      'awaiting_payment', 'paid', 'accepted', 'dispatched',
      'delivered', 'completed', 'cancelled', 'disputed', 'refunded'
    )),
  currency text NOT NULL DEFAULT 'NC' CHECK (currency = 'NC'),
  subtotal numeric(24,8) NOT NULL CHECK (subtotal > 0 AND subtotal = trunc(subtotal)),
  delivery_fee numeric(24,8) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0 AND delivery_fee = trunc(delivery_fee)),
  total_amount numeric(24,8) NOT NULL CHECK (total_amount = subtotal + delivery_fee AND total_amount = trunc(total_amount)),
  fulfilment_method text NOT NULL CHECK (fulfilment_method IN ('pickup', 'delivery')),
  buyer_note text CHECK (buyer_note IS NULL OR char_length(buyer_note) <= 2000),
  delivery_address text CHECK (delivery_address IS NULL OR char_length(trim(delivery_address)) BETWEEN 8 AND 500),
  accepted_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  payment_expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id)
);

CREATE INDEX IF NOT EXISTS goods_orders_buyer_created_idx
  ON public.goods_orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS goods_orders_seller_created_idx
  ON public.goods_orders (seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.goods_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  listing_id uuid NOT NULL REFERENCES public.goods_listings(id) ON DELETE RESTRICT,
  title_snapshot text NOT NULL,
  condition_snapshot text NOT NULL
    CHECK (condition_snapshot IN ('new', 'used', 'refurbished')),
  unit_price numeric(24,8) NOT NULL CHECK (unit_price > 0 AND unit_price = trunc(unit_price)),
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total numeric(24,8) NOT NULL CHECK (line_total = unit_price * quantity AND line_total = trunc(line_total)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS goods_order_items_order_idx
  ON public.goods_order_items (order_id);

CREATE TABLE IF NOT EXISTS public.goods_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  method text NOT NULL CHECK (method IN ('pickup', 'seller_delivery', 'third_party')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'dispatched', 'in_transit', 'delivered', 'failed', 'returned')),
  carrier text CHECK (carrier IS NULL OR char_length(carrier) <= 100),
  tracking_reference text CHECK (tracking_reference IS NULL OR char_length(tracking_reference) <= 160),
  dispatch_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  receipt_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  dispatched_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  received_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.goods_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  opened_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 5 AND 200),
  details text NOT NULL CHECK (char_length(trim(details)) BETWEEN 10 AND 5000),
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'investigating', 'resolved_buyer', 'resolved_seller', 'closed')),
  admin_response text,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS private.goods_order_escrow_holds (
  order_id uuid PRIMARY KEY REFERENCES public.goods_orders(id) ON DELETE RESTRICT,
  safepay_id uuid UNIQUE REFERENCES public.safepay_transactions(id) ON DELETE RESTRICT,
  buyer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  amount numeric(24,8) NOT NULL CHECK (amount > 0 AND amount = trunc(amount)),
  remaining_amount numeric(24,8) NOT NULL CHECK (remaining_amount >= 0 AND remaining_amount <= amount AND remaining_amount = trunc(remaining_amount)),
  currency text NOT NULL DEFAULT 'NC' CHECK (currency = 'NC'),
  state text NOT NULL DEFAULT 'pending_funding'
    CHECK (state IN ('pending_funding', 'held', 'released', 'refunded', 'disputed', 'manual_review')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id)
);

ALTER TABLE public.goods_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.goods_order_escrow_holds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.goods_orders, public.goods_order_items,
  public.goods_deliveries, public.goods_disputes
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.goods_orders, public.goods_order_items,
  public.goods_deliveries, public.goods_disputes TO authenticated;

REVOKE ALL ON private.goods_order_escrow_holds
  FROM PUBLIC, anon, authenticated, service_role;

DROP POLICY IF EXISTS goods_orders_participant_read ON public.goods_orders;
CREATE POLICY goods_orders_participant_read ON public.goods_orders
  FOR SELECT TO authenticated
  USING (buyer_id = auth.uid() OR seller_id = auth.uid());

DROP POLICY IF EXISTS goods_order_items_participant_read ON public.goods_order_items;
CREATE POLICY goods_order_items_participant_read ON public.goods_order_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.goods_orders o
    WHERE o.id = order_id AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid())
  ));

DROP POLICY IF EXISTS goods_deliveries_participant_read ON public.goods_deliveries;
CREATE POLICY goods_deliveries_participant_read ON public.goods_deliveries
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.goods_orders o
    WHERE o.id = order_id AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid())
  ));

DROP POLICY IF EXISTS goods_disputes_participant_read ON public.goods_disputes;
CREATE POLICY goods_disputes_participant_read ON public.goods_disputes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.goods_orders o
    WHERE o.id = order_id AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid())
  ));

COMMENT ON TABLE public.goods_listings IS
  'Physical goods listings. Kept separate from digital_products and jobs_services.';
COMMENT ON TABLE public.goods_orders IS
  'Physical goods orders. Writes and state transitions must be implemented through trusted RPCs.';
COMMENT ON TABLE private.goods_order_escrow_holds IS
  'Private per-order escrow ledger. Never expose to API roles; only audited SECURITY DEFINER settlement RPCs may mutate it.';

COMMIT;
