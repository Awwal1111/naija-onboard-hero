-- Private server-side cache and atomic quotas for the Geoapify geocoding proxy.
-- No user-facing role can read or write these tables.
BEGIN;

CREATE TABLE IF NOT EXISTS public.geocode_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_geocode_cache_expires_at
  ON public.geocode_cache (expires_at);

ALTER TABLE public.geocode_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.geocode_cache FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.geocode_cache TO service_role;

CREATE TABLE IF NOT EXISTS public.geocode_usage (
  bucket_key text NOT NULL,
  bucket_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  PRIMARY KEY (bucket_key, bucket_start)
);
CREATE INDEX IF NOT EXISTS idx_geocode_usage_bucket_start
  ON public.geocode_usage (bucket_start);

ALTER TABLE public.geocode_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.geocode_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.geocode_usage TO service_role;

-- SECURITY INVOKER: only the service_role can execute this function, and it
-- can update the quota table through its explicit table grant.
CREATE OR REPLACE FUNCTION public.consume_geocode_quota(
  p_bucket_key text,
  p_window_seconds integer,
  p_limit integer
)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_bucket_start timestamptz;
  v_count integer;
BEGIN
  IF p_bucket_key IS NULL OR length(p_bucket_key) < 1 OR length(p_bucket_key) > 160
     OR p_window_seconds < 1 OR p_window_seconds > 86400
     OR p_limit < 1 OR p_limit > 10000 THEN
    RAISE EXCEPTION 'Invalid geocode quota parameters';
  END IF;

  v_bucket_start := to_timestamp(
    floor(extract(epoch FROM clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  INSERT INTO public.geocode_usage (bucket_key, bucket_start, request_count)
  VALUES (p_bucket_key, v_bucket_start, 1)
  ON CONFLICT (bucket_key, bucket_start)
  DO UPDATE SET request_count = public.geocode_usage.request_count + 1
  RETURNING request_count INTO v_count;

  -- Opportunistic housekeeping once per minute, without a separate paid scheduler.
  IF p_bucket_key = 'global:second'
     AND mod(floor(extract(epoch FROM clock_timestamp()))::bigint, 60) = 0 THEN
    DELETE FROM public.geocode_usage
      WHERE bucket_start < clock_timestamp() - interval '2 days';
    DELETE FROM public.geocode_cache
      WHERE expires_at < clock_timestamp() - interval '7 days';
  END IF;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_geocode_quota(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_geocode_quota(text, integer, integer)
  TO service_role;

COMMIT;
