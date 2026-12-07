-- Hardening follow-up to the 25 Nov security audit. Safe to run more than once.

-- 1) Migration drift: 20260117002204 created an anonymous-capable UPDATE policy
--    on profiles (any row with a celo_wallet_address). It is not present in the
--    live project, but anyone rebuilding the database from these migrations
--    would get it back. Drop it explicitly so every environment matches.
DROP POLICY IF EXISTS "Allow wallet users to update their profile" ON public.profiles;

-- 2) Remove table privileges nothing should hold. RLS already blocks row access
--    for anon, but TRUNCATE is not governed by RLS, so take it away as defence in
--    depth. Authenticated keeps SELECT/INSERT/UPDATE/DELETE under RLS and triggers.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.profiles FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.profiles FROM authenticated;

-- 3) Phone verification codes: count wrong guesses so a code cannot be brute forced.
--    The send/verify edge functions require this column (verify refuses to run
--    without it), so apply this migration before deploying them.
ALTER TABLE public.phone_verification_codes
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

-- The table is only ever touched by edge functions using the service role
-- (the existing "Service role only access" policy denies every client).
-- Remove the client privileges as well.
REVOKE ALL ON TABLE public.phone_verification_codes FROM anon, authenticated;
GRANT ALL ON TABLE public.phone_verification_codes TO service_role;
