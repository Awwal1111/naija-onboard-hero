-- Offline retry support for participant-initiated, one-time location sharing.
-- Device capture time is retained separately from server receipt time.
BEGIN;

ALTER TABLE public.physical_work_safety_sessions
  ADD COLUMN IF NOT EXISTS client_location_accuracy_m double precision,
  ADD COLUMN IF NOT EXISTS artisan_location_accuracy_m double precision,
  ADD COLUMN IF NOT EXISTS client_location_captured_at timestamptz,
  ADD COLUMN IF NOT EXISTS artisan_location_captured_at timestamptz;

-- Existing completion/session-close RPCs predate these metadata columns.
-- Clear the new metadata whenever a participant's sharing is disabled.
CREATE OR REPLACE FUNCTION public.clear_disabled_physical_location_metadata()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'ready' THEN
    NEW.client_sharing_enabled := false;
    NEW.artisan_sharing_enabled := false;
    NEW.client_lat := NULL;
    NEW.client_lng := NULL;
    NEW.client_location_updated_at := NULL;
    NEW.artisan_lat := NULL;
    NEW.artisan_lng := NULL;
    NEW.artisan_location_updated_at := NULL;
  END IF;
  IF NEW.client_work_completed_at IS NOT NULL THEN
    NEW.client_sharing_enabled := false;
  END IF;
  IF NEW.artisan_work_completed_at IS NOT NULL THEN
    NEW.artisan_sharing_enabled := false;
  END IF;
  IF NOT NEW.client_sharing_enabled THEN
    NEW.client_location_accuracy_m := NULL;
    NEW.client_location_captured_at := NULL;
  END IF;
  IF NOT NEW.artisan_sharing_enabled THEN
    NEW.artisan_location_accuracy_m := NULL;
    NEW.artisan_location_captured_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clear_disabled_physical_location_metadata
  ON public.physical_work_safety_sessions;
CREATE TRIGGER clear_disabled_physical_location_metadata
  BEFORE INSERT OR UPDATE ON public.physical_work_safety_sessions
  FOR EACH ROW EXECUTE FUNCTION public.clear_disabled_physical_location_metadata();

-- Replace the older four-argument RPC so callers cannot bypass freshness checks.
DROP FUNCTION IF EXISTS public.update_physical_work_location(uuid, boolean, double precision, double precision);

CREATE FUNCTION public.update_physical_work_location(
  p_session_id uuid,
  p_enabled boolean,
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL,
  p_accuracy_m double precision DEFAULT NULL,
  p_captured_at timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_capture timestamptz := p_captured_at;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;

  IF p_enabled AND (
    p_lat IS NULL OR p_lng IS NULL
    OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180
    OR p_accuracy_m IS NULL OR p_accuracy_m <= 0 OR p_accuracy_m > 100000
    OR p_captured_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Valid coordinates and GPS accuracy are required';
  END IF;

  IF p_enabled AND (v_capture > now() + interval '30 seconds'
      OR v_capture < now() - interval '5 minutes') THEN
    RAISE EXCEPTION 'This location fix is too old. Please request a fresh location.';
  END IF;

  UPDATE public.physical_work_safety_sessions
  SET client_sharing_enabled = CASE WHEN client_id = v_actor THEN p_enabled ELSE client_sharing_enabled END,
      artisan_sharing_enabled = CASE WHEN artisan_id = v_actor THEN p_enabled ELSE artisan_sharing_enabled END,
      client_lat = CASE WHEN client_id = v_actor AND p_enabled THEN p_lat WHEN client_id = v_actor THEN NULL ELSE client_lat END,
      client_lng = CASE WHEN client_id = v_actor AND p_enabled THEN p_lng WHEN client_id = v_actor THEN NULL ELSE client_lng END,
      client_location_accuracy_m = CASE WHEN client_id = v_actor AND p_enabled THEN p_accuracy_m WHEN client_id = v_actor THEN NULL ELSE client_location_accuracy_m END,
      client_location_captured_at = CASE WHEN client_id = v_actor AND p_enabled THEN v_capture WHEN client_id = v_actor THEN NULL ELSE client_location_captured_at END,
      client_location_updated_at = CASE WHEN client_id = v_actor AND p_enabled THEN now() WHEN client_id = v_actor THEN NULL ELSE client_location_updated_at END,
      artisan_lat = CASE WHEN artisan_id = v_actor AND p_enabled THEN p_lat WHEN artisan_id = v_actor THEN NULL ELSE artisan_lat END,
      artisan_lng = CASE WHEN artisan_id = v_actor AND p_enabled THEN p_lng WHEN artisan_id = v_actor THEN NULL ELSE artisan_lng END,
      artisan_location_accuracy_m = CASE WHEN artisan_id = v_actor AND p_enabled THEN p_accuracy_m WHEN artisan_id = v_actor THEN NULL ELSE artisan_location_accuracy_m END,
      artisan_location_captured_at = CASE WHEN artisan_id = v_actor AND p_enabled THEN v_capture WHEN artisan_id = v_actor THEN NULL ELSE artisan_location_captured_at END,
      artisan_location_updated_at = CASE WHEN artisan_id = v_actor AND p_enabled THEN now() WHEN artisan_id = v_actor THEN NULL ELSE artisan_location_updated_at END,
      updated_at = now()
  WHERE id = p_session_id
    AND v_actor IN (client_id, artisan_id)
    AND status = 'ready'
    AND CASE WHEN client_id = v_actor THEN client_work_completed_at
             ELSE artisan_work_completed_at END IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active participant confirmation is required before sharing';
  END IF;

  RETURN jsonb_build_object('success', true, 'sharing_enabled', p_enabled);
END;
$$;

REVOKE ALL ON FUNCTION public.update_physical_work_location(uuid, boolean, double precision, double precision, double precision, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_physical_work_location(uuid, boolean, double precision, double precision, double precision, timestamptz) TO authenticated;

COMMIT;
