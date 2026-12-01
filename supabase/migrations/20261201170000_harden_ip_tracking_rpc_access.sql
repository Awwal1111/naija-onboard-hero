-- Remove client-controlled IP activity writes and public SECURITY DEFINER RPC access.
-- The previous browser implementation trusted an IP address supplied by the
-- client, so attackers could spoof or poison the IP tracking data.
-- Keep historical rows and the admin SELECT policy intact. A trusted server-side
-- IP enforcement endpoint can be introduced separately without trusting browser input.

DROP POLICY IF EXISTS "Anon can insert ip_tracking" ON public.ip_tracking;
DROP POLICY IF EXISTS "Service can insert ip_tracking" ON public.ip_tracking;

REVOKE INSERT ON TABLE public.ip_tracking FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.check_ip_signup_limit(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_ip_activity(text, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- These functions remain callable only by trusted backend code using service_role.
GRANT EXECUTE ON FUNCTION public.check_ip_signup_limit(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.log_ip_activity(text, uuid, text, text) TO service_role;
