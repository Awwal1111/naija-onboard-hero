-- Expert class data minimisation and trusted skill verification.
-- Public class listings retain only non-secret columns. Recording URLs are
-- retrieved only through an authenticated, participant-checked RPC.

REVOKE SELECT ON TABLE public.expert_classes FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, expert_id, title, description, class_type, status,
  scheduled_start, scheduled_end, actual_start, actual_end,
  duration_minutes, max_participants, current_participants,
  is_free, price, category, thumbnail_url, created_at, updated_at
) ON TABLE public.expert_classes TO anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.expert_classes FROM PUBLIC, anon;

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
-- may create or update verification records. Reset self-issued legacy badges.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.skill_verifications FROM PUBLIC, anon, authenticated;
UPDATE public.skill_verifications
SET is_verified = false,
    verified_at = NULL,
    score = 0,
    updated_at = now()
WHERE is_verified IS TRUE OR verified_at IS NOT NULL OR score <> 0;
