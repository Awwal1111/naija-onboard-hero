-- Universal listing locations for jobs and gigs.
-- Coordinates belong to the listing/work area, never to live safety-sharing sessions.
BEGIN;
ALTER TABLE public.job_posts
  ADD COLUMN IF NOT EXISTS location_country_code text,
  ADD COLUMN IF NOT EXISTS location_country text,
  ADD COLUMN IF NOT EXISTS location_region text,
  ADD COLUMN IF NOT EXISTS location_city text,
  ADD COLUMN IF NOT EXISTS location_locality text,
  ADD COLUMN IF NOT EXISTS location_latitude double precision,
  ADD COLUMN IF NOT EXISTS location_longitude double precision,
  ADD COLUMN IF NOT EXISTS location_source text,
  ADD COLUMN IF NOT EXISTS location_attribution jsonb;
ALTER TABLE public.jobs_services
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS location_country_code text,
  ADD COLUMN IF NOT EXISTS location_country text,
  ADD COLUMN IF NOT EXISTS location_region text,
  ADD COLUMN IF NOT EXISTS location_city text,
  ADD COLUMN IF NOT EXISTS location_locality text,
  ADD COLUMN IF NOT EXISTS location_latitude double precision,
  ADD COLUMN IF NOT EXISTS location_longitude double precision,
  ADD COLUMN IF NOT EXISTS location_source text,
  ADD COLUMN IF NOT EXISTS location_attribution jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_posts_listing_coordinates_valid') THEN
    ALTER TABLE public.job_posts ADD CONSTRAINT job_posts_listing_coordinates_valid
      CHECK ((location_latitude IS NULL AND location_longitude IS NULL) OR
        (location_latitude BETWEEN -90 AND 90 AND location_longitude BETWEEN -180 AND 180));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_services_listing_coordinates_valid') THEN
    ALTER TABLE public.jobs_services ADD CONSTRAINT jobs_services_listing_coordinates_valid
      CHECK ((location_latitude IS NULL AND location_longitude IS NULL) OR
        (location_latitude BETWEEN -90 AND 90 AND location_longitude BETWEEN -180 AND 180));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_posts_listing_location_source_valid') THEN
    ALTER TABLE public.job_posts ADD CONSTRAINT job_posts_listing_location_source_valid
      CHECK (location_source IS NULL OR location_source IN ('gps', 'search', 'manual', 'legacy'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_services_listing_location_source_valid') THEN
    ALTER TABLE public.jobs_services ADD CONSTRAINT jobs_services_listing_location_source_valid
      CHECK (location_source IS NULL OR location_source IN ('gps', 'search', 'manual', 'legacy'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_job_posts_listing_location_hierarchy
  ON public.job_posts (location_country_code, location_region, location_city)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_jobs_services_listing_location_hierarchy
  ON public.jobs_services (location_country_code, location_region, location_city)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_job_posts_listing_coordinates
  ON public.job_posts (location_latitude, location_longitude)
  WHERE location_latitude IS NOT NULL AND location_longitude IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_jobs_services_listing_coordinates
  ON public.jobs_services (location_latitude, location_longitude)
  WHERE location_latitude IS NOT NULL AND location_longitude IS NOT NULL;
COMMIT;