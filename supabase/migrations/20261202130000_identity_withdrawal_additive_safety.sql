-- Additive identity and withdrawal security schema.
-- Deliberately does not reset existing profile face flags or change existing verification records.

ALTER TABLE public.identity_verifications
  ADD COLUMN IF NOT EXISTS id_number_fingerprint text;

CREATE UNIQUE INDEX IF NOT EXISTS identity_verifications_fingerprint_unique
  ON public.identity_verifications (id_number_fingerprint)
  WHERE id_number_fingerprint IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.withdrawal_face_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_reference text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','verified','failed','review')),
  liveness_passed boolean NOT NULL DEFAULT false,
  face_match_passed boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT withdrawal_face_verifications_provider_reference_unique UNIQUE (provider, provider_reference)
);
CREATE INDEX IF NOT EXISTS withdrawal_face_verifications_user_status_idx
  ON public.withdrawal_face_verifications(user_id, status, verified_at DESC);
ALTER TABLE public.withdrawal_face_verifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.withdrawal_face_verifications FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.withdrawal_face_verifications TO service_role;

CREATE TABLE IF NOT EXISTS public.withdrawal_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  risk_score numeric,
  risk_band text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS withdrawal_security_events_user_created_idx
  ON public.withdrawal_security_events(user_id, created_at DESC);
ALTER TABLE public.withdrawal_security_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.withdrawal_security_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.withdrawal_security_events TO service_role;
