-- Trigger-only SECURITY DEFINER functions must not be directly callable through PostgREST.
REVOKE ALL ON FUNCTION public.update_verification_level() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_physical_work_trusted_contact_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_application_to_unavailable_job() FROM PUBLIC, anon, authenticated;
