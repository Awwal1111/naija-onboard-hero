-- Server-issued, short-lived liveness challenge sessions.
-- These sessions are NOT verification results and must never authorize withdrawals.
CREATE TABLE IF NOT EXISTS public.self_hosted_liveness_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  challenge_order text[] NOT NULL CHECK (
    cardinality(challenge_order) = 3
    AND challenge_order @> ARRAY['blink','turn_left','turn_right']::text[]
    AND ARRAY['blink','turn_left','turn_right']::text[] @> challenge_order
  ),
  challenge_token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','expired','consumed','rejected')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz,
  CONSTRAINT liveness_session_expiry_after_creation CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS self_hosted_liveness_user_created_idx
  ON public.self_hosted_liveness_sessions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS self_hosted_liveness_pending_expiry_idx
  ON public.self_hosted_liveness_sessions(expires_at)
  WHERE status = 'pending';

ALTER TABLE public.self_hosted_liveness_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.self_hosted_liveness_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.self_hosted_liveness_sessions TO service_role;

COMMENT ON TABLE public.self_hosted_liveness_sessions IS
  'Server-issued short-lived challenge sessions only. Client completion is untrusted and never establishes identity or authorizes payouts.';
