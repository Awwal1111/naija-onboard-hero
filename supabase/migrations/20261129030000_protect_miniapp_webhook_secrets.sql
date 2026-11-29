-- Keep mini-app webhook signing secrets out of the publicly readable
-- mini_apps table. Only trusted Edge Functions may access this table.
CREATE TABLE IF NOT EXISTS public.mini_app_webhook_secrets (
  app_id uuid PRIMARY KEY REFERENCES public.mini_apps(id) ON DELETE CASCADE,
  secret text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mini_app_webhook_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mini_app_webhook_secrets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.mini_app_webhook_secrets TO service_role;

-- Preserve existing developer secrets before removing the exposed column.
INSERT INTO public.mini_app_webhook_secrets (app_id, secret)
SELECT id, webhook_secret
FROM public.mini_apps
WHERE webhook_secret IS NOT NULL AND webhook_secret <> ''
ON CONFLICT (app_id) DO NOTHING;

ALTER TABLE public.mini_apps DROP COLUMN IF EXISTS webhook_secret;
