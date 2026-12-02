-- SafePay payment-link foundation.
-- This is intentionally schema-only: it does NOT move money or enable a live
-- payment flow. Link creation/funding must be implemented through trusted
-- server-side functions that validate the payer, PIN, balance, expiry and
-- idempotency before writing escrow rows.
BEGIN;

CREATE TABLE IF NOT EXISTS public.safepay_payment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  short_code text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  amount integer NOT NULL CHECK (amount > 0 AND amount <= 100000000),
  currency text NOT NULL DEFAULT 'NC' CHECK (currency = 'NC'),
  note text CHECK (note IS NULL OR length(note) <= 500),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'funded', 'cancelled', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  payer_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  safepay_id uuid UNIQUE REFERENCES public.safepay_transactions(id) ON DELETE RESTRICT,
  funding_wallet_transaction_id uuid UNIQUE REFERENCES public.wallet_transactions(id) ON DELETE RESTRICT,
  funded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT safepay_payment_link_funding_state_check CHECK (
    (status = 'funded' AND payer_id IS NOT NULL AND safepay_id IS NOT NULL AND funded_at IS NOT NULL)
    OR status <> 'funded'
  )
);

CREATE INDEX IF NOT EXISTS idx_safepay_payment_links_seller_created
  ON public.safepay_payment_links (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_safepay_payment_links_pending_expiry
  ON public.safepay_payment_links (expires_at)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_safepay_transactions_payment_link
  ON public.safepay_transactions (payment_link_id)
  WHERE payment_link_id IS NOT NULL;

ALTER TABLE public.safepay_transactions
  ADD COLUMN IF NOT EXISTS payment_link_id uuid,
  ADD COLUMN IF NOT EXISTS funding_wallet_transaction_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'safepay_transactions_payment_link_id_fkey'
      AND conrelid = 'public.safepay_transactions'::regclass
  ) THEN
    ALTER TABLE public.safepay_transactions
      ADD CONSTRAINT safepay_transactions_payment_link_id_fkey
      FOREIGN KEY (payment_link_id)
      REFERENCES public.safepay_payment_links(id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'safepay_transactions_funding_wallet_transaction_id_fkey'
      AND conrelid = 'public.safepay_transactions'::regclass
  ) THEN
    ALTER TABLE public.safepay_transactions
      ADD CONSTRAINT safepay_transactions_funding_wallet_transaction_id_fkey
      FOREIGN KEY (funding_wallet_transaction_id)
      REFERENCES public.wallet_transactions(id)
      ON DELETE RESTRICT;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_safepay_transactions_payment_link_unique
  ON public.safepay_transactions (payment_link_id)
  WHERE payment_link_id IS NOT NULL;

ALTER TABLE public.safepay_payment_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "SafePay payment link participants can view" ON public.safepay_payment_links;
CREATE POLICY "SafePay payment link participants can view"
  ON public.safepay_payment_links
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = seller_id
    OR auth.uid() = payer_id
    OR public.is_admin_user()
  );

-- Browser clients must never create, fund, edit, or delete escrow payment links.
REVOKE ALL ON TABLE public.safepay_payment_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.safepay_payment_links TO authenticated;
GRANT ALL ON TABLE public.safepay_payment_links TO service_role;

-- Attribution columns are metadata only; the trusted funding operation must
-- populate them in the same database transaction as the wallet hold and ledger.
COMMENT ON COLUMN public.safepay_transactions.payment_link_id IS
  'Originating SafePay payment link; populated only by the trusted funding RPC.';
COMMENT ON COLUMN public.safepay_transactions.funding_wallet_transaction_id IS
  'Wallet ledger row that funded this escrow; populated atomically by the trusted funding RPC.';

COMMIT;
