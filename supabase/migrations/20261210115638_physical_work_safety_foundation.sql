-- Physical-work safety foundation.
-- Reuses the existing human-reviewed identity_document_submissions workflow.
-- No phone OTP, new identity capture, paid provider, or automatic identity approval.
BEGIN;

-- Existing gigs stay remote by default so this rollout cannot unexpectedly block
-- current online freelance orders. New/edit UI can explicitly mark physical work.
ALTER TABLE public.jobs_services
  ADD COLUMN IF NOT EXISTS work_mode text NOT NULL DEFAULT 'remote'
  CHECK (work_mode IN ('remote', 'physical'));

CREATE INDEX IF NOT EXISTS idx_jobs_services_work_mode
  ON public.jobs_services (work_mode) WHERE status = 'active';

-- job_posts already has job_type (remote / onsite / hybrid / ...).
-- A hired application is the accepted engagement boundary for this source type.
CREATE TABLE IF NOT EXISTS public.physical_work_safety_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL CHECK (source_type IN ('gig_order', 'job_application')),
  source_id uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  artisan_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'meeting_pending'
    CHECK (status IN ('meeting_pending', 'ready', 'completed', 'cancelled')),
  meeting_point text,
  meeting_lat double precision,
  meeting_lng double precision,
  meeting_set_by uuid REFERENCES auth.users(id),
  client_confirmed_at timestamptz,
  artisan_confirmed_at timestamptz,
  client_sharing_enabled boolean NOT NULL DEFAULT false,
  artisan_sharing_enabled boolean NOT NULL DEFAULT false,
  client_lat double precision,
  client_lng double precision,
  client_location_updated_at timestamptz,
  artisan_lat double precision,
  artisan_lng double precision,
  artisan_location_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id),
  CHECK (client_id <> artisan_id),
  CHECK ((meeting_lat IS NULL AND meeting_lng IS NULL) OR
         (meeting_lat BETWEEN -90 AND 90 AND meeting_lng BETWEEN -180 AND 180)),
  CHECK ((client_lat IS NULL AND client_lng IS NULL) OR
         (client_lat BETWEEN -90 AND 90 AND client_lng BETWEEN -180 AND 180)),
  CHECK ((artisan_lat IS NULL AND artisan_lng IS NULL) OR
         (artisan_lat BETWEEN -90 AND 90 AND artisan_lng BETWEEN -180 AND 180))
);

CREATE INDEX IF NOT EXISTS idx_physical_safety_client
  ON public.physical_work_safety_sessions (client_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_physical_safety_artisan
  ON public.physical_work_safety_sessions (artisan_id, updated_at DESC);

ALTER TABLE public.physical_work_safety_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.physical_work_safety_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.physical_work_safety_sessions TO authenticated;

DROP POLICY IF EXISTS "Physical safety participants can read their sessions"
  ON public.physical_work_safety_sessions;
CREATE POLICY "Physical safety participants can read their sessions"
  ON public.physical_work_safety_sessions FOR SELECT TO authenticated
  USING (auth.uid() = client_id OR auth.uid() = artisan_id);

-- Private emergency contacts. They are visible only to their owner and are
-- deliberately not copied into the other participant's session or profile.
CREATE TABLE IF NOT EXISTS public.physical_work_trusted_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 100),
  relationship text CHECK (relationship IS NULL OR length(relationship) <= 40),
  contact_phone text NOT NULL CHECK (length(regexp_replace(contact_phone, '[[:space:]]', '', 'g')) BETWEEN 7 AND 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_physical_work_contacts_user
  ON public.physical_work_trusted_contacts (user_id, created_at DESC);

-- Enforce the two-contact limit in the database as well as the UI.
CREATE OR REPLACE FUNCTION public.enforce_physical_work_trusted_contact_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $physical_work_contact_limit$
DECLARE v_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 0));
  SELECT count(*) INTO v_count FROM public.physical_work_trusted_contacts
    WHERE user_id = NEW.user_id AND id <> COALESCE(NEW.id, gen_random_uuid());
  IF v_count >= 2 THEN RAISE EXCEPTION 'You can save up to two trusted contacts'; END IF;
  RETURN NEW;
END;
$physical_work_contact_limit$;
DROP TRIGGER IF EXISTS enforce_physical_work_trusted_contact_limit
  ON public.physical_work_trusted_contacts;
CREATE TRIGGER enforce_physical_work_trusted_contact_limit
  BEFORE INSERT OR UPDATE OF user_id ON public.physical_work_trusted_contacts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_physical_work_trusted_contact_limit();
ALTER TABLE public.physical_work_trusted_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.physical_work_trusted_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.physical_work_trusted_contacts TO authenticated;
DROP POLICY IF EXISTS "Users manage only their own physical work contacts"
  ON public.physical_work_trusted_contacts;
