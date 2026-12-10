-- Shared, server-enforced AI request allowance across every NaijaLancers AI entry point.
-- Free: 3 requests per rolling 24 hours. Active Premium: 30 requests per rolling 24 hours.

CREATE TABLE IF NOT EXISTS public.ai_request_usage (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_request_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_request_usage FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_ai_request()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  _uid UUID := auth.uid();
  _premium BOOLEAN := false;
  _limit INTEGER;
  _count INTEGER;
  _window_started_at TIMESTAMPTZ;
  _allowed BOOLEAN := false;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT COALESCE(p.is_premium, false)
      AND (p.premium_expires_at IS NULL OR p.premium_expires_at > now())
    INTO _premium
    FROM public.profiles p
   WHERE p.user_id = _uid;

  _premium := COALESCE(_premium, false);
  _limit := CASE WHEN _premium THEN 30 ELSE 3 END;

  INSERT INTO public.ai_request_usage (user_id, request_count, window_started_at, updated_at)
  VALUES (_uid, 1, now(), now())
  ON CONFLICT (user_id) DO UPDATE
     SET request_count = CASE
           WHEN public.ai_request_usage.window_started_at <= now() - interval '24 hours' THEN 1
           ELSE public.ai_request_usage.request_count + 1
         END,
         window_started_at = CASE
           WHEN public.ai_request_usage.window_started_at <= now() - interval '24 hours' THEN now()
           ELSE public.ai_request_usage.window_started_at
         END,
         updated_at = now()
   WHERE public.ai_request_usage.window_started_at <= now() - interval '24 hours'
      OR public.ai_request_usage.request_count < _limit
  RETURNING request_count, window_started_at
       INTO _count, _window_started_at;

  IF FOUND THEN
    _allowed := true;
  ELSE
    SELECT request_count, window_started_at
      INTO _count, _window_started_at
      FROM public.ai_request_usage
     WHERE user_id = _uid;
  END IF;

  RETURN jsonb_build_object(
    'allowed', _allowed,
    'count', COALESCE(_count, 0),
    'limit', _limit,
    'is_premium', _premium,
    'reset_at', COALESCE(_window_started_at, now()) + interval '24 hours'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_request() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_request() TO authenticated;
