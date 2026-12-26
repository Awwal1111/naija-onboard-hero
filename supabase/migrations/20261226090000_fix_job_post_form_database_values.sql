-- Keep the job-posting form values and database constraints in sync.
-- Preserve legacy values already accepted by the database so existing records and
-- any older clients continue to work.

ALTER TABLE public.job_posts
  DROP CONSTRAINT IF EXISTS job_posts_job_type_check;

ALTER TABLE public.job_posts
  ADD CONSTRAINT job_posts_job_type_check
  CHECK (
    job_type IN (
      'remote',
      'onsite',
      'hybrid',
      'contract',
      'freelance',
      'full-time',
      'part-time',
      'one-time'
    )
  );

ALTER TABLE public.job_posts
  DROP CONSTRAINT IF EXISTS job_posts_experience_level_check;

ALTER TABLE public.job_posts
  ADD CONSTRAINT job_posts_experience_level_check
  CHECK (
    experience_level IN (
      'any',
      'entry',
      'intermediate',
      'senior',
      'expert',
      -- Retain historical values for compatibility with existing clients/data.
      'mid',
      'lead',
      'executive'
    )
  );
