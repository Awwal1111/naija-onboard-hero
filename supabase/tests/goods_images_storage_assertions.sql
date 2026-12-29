-- Dedicated goods image bucket and seller-folder isolation contract.
DO $$
DECLARE
  v_public boolean;
  v_limit bigint;
  v_types text[];
  v_policy text;
BEGIN
  SELECT public,file_size_limit,allowed_mime_types
  INTO v_public,v_limit,v_types
  FROM storage.buckets WHERE id='goods-images';

  IF NOT FOUND OR v_public IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'goods-images bucket must exist and be publicly readable';
  END IF;
  IF v_limit IS DISTINCT FROM 5242880 THEN
    RAISE EXCEPTION 'goods-images must enforce a 5 MiB upload limit';
  END IF;
  IF v_types IS DISTINCT FROM ARRAY['image/jpeg','image/png','image/webp','image/avif']::text[] THEN
    RAISE EXCEPTION 'goods-images must allow only approved raster image MIME types';
  END IF;

  SELECT qual INTO v_policy FROM pg_policies
  WHERE schemaname='storage' AND tablename='objects'
    AND policyname='goods_images_public_read' AND cmd='SELECT';
  IF v_policy IS NULL OR position('goods-images' IN v_policy)=0 THEN
    RAISE EXCEPTION 'Public read policy for goods images is missing';
  END IF;

  SELECT with_check INTO v_policy FROM pg_policies
  WHERE schemaname='storage' AND tablename='objects'
    AND policyname='goods_images_owner_insert' AND cmd='INSERT';
  IF v_policy IS NULL
     OR position('goods-images' IN v_policy)=0
     OR position('auth.uid()' IN v_policy)=0
     OR position('foldername' IN v_policy)=0 THEN
    RAISE EXCEPTION 'Goods image uploads are not restricted to the authenticated owner folder';
  END IF;

  SELECT qual INTO v_policy FROM pg_policies
  WHERE schemaname='storage' AND tablename='objects'
    AND policyname='goods_images_owner_delete' AND cmd='DELETE';
  IF v_policy IS NULL
     OR position('goods-images' IN v_policy)=0
     OR position('auth.uid()' IN v_policy)=0
     OR position('foldername' IN v_policy)=0 THEN
    RAISE EXCEPTION 'Goods image deletes are not restricted to the authenticated owner folder';
  END IF;

  IF has_table_privilege('anon','storage.objects','INSERT')
     OR has_table_privilege('anon','storage.objects','UPDATE')
     OR has_table_privilege('anon','storage.objects','DELETE') THEN
    RAISE EXCEPTION 'Anonymous users must not mutate goods image storage objects';
  END IF;
END;
$$;
