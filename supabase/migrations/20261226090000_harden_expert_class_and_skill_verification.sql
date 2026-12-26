-- Expert class data minimisation and trusted skill verification.
-- Public class listings retain only non-secret columns. Recording URLs are
-- retrieved only through an authenticated, participant-checked RPC.

-- Table-level grants do not cancel pre-existing column-level grants. Revoke
-- those explicitly before re-granting the public listing allowlist.
REVOKE SELECT ON TABLE public.expert_classes FROM PUBLIC, anon, authenticated;
REVOKE SELECT (room_code, expert_pass, recording_url)
  ON TABLE public.expert_classes FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id, expert_id, title, description, class_type, status,
  scheduled_start, scheduled_end, actual_start, actual_end,
  duration_minutes, max_participants, current_participants,
  is_free, price, category, thumbnail_url, created_at, updated_at
) ON TABLE public.expert_classes TO anon, authenticated;

-- Anonymous class writes must also be removed at column level. Authenticated
-- class creation/management remains governed by the existing RLS policies.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.expert_classes FROM PUBLIC, anon;
REVOKE INSERT (
  id, expert_id, title, description, class_type, status,
  scheduled_start, scheduled_end, actual_start, actual_end,
  duration_minutes, max_participants, current_participants, is_free, price,
  room_code, category, thumbnail_url, recording_url, created_at, updated_at,
  expert_pass
) ON TABLE public.expert_classes FROM PUBLIC, anon;
REVOKE UPDATE (
  id, expert_id, title, description, class_type, status,
  scheduled_start, scheduled_end, actual_start, actual_end,
  duration_minutes, max_participants, current_participants, is_free, price,
  room_code, category, thumbnail_url, recording_url, created_at, updated_at,
  expert_pass
) ON TABLE public.expert_classes FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.get_expert_class_recording_url(p_class_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT c.recording_url
  INTO v_url
  FROM public.expert_classes c
  WHERE c.id = p_class_id
    AND c.status = 'ended'
    AND (
      c.expert_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.class_participants p
        WHERE p.class_id = c.id
          AND p.user_id = auth.uid()
      )
    );

  RETURN v_url;
END;
$$;

REVOKE ALL ON FUNCTION public.get_expert_class_recording_url(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_expert_class_recording_url(uuid) TO authenticated;

-- The previous browser assessment received correct answers and calculated its
-- own score. Disable direct browser writes; only trusted server-side processes
-- may create or update verification records. Table and column grants are both
-- revoked because PostgreSQL retains column-level grants independently.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.skill_verifications FROM PUBLIC, anon, authenticated;
REVOKE INSERT (
  id, user_id, skill_name, score, is_verified, verified_at,
  attempts, created_at, updated_at
) ON TABLE public.skill_verifications FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (
  id, user_id, skill_name, score, is_verified, verified_at,
  attempts, created_at, updated_at
) ON TABLE public.skill_verifications FROM PUBLIC, anon, authenticated;

-- Reset any self-issued legacy badges. The live production audit found no
-- rows in this table, but retain this cleanup for environments with old data.
UPDATE public.skill_verifications
SET is_verified = false,
    verified_at = NULL,
    score = 0,
    updated_at = now()
WHERE is_verified IS TRUE OR verified_at IS NOT NULL OR score <> 0;
