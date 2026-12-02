-- Mini-app user consent and developer support contact details.
ALTER TABLE public.mini_apps
  ADD COLUMN IF NOT EXISTS support_email text,
  ADD COLUMN IF NOT EXISTS support_phone text;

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
  UNIQUE (user_id, mini_app_id)
);

ALTER TABLE public.mini_app_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mini_app_consents FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.mini_app_consents TO authenticated;
GRANT ALL ON TABLE public.mini_app_consents TO service_role;

DROP POLICY IF EXISTS "Users manage their own mini app consent" ON public.mini_app_consents;
CREATE POLICY "Users manage their own mini app consent"
ON public.mini_app_consents FOR ALL TO authenticated
USING (user_id = (select auth.uid()))
WITH CHECK (user_id = (select auth.uid()));

CREATE INDEX IF NOT EXISTS mini_app_consents_app_idx
  ON public.mini_app_consents(mini_app_id, user_id);

-- Platform fees continue to accrue to admin_wallet id=1, the NaijaLancers
-- platform commission wallet. Developer proceeds are credited only to the
-- developer's withdrawable balance by process_mini_app_payment.
INSERT INTO public.admin_wallet (id, balance)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;
