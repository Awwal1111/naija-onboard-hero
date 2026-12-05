-- Personalized job alerts for opted-in freelancers who have been inactive for 7+ days.
-- Delivery history prevents the same user/job pair from being emailed more than once.

CREATE TABLE IF NOT EXISTS public.job_match_email_deliveries (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.job_posts(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS public.job_match_email_runs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_match_email_deliveries_sent_at
  ON public.job_match_email_deliveries (sent_at DESC);

ALTER TABLE public.job_match_email_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_match_email_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.job_match_email_deliveries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.job_match_email_runs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.job_match_email_deliveries TO service_role;
GRANT ALL ON TABLE public.job_match_email_runs TO service_role;

-- Permit the existing Vault-authenticated cron dispatcher to invoke this new function.
CREATE OR REPLACE FUNCTION util.invoke_internal_function(p_function_name text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, util, vault, net, pg_temp
AS $func$
DECLARE
  v_token text;
  v_anon_key text;
  v_request_id bigint;
BEGIN
  IF p_function_name NOT IN (
    'send-weekly-digest',
    'send-daily-email-digest',
    'engage-inactive-users',
    'developer-webhook',
    'send-matched-job-alerts'
  ) THEN
    RAISE EXCEPTION 'Unsupported internal function';
  END IF;

  SELECT decrypted_secret INTO v_token
  FROM vault.decrypted_secrets
  WHERE name = 'naijalancers_internal_function_token'
  LIMIT 1;

  IF v_token IS NULL OR length(v_token) < 32 THEN
    RAISE WARNING 'Internal Edge Function token is missing; skipping %', p_function_name;
    RETURN NULL;
  END IF;

  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets
  WHERE name = 'naijalancers_internal_apikey'
  LIMIT 1;

  IF v_anon_key IS NULL THEN
    RAISE WARNING 'Internal API key is missing; skipping %', p_function_name;
    RETURN NULL;
  END IF;

  v_request_id := net.http_post(
    url := 'https://jxybqmquymxkvxxpiuhv.supabase.co/functions/v1/' || p_function_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'x-internal-function-token', v_token
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  RETURN v_request_id;
END;
$func$;

REVOKE ALL ON FUNCTION util.invoke_internal_function(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION util.invoke_internal_function(text) TO service_role;

-- Run at 08:00 West Africa Time (07:00 UTC), independently of the general digest.
DO $do$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'matched-job-alerts'
  LIMIT 1;

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'matched-job-alerts',
    '0 7 * * *',
    $job$SELECT util.invoke_internal_function('send-matched-job-alerts');$job$
  );
END;
$do$;
