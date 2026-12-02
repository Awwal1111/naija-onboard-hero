-- Admin-only read access for the read-only SafePay escrow dashboard.
-- No INSERT, UPDATE, DELETE, or wallet permissions are granted here.
BEGIN;
DROP POLICY IF EXISTS "Admins can view all SafePay transactions" ON public.safepay_transactions;
CREATE POLICY "Admins can view all SafePay transactions"
  ON public.safepay_transactions
  FOR SELECT
  TO authenticated
  USING (public.is_admin_user());
COMMIT;
