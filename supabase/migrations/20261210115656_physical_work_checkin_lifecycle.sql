-- Physical-work check-in lifecycle.
-- This records participant-initiated check-ins and completion. It deliberately
-- does not send alerts, run background monitoring, or contact trusted people.
BEGIN;

ALTER TABLE public.physical_work_safety_sessions
  ADD COLUMN IF NOT EXISTS client_next_checkin_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_last_checkin_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_work_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS artisan_next_checkin_at timestamptz,
  ADD COLUMN IF NOT EXISTS artisan_last_checkin_at timestamptz,
  ADD COLUMN IF NOT EXISTS artisan_work_completed_at timestamptz;

-- A restarted session must not inherit an old deadline or completion flag.
CREATE OR REPLACE FUNCTION public.reset_physical_work_checkins_on_restart()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.status IN ('completed', 'cancelled') AND NEW.status = 'meeting_pending' THEN
    NEW.client_next_checkin_at := NULL;
    NEW.client_last_checkin_at := NULL;
    NEW.client_work_completed_at := NULL;
    NEW.artisan_next_checkin_at := NULL;
    NEW.artisan_last_checkin_at := NULL;
    NEW.artisan_work_completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reset_physical_work_checkins_on_restart
  ON public.physical_work_safety_sessions;
CREATE TRIGGER reset_physical_work_checkins_on_restart
  BEFORE UPDATE OF status ON public.physical_work_safety_sessions
  FOR EACH ROW EXECUTE FUNCTION public.reset_physical_work_checkins_on_restart();

-- A participant sets their own next check-in, records that they are safe, or
-- marks their own work complete. A deadline is a reminder marker only: no
-- background process or third party is notified when it passes.
CREATE OR REPLACE FUNCTION public.record_physical_work_checkin(
  p_session_id uuid,
  p_next_checkin_at timestamptz DEFAULT NULL,
  p_work_completed boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_row public.physical_work_safety_sessions;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;

  IF p_next_checkin_at IS NOT NULL AND
     (p_next_checkin_at < now() + interval '5 minutes'
      OR p_next_checkin_at > now() + interval '24 hours') THEN
    RAISE EXCEPTION 'Choose a check-in time between 5 minutes and 24 hours from now';
  END IF;

  UPDATE public.physical_work_safety_sessions
  SET client_last_checkin_at = CASE WHEN client_id = v_actor AND NOT p_work_completed THEN now() ELSE client_last_checkin_at END,
      artisan_last_checkin_at = CASE WHEN artisan_id = v_actor AND NOT p_work_completed THEN now() ELSE artisan_last_checkin_at END,
      client_next_checkin_at = CASE WHEN client_id = v_actor THEN CASE WHEN p_work_completed THEN NULL ELSE p_next_checkin_at END ELSE client_next_checkin_at END,
      artisan_next_checkin_at = CASE WHEN artisan_id = v_actor THEN CASE WHEN p_work_completed THEN NULL ELSE p_next_checkin_at END ELSE artisan_next_checkin_at END,
      client_work_completed_at = CASE WHEN client_id = v_actor AND p_work_completed THEN now() ELSE client_work_completed_at END,
      artisan_work_completed_at = CASE WHEN artisan_id = v_actor AND p_work_completed THEN now() ELSE artisan_work_completed_at END,
      client_sharing_enabled = CASE WHEN client_id = v_actor AND p_work_completed THEN false ELSE client_sharing_enabled END,
      artisan_sharing_enabled = CASE WHEN artisan_id = v_actor AND p_work_completed THEN false ELSE artisan_sharing_enabled END,
      client_lat = CASE WHEN client_id = v_actor AND p_work_completed THEN NULL ELSE client_lat END,
      client_lng = CASE WHEN client_id = v_actor AND p_work_completed THEN NULL ELSE client_lng END,
      client_location_updated_at = CASE WHEN client_id = v_actor AND p_work_completed THEN NULL ELSE client_location_updated_at END,
      artisan_lat = CASE WHEN artisan_id = v_actor AND p_work_completed THEN NULL ELSE artisan_lat END,
      artisan_lng = CASE WHEN artisan_id = v_actor AND p_work_completed THEN NULL ELSE artisan_lng END,
      artisan_location_updated_at = CASE WHEN artisan_id = v_actor AND p_work_completed THEN NULL ELSE artisan_location_updated_at END,
      updated_at = now()
  WHERE id = p_session_id
    AND v_actor IN (client_id, artisan_id)
    AND status = 'ready'
    AND CASE WHEN client_id = v_actor THEN client_work_completed_at
             ELSE artisan_work_completed_at END IS NULL
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active safety session not found, or you have already marked your work complete';
  END IF;

  IF v_row.client_work_completed_at IS NOT NULL
     AND v_row.artisan_work_completed_at IS NOT NULL THEN
    UPDATE public.physical_work_safety_sessions
    SET status = 'completed',
        client_sharing_enabled = false, artisan_sharing_enabled = false,
        client_lat = NULL, client_lng = NULL, client_location_updated_at = NULL,
        artisan_lat = NULL, artisan_lng = NULL, artisan_location_updated_at = NULL,
        client_next_checkin_at = NULL, artisan_next_checkin_at = NULL,
        updated_at = now()
    WHERE id = p_session_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'work_completed', p_work_completed,
    'session_completed', (v_row.client_work_completed_at IS NOT NULL AND v_row.artisan_work_completed_at IS NOT NULL)
  );
END;
$$;


-- Once both participants have confirmed the meeting point, it is locked.
-- A participant who has marked their work complete cannot reopen or alter it.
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
    AND status = 'meeting_pending'
    AND client_work_completed_at IS NULL AND artisan_work_completed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Meeting point can only be changed before both parties confirm'; END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- Do not permit a completed participant to resume location sharing by calling
-- the RPC directly after the UI has hidden the control.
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
    AND status = 'ready'
    AND CASE WHEN client_id = v_actor THEN client_work_completed_at
             ELSE artisan_work_completed_at END IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active participant confirmation is required before sharing'; END IF;
  RETURN jsonb_build_object('success', true, 'sharing_enabled', p_enabled);
END;
$$;

REVOKE ALL ON FUNCTION public.record_physical_work_checkin(uuid, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_physical_work_checkin(uuid, timestamptz, boolean) TO authenticated;

COMMIT;
