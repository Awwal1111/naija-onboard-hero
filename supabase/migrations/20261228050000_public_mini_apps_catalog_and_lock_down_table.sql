-- Public Mini Apps catalog with a strict, read-only data boundary.
-- Public visitors can discover approved external apps without querying the
-- private mini_apps table or seeing developer/admin/financial/webhook fields.

CREATE OR REPLACE VIEW public.public_mini_apps
WITH (security_barrier = true)
AS
SELECT
  id,
  app_name,
  app_description,
  app_icon_url,
  app_url,
  category,
  rating,
  review_count,
  sdk_app_id,
  status,
  is_featured,
  support_email,
  support_phone,
  created_at
FROM public.mini_apps
WHERE status = 'approved'
  AND COALESCE(is_internal, false) = false
  AND app_url NOT LIKE 'internal://%'
  AND COALESCE(sdk_app_id, '') NOT IN (
    'bills',
    'bank_deposit',
    'bank_withdrawal',
    'deposit_naira',
    'crypto_deposit',
    'metamask_deposit',
    'escrow',
    'nc_converter'
  );

-- The view is intentionally owner-rights (the PostgreSQL default), exposing
-- only the explicit allowlist above. Do not change it to security_invoker:
-- anonymous visitors must not receive access to the underlying table.
REVOKE ALL ON TABLE public.public_mini_apps FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_mini_apps TO anon, authenticated;

-- Remove every direct anonymous privilege, including the broad column-level
-- grants that can otherwise survive a table-level REVOKE.
REVOKE ALL PRIVILEGES ON TABLE public.mini_apps FROM PUBLIC, anon;
REVOKE ALL PRIVILEGES (
  id, developer_id, app_name, app_description, app_icon_url, app_url,
  category, status, admin_notes, sdk_app_id, is_featured, install_count,
  rating, review_count, created_at, updated_at, approved_at, approved_by,
  is_internal, internal_action, total_earnings, commission_rate,
  webhook_url, webhook_secret, support_email, support_phone
) ON TABLE public.mini_apps FROM PUBLIC, anon;

-- Authenticated clients retain table access only behind RLS. This supports
-- developers' own submissions and admin workflows; it does not grant access
-- to other developers' rows or allow developers to approve their own apps.
REVOKE ALL PRIVILEGES ON TABLE public.mini_apps FROM authenticated;
REVOKE ALL PRIVILEGES (
  id, developer_id, app_name, app_description, app_icon_url, app_url,
  category, status, admin_notes, sdk_app_id, is_featured, install_count,
  rating, review_count, created_at, updated_at, approved_at, approved_by,
  is_internal, internal_action, total_earnings, commission_rate,
  webhook_url, webhook_secret, support_email, support_phone
) ON TABLE public.mini_apps FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.mini_apps TO authenticated;

-- Approved apps are public only through the allowlisted view. Direct table
-- reads are limited to the owning developer and administrators.
DROP POLICY IF EXISTS "Anyone can view approved mini apps" ON public.mini_apps;
DROP POLICY IF EXISTS "Developers can view own mini apps" ON public.mini_apps;
CREATE POLICY "Developers can view own mini apps"
ON public.mini_apps
FOR SELECT
TO authenticated
USING (developer_id = (SELECT auth.uid()));

ALTER TABLE public.mini_apps ENABLE ROW LEVEL SECURITY;

COMMENT ON VIEW public.public_mini_apps IS
  'Allowlisted public catalog of approved external mini apps. Never add secrets, financial fields, or private developer/admin metadata.';
