-- Persist the payment arrangement chosen by the job poster.
-- Existing jobs default to fixed-price to preserve historical behaviour.
ALTER TABLE public.job_posts
  ADD COLUMN IF NOT EXISTS contract_type text NOT NULL DEFAULT 'fixed';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'job_posts_contract_type_check'
      AND conrelid = 'public.job_posts'::regclass
  ) THEN
    ALTER TABLE public.job_posts
      ADD CONSTRAINT job_posts_contract_type_check
      CHECK (contract_type IN ('fixed', 'hourly', 'milestone'));
  END IF;
END $$;
