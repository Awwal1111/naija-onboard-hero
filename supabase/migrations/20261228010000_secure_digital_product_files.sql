-- Secure digital product delivery.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'digital-product-files', 'digital-product-files', false, 52428800,
  ARRAY[
    'application/pdf','application/zip','application/x-zip-compressed',
    'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain','audio/mpeg','audio/mp4','video/mp4','image/png','image/jpeg','image/webp',
    'application/octet-stream'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE TABLE IF NOT EXISTS public.digital_product_files (
  product_id uuid PRIMARY KEY REFERENCES public.digital_products(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket_id text NOT NULL DEFAULT 'digital-product-files',
  object_path text UNIQUE,
  file_name text NOT NULL,
  mime_type text,
  size_bytes bigint,
  legacy_external_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT digital_product_files_delivery_check
    CHECK (object_path IS NOT NULL OR legacy_external_url IS NOT NULL)
);
ALTER TABLE public.digital_product_files ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Product owners can view their private file metadata" ON public.digital_product_files;
CREATE POLICY "Product owners can view their private file metadata"
ON public.digital_product_files FOR SELECT TO authenticated
USING (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Product owners can add their private file metadata" ON public.digital_product_files;
CREATE POLICY "Product owners can add their private file metadata"
ON public.digital_product_files FOR INSERT TO authenticated
WITH CHECK (
  owner_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.digital_products p
    WHERE p.id = product_id AND p.user_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "Product owners can remove their private file metadata" ON public.digital_product_files;
CREATE POLICY "Product owners can remove their private file metadata"
ON public.digital_product_files FOR DELETE TO authenticated
USING (owner_id = (SELECT auth.uid()));

REVOKE ALL ON public.digital_product_files FROM anon;
GRANT SELECT, INSERT, DELETE ON public.digital_product_files TO authenticated;
GRANT ALL ON public.digital_product_files TO service_role;

DROP POLICY IF EXISTS "Sellers upload product files to their own folder" ON storage.objects;
CREATE POLICY "Sellers upload product files to their own folder"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'digital-product-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "Sellers view product files in their own folder" ON storage.objects;
CREATE POLICY "Sellers view product files in their own folder"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'digital-product-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "Sellers delete product files in their own folder" ON storage.objects;
CREATE POLICY "Sellers delete product files in their own folder"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'digital-product-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

-- Keep existing buyer downloads working during rollout. These external links
-- are not revocable; new sales are blocked until the seller uploads privately.
INSERT INTO public.digital_product_files (
  product_id, owner_id, bucket_id, file_name, legacy_external_url
)
SELECT p.id, p.user_id, 'digital-product-files',
       COALESCE(NULLIF(p.file_format, ''), 'product') || '-download',
       p.file_url
FROM public.digital_products p
WHERE NULLIF(BTRIM(p.file_url), '') IS NOT NULL
ON CONFLICT (product_id) DO NOTHING;

-- Prevent PostgREST users from selecting the legacy URL column.
REVOKE SELECT ON TABLE public.digital_products FROM anon, authenticated;
GRANT SELECT (
  id, user_id, title, description, category, price, preview_url, download_count,
  status, created_at, updated_at, average_rating, review_count, is_verified,
  detailed_description, features, requirements, compatibility, version,
  license_type, file_size, file_format, demo_url, update_history, refund_policy,
  support_included, instant_download, is_demo
) ON TABLE public.digital_products TO anon, authenticated;

-- Require private files for all new purchases; old purchases are unaffected.
CREATE OR REPLACE FUNCTION public.require_private_digital_product_file()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.digital_product_files f
    WHERE f.product_id = NEW.product_id
      AND f.object_path IS NOT NULL
      AND f.bucket_id = 'digital-product-files'
  ) THEN
    RAISE EXCEPTION 'This product needs a private file upload before it can be purchased. Please contact the seller.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS require_private_digital_product_file ON public.digital_product_purchases;
CREATE TRIGGER require_private_digital_product_file
BEFORE INSERT ON public.digital_product_purchases
FOR EACH ROW EXECUTE FUNCTION public.require_private_digital_product_file();
REVOKE ALL ON FUNCTION public.require_private_digital_product_file() FROM PUBLIC, anon, authenticated;