CREATE POLICY "Users manage only their own physical work contacts"
  ON public.physical_work_trusted_contacts FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Start only after an engagement exists and both parties passed the existing
-- human-reviewed identity process. No phone number check is performed here.
CREATE OR REPLACE FUNCTION public.start_physical_work_safety(
  p_source_type text,
  p_source_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_client uuid;
  v_artisan uuid;
  v_mode text;
  v_session public.physical_work_safety_sessions;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;

  IF p_source_type = 'gig_order' THEN
    SELECT o.buyer_id, o.seller_id, g.work_mode
      INTO v_client, v_artisan, v_mode
    FROM public.gig_orders o
    JOIN public.jobs_services g ON g.id = o.gig_id
    WHERE o.id = p_source_id
      AND o.status IN ('accepted', 'in_progress');
    IF NOT FOUND OR v_mode <> 'physical' THEN
      RAISE EXCEPTION 'An accepted physical gig order is required';
    END IF;
  ELSIF p_source_type = 'job_application' THEN
    SELECT j.user_id, a.applicant_id, j.job_type
      INTO v_client, v_artisan, v_mode
    FROM public.job_post_applications a
    JOIN public.job_posts j ON j.id = a.job_post_id
    WHERE a.id = p_source_id
      AND j.job_type IN ('onsite', 'hybrid');
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A hired onsite or hybrid job application is required';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.hire_contracts h
      WHERE h.job_application_id = p_source_id
        AND h.job_post_id = (SELECT job_post_id FROM public.job_post_applications WHERE id = p_source_id)
        AND h.client_id = v_client AND h.expert_id = v_artisan
        AND h.status = 'active'
    ) THEN
      RAISE EXCEPTION 'An active hire contract is required before safety setup';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported physical work source';
  END IF;

  IF v_actor NOT IN (v_client, v_artisan) THEN
    RAISE EXCEPTION 'Only the job participants can start safety setup';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.identity_document_submissions s
    WHERE s.user_id = v_client AND s.status = 'approved'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.identity_document_submissions s
    WHERE s.user_id = v_artisan AND s.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Both participants must have approved identity verification';
  END IF;

  INSERT INTO public.physical_work_safety_sessions
    (source_type, source_id, client_id, artisan_id)
  VALUES (p_source_type, p_source_id, v_client, v_artisan)
  ON CONFLICT (source_type, source_id) DO UPDATE
  SET status = 'meeting_pending', meeting_point = NULL, meeting_lat = NULL,
      meeting_lng = NULL, meeting_set_by = NULL,
      client_confirmed_at = NULL, artisan_confirmed_at = NULL,
      client_sharing_enabled = false, artisan_sharing_enabled = false,
      client_lat = NULL, client_lng = NULL, client_location_updated_at = NULL,
      artisan_lat = NULL, artisan_lng = NULL, artisan_location_updated_at = NULL,
      updated_at = now()
  WHERE physical_work_safety_sessions.status IN ('completed', 'cancelled');

  SELECT * INTO v_session
  FROM public.physical_work_safety_sessions
  WHERE source_type = p_source_type AND source_id = p_source_id;

  IF v_session.client_id <> v_client OR v_session.artisan_id <> v_artisan THEN
    RAISE EXCEPTION 'Safety session participant mismatch';
  END IF;

  RETURN jsonb_build_object('success', true, 'session_id', v_session.id,
    'status', v_session.status);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_physical_work_meeting_point(
  p_session_id uuid,
  p_meeting_point text,
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF length(btrim(coalesce(p_meeting_point, ''))) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'Enter a clear meeting point or landmark';
  END IF;
  IF (p_lat IS NULL) <> (p_lng IS NULL)
     OR (p_lat IS NOT NULL AND (p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180)) THEN
    RAISE EXCEPTION 'Invalid map coordinates';
  END IF;

  UPDATE public.physical_work_safety_sessions
  SET meeting_point = btrim(p_meeting_point), meeting_lat = p_lat, meeting_lng = p_lng,
      meeting_set_by = v_actor,
      client_confirmed_at = CASE WHEN client_id = v_actor THEN now() ELSE NULL END,
      artisan_confirmed_at = CASE WHEN artisan_id = v_actor THEN now() ELSE NULL END,
      client_sharing_enabled = false, artisan_sharing_enabled = false,
      client_lat = NULL, client_lng = NULL, client_location_updated_at = NULL,
      artisan_lat = NULL, artisan_lng = NULL, artisan_location_updated_at = NULL,
      status = 'meeting_pending', updated_at = now()
  WHERE id = p_session_id AND v_actor IN (client_id, artisan_id)
    AND status NOT IN ('completed', 'cancelled');
  IF NOT FOUND THEN RAISE EXCEPTION 'Session not found or no longer editable'; END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_physical_work_meeting(
  p_session_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_row public.physical_work_safety_sessions;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  UPDATE public.physical_work_safety_sessions
  SET client_confirmed_at = CASE WHEN client_id = v_actor THEN now() ELSE client_confirmed_at END,
      artisan_confirmed_at = CASE WHEN artisan_id = v_actor THEN now() ELSE artisan_confirmed_at END,
      updated_at = now()
  WHERE id = p_session_id AND v_actor IN (client_id, artisan_id)
    AND meeting_point IS NOT NULL AND status NOT IN ('completed', 'cancelled')
  RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Meeting point must be set before confirmation'; END IF;

  IF v_row.client_confirmed_at IS NOT NULL AND v_row.artisan_confirmed_at IS NOT NULL THEN
    UPDATE public.physical_work_safety_sessions
    SET status = 'ready', updated_at = now() WHERE id = p_session_id;
  END IF;
  RETURN jsonb_build_object('success', true,
    'status', CASE WHEN v_row.client_confirmed_at IS NOT NULL AND v_row.artisan_confirmed_at IS NOT NULL
      THEN 'ready' ELSE 'meeting_pending' END);
END;
$$;

-- Each participant opts in independently. Only the participant's latest
-- location is stored; no background tracking or location history is created.
CREATE OR REPLACE FUNCTION public.update_physical_work_location(
  p_session_id uuid,
  p_enabled boolean,
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_enabled AND (p_lat IS NULL OR p_lng IS NULL
      OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180) THEN
    RAISE EXCEPTION 'Valid coordinates are required to share location';
  END IF;

  UPDATE public.physical_work_safety_sessions
  SET client_sharing_enabled = CASE WHEN client_id = v_actor THEN p_enabled ELSE client_sharing_enabled END,
      artisan_sharing_enabled = CASE WHEN artisan_id = v_actor THEN p_enabled ELSE artisan_sharing_enabled END,
      client_lat = CASE WHEN client_id = v_actor AND p_enabled THEN p_lat WHEN client_id = v_actor THEN NULL ELSE client_lat END,
      client_lng = CASE WHEN client_id = v_actor AND p_enabled THEN p_lng WHEN client_id = v_actor THEN NULL ELSE client_lng END,
      client_location_updated_at = CASE WHEN client_id = v_actor AND p_enabled THEN now() WHEN client_id = v_actor THEN NULL ELSE client_location_updated_at END,
      artisan_lat = CASE WHEN artisan_id = v_actor AND p_enabled THEN p_lat WHEN artisan_id = v_actor THEN NULL ELSE artisan_lat END,
      artisan_lng = CASE WHEN artisan_id = v_actor AND p_enabled THEN p_lng WHEN artisan_id = v_actor THEN NULL ELSE artisan_lng END,
      artisan_location_updated_at = CASE WHEN artisan_id = v_actor AND p_enabled THEN now() WHEN artisan_id = v_actor THEN NULL ELSE artisan_location_updated_at END,
      updated_at = now()
  WHERE id = p_session_id AND v_actor IN (client_id, artisan_id)
    AND status = 'ready';
  IF NOT FOUND THEN RAISE EXCEPTION 'Both parties must confirm the meeting point before sharing'; END IF;
  RETURN jsonb_build_object('success', true, 'sharing_enabled', p_enabled);
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_physical_work_safety(
  p_session_id uuid,
  p_cancel boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  UPDATE public.physical_work_safety_sessions
  SET status = CASE WHEN p_cancel THEN 'cancelled' ELSE 'completed' END,
      client_sharing_enabled = false, artisan_sharing_enabled = false,
      client_lat = NULL, client_lng = NULL, client_location_updated_at = NULL,
      artisan_lat = NULL, artisan_lng = NULL, artisan_location_updated_at = NULL,
      updated_at = now()
  WHERE id = p_session_id AND v_actor IN (client_id, artisan_id)
    AND status NOT IN ('completed', 'cancelled');
  IF NOT FOUND THEN RAISE EXCEPTION 'Session not found or already closed'; END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.start_physical_work_safety(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_physical_work_meeting_point(uuid, text, double precision, double precision) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_physical_work_meeting(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_physical_work_location(uuid, boolean, double precision, double precision) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finish_physical_work_safety(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_physical_work_safety(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_physical_work_meeting_point(uuid, text, double precision, double precision) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_physical_work_meeting(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_physical_work_location(uuid, boolean, double precision, double precision) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finish_physical_work_safety(uuid, boolean) TO authenticated;

COMMIT;
