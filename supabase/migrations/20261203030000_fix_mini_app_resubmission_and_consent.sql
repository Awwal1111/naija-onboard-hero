-- Allow developers to correct rejected submissions and resubmit them.
-- Updates always return the app to pending; developers cannot approve their own apps.
DROP POLICY IF EXISTS "Developers can update own pending mini apps" ON public.mini_apps;
DROP POLICY IF EXISTS "Developers can update own pending or rejected mini apps" ON public.mini_apps;
CREATE POLICY "Developers can update own pending or rejected mini apps"
ON public.mini_apps FOR UPDATE TO authenticated
USING (
  developer_id = (select auth.uid())
  AND status IN ('pending', 'rejected')
  AND COALESCE(is_internal, false) = false
)
WITH CHECK (
  developer_id = (select auth.uid())
  AND status = 'pending'
  AND COALESCE(is_internal, false) = false
  AND app_url LIKE 'https://%'
);

-- Reassert the per-user/per-app consent table contract and access policy.
CREATE TABLE IF NOT EXISTS public.mini_app_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mini_app_id uuid NOT NULL REFERENCES public.mini_apps(id) ON DELETE CASCADE,
  identity_access boolean NOT NULL DEFAULT false,
  transaction_access boolean NOT NULL DEFAULT false,
  consented_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mini_app_consents_user_app_unique UNIQUE (user_id, mini_app_id)
);

ALTER TABLE public.mini_app_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mini_app_consents FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.mini_app_consents TO authenticated;
DROP POLICY IF EXISTS "Users manage their own mini app consent" ON public.mini_app_consents;
CREATE POLICY "Users manage their own mini app consent"
ON public.mini_app_consents FOR ALL TO authenticated
USING (user_id = (select auth.uid()))
WITH CHECK (user_id = (select auth.uid()));
