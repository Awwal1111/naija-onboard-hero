-- Dedicated public product images with seller-owned upload paths.
-- Public read is required for approved marketplace listing thumbnails.
-- Upload/update/delete are limited to the authenticated seller's own folder.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'goods-images',
  'goods-images',
  true,
  5242880,
  ARRAY['image/jpeg','image/png','image/webp','image/avif']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS goods_images_public_read ON storage.objects;
CREATE POLICY goods_images_public_read
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'goods-images');

DROP POLICY IF EXISTS goods_images_owner_insert ON storage.objects;
CREATE POLICY goods_images_owner_insert
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'goods-images'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS goods_images_owner_update ON storage.objects;
CREATE POLICY goods_images_owner_update
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'goods-images'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'goods-images'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS goods_images_owner_delete ON storage.objects;
CREATE POLICY goods_images_owner_delete
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'goods-images'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

COMMIT;
