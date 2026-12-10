-- Fix verification_level calculation to use the row being written.
--
-- The previous BEFORE UPDATE trigger called get_verification_level(NEW.user_id).
-- That function SELECTs profiles, which still returns the OLD row during a
-- BEFORE trigger. The stored level could therefore lag one update behind.
--
-- This migration changes only future qualifying profile updates. It does not
-- rewrite existing profiles or alter identity/face verification flags.

BEGIN;

CREATE OR REPLACE FUNCTION public.update_verification_level()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Compute from NEW, because the row has not been persisted yet.
  IF COALESCE(NEW.identity_verified, false)
     AND COALESCE(NEW.face_verified, false) THEN
    NEW.verification_level := 'fully_verified';
  ELSIF COALESCE(NEW.face_verified, false)
     OR (COALESCE(NEW.email_verified, false)
         AND COALESCE(NEW.phone_verified, false)) THEN
    NEW.verification_level := 'verified';
  ELSIF COALESCE(NEW.email_verified, false)
     OR COALESCE(NEW.phone_verified, false) THEN
    NEW.verification_level := 'basic';
  ELSE
    NEW.verification_level := 'none';
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;

-- Intentionally no backfill: existing stored levels are left untouched until
-- a separately reviewed reconciliation plan is approved.
