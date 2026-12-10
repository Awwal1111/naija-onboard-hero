-- Prevent applications from being submitted to closed, expired, or unapproved jobs.
-- This database trigger is the authoritative guard; the UI message is only a convenience.

CREATE OR REPLACE FUNCTION public.prevent_application_to_unavailable_job()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_moderation_status text;
  v_deadline timestamptz;
BEGIN
  SELECT status, moderation_status, application_deadline
    INTO v_status, v_moderation_status, v_deadline
  FROM public.job_posts
  WHERE id = NEW.job_post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This job post no longer exists.';
  END IF;

  IF v_status IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'This job is no longer accepting applications.';
  END IF;

  IF v_moderation_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'This job is not yet approved for applications.';
  END IF;

  IF v_deadline IS NOT NULL AND v_deadline <= now() THEN
    RAISE EXCEPTION 'The application deadline for this job has passed.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_application_to_unavailable_job
  ON public.job_post_applications;

CREATE TRIGGER trg_prevent_application_to_unavailable_job
BEFORE INSERT ON public.job_post_applications
FOR EACH ROW
EXECUTE FUNCTION public.prevent_application_to_unavailable_job();
