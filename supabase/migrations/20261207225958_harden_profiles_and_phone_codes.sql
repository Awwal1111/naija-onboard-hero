-- Hardening follow-up to the 25 Nov security audit.
-- Applied to the production Supabase project as migration 20261207225958.

-- Remove the legacy anonymous-capable profile update policy if present.
DROP POLICY IF EXISTS "Allow wallet users to update their profile" ON public.profiles;

-- Remove anonymous write/structural privileges on profiles. Authenticated users
-- retain ordinary CRUD permissions governed by the existing RLS policies.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.profiles FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.profiles FROM authenticated;

-- Track failed OTP attempts before deploying the hardened verify function.
ALTER TABLE public.phone_verification_codes
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

-- Phone verification codes are accessed only by service-role Edge Functions.
REVOKE ALL ON TABLE public.phone_verification_codes FROM anon, authenticated;
GRANT ALL ON TABLE public.phone_verification_codes TO service_role;
