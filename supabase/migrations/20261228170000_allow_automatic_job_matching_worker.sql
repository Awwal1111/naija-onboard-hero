-- Allow the automatic job-matching worker through the existing Vault-backed
-- internal invocation helper. Without this allowlist entry, the scheduled call
-- created by the matching migration is rejected as an unsupported function.

create or replace function util.invoke_internal_function(p_function_name text)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'util', 'vault', 'net', 'pg_temp'
as $function$
declare
  v_token text;
  v_anon_key text;
  v_request_id bigint;
begin
  if p_function_name not in (
    'send-weekly-digest',
    'send-daily-email-digest',
    'engage-inactive-users',
    'developer-webhook',
    'send-matched-job-alerts',
    'daily-telegram-reminders',
    'telegram-daily-digest',
    'telegram-weekly-summary',
    'match-users-and-jobs'
  ) then
    raise exception 'Unsupported internal function';
  end if;

  select decrypted_secret into v_token
  from vault.decrypted_secrets
  where name = 'naijalancers_internal_function_token'
  limit 1;

  if v_token is null or length(v_token) < 32 then
    raise warning 'Internal Edge Function token is missing; skipping %', p_function_name;
    return null;
  end if;

  select decrypted_secret into v_anon_key
  from vault.decrypted_secrets
  where name = 'naijalancers_internal_apikey'
  limit 1;

  if v_anon_key is null then
    raise warning 'Internal API key is missing; skipping %', p_function_name;
    return null;
  end if;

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
  return v_request_id;
end;
$function$;
