-- Repair automatic signup welcome delivery without weakening Edge Function auth.
-- The profile trigger uses the Vault-backed internal token already established
-- for trusted database-to-Edge-Function calls. No service-role key is exposed.

CREATE OR REPLACE FUNCTION public.send_welcome_on_profile_create()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net, pg_temp
AS $$
DECLARE
  v_internal_token text;
  v_anon_key text;
BEGIN
  SELECT decrypted_secret
    INTO v_internal_token
  FROM vault.decrypted_secrets
  WHERE name = 'naijalancers_internal_function_token'
  LIMIT 1;

  SELECT decrypted_secret
    INTO v_anon_key
  FROM vault.decrypted_secrets
  WHERE name = 'naijalancers_internal_apikey'
  LIMIT 1;

  IF v_internal_token IS NULL OR length(v_internal_token) < 32
     OR v_anon_key IS NULL THEN
    RAISE WARNING 'Signup welcome notification skipped: internal Edge Function credentials are unavailable';
    RETURN NEW;
  END IF;

  -- This creates the in-app notification and requests the welcome email.
  -- send-notification validates the Vault token using verify_internal_function_token.
  PERFORM net.http_post(
    url := 'https://jxybqmquymxkvxxpiuhv.supabase.co/functions/v1/send-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'x-internal-function-token', v_internal_token
    ),
    body := jsonb_build_object(
      'userId', NEW.user_id::text,
      'type', 'welcome',
      'title', 'Welcome to NaijaLancers! 🎉',
      'message', 'Welcome to NaijaLancers, ' || COALESCE(NULLIF(NEW.full_name, ''), 'there') || '! Start exploring opportunities.',
      'sendEmail', true,
      'emailTemplate', 'welcome',
      'metadata', jsonb_build_object('signupBonus', 500)
    ),
    timeout_milliseconds := 10000
  );

  -- Telegram is deliberately not called here: that endpoint requires a real
  -- user's JWT and cannot be invoked with an empty body from a profile trigger.
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- A notification outage must never roll back account/profile creation.
    RAISE WARNING 'Signup welcome dispatch failed for user %: %', NEW.user_id, SQLERRM;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.send_welcome_on_profile_create() IS
  'Dispatches the signup in-app welcome notification and email through the Vault-authenticated send-notification Edge Function.';
