-- Job-post boost regression tests. Runs only against the disposable CI database.
INSERT INTO public.job_posts
  (id, user_id, title, description, status, moderation_status, created_at)
VALUES
  ('30000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000001',
   'Older promoted job', 'Approved test job', 'open', 'approved', now() - interval '45 days'),
  ('30000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000003',
   'Newer organic job', 'Approved test job', 'open', 'approved', now()),
  ('30000000-0000-0000-0000-000000000003',
   '00000000-0000-0000-0000-000000000001',
   'Closed job', 'Closed test job', 'closed', 'approved', now()),
  ('30000000-0000-0000-0000-000000000004',
   '00000000-0000-0000-0000-000000000001',
   'Pending job', 'Pending moderation test job', 'open', 'pending', now());

UPDATE public.profiles
SET wallet_balance = 1000,
    balance_withdrawable = 150,
    balance_non_withdrawable = 850
WHERE user_id = '00000000-0000-0000-0000-000000000001';

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE
  result jsonb;
  before_balance numeric;
  before_transactions integer;
BEGIN
  result := public.boost_job_post('30000000-0000-0000-0000-000000000001', 200, 7);
  IF NOT COALESCE((result->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'Approved open job boost failed: %', result;
  END IF;

  IF (SELECT wallet_balance FROM public.profiles WHERE user_id = auth.uid()) <> 800
     OR (SELECT balance_withdrawable FROM public.profiles WHERE user_id = auth.uid()) <> 0
     OR (SELECT balance_non_withdrawable FROM public.profiles WHERE user_id = auth.uid()) <> 800 THEN
    RAISE EXCEPTION 'Job boost wallet bucket deduction is incorrect';
  END IF;

  IF (SELECT boost_amount FROM public.job_posts WHERE id='30000000-0000-0000-0000-000000000001') <> 200
     OR (SELECT boost_expires_at FROM public.job_posts WHERE id='30000000-0000-0000-0000-000000000001') IS NULL
     OR (SELECT boost_expires_at FROM public.job_posts WHERE id='30000000-0000-0000-0000-000000000001') < now() + interval '6 days' THEN
    RAISE EXCEPTION 'Job boost amount or expiry was not saved';
  END IF;

  IF (SELECT featured FROM public.job_posts WHERE id='30000000-0000-0000-0000-000000000001') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Job boost must not set a permanent featured flag';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.wallet_transactions
    WHERE user_id=auth.uid() AND kind='job_post_boost'
      AND amount=-200 AND currency='NGN'
      AND metadata->>'job_post_id'='30000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'Job boost wallet ledger entry is missing or incomplete';
  END IF;

  SELECT wallet_balance INTO before_balance FROM public.profiles WHERE user_id=auth.uid();
  SELECT count(*) INTO before_transactions FROM public.wallet_transactions WHERE user_id=auth.uid() AND kind='job_post_boost';

  result := public.boost_job_post('30000000-0000-0000-0000-000000000003', 200, 7);
  IF COALESCE((result->>'success')::boolean, true) THEN
    RAISE EXCEPTION 'Closed job was incorrectly promoted';
  END IF;

  result := public.boost_job_post('30000000-0000-0000-0000-000000000004', 200, 7);
  IF COALESCE((result->>'success')::boolean, true) THEN
    RAISE EXCEPTION 'Pending job was incorrectly promoted';
  END IF;

  result := public.boost_job_post('30000000-0000-0000-0000-000000000001', 200, NULL);
  IF COALESCE((result->>'success')::boolean, true) THEN
    RAISE EXCEPTION 'Null boost duration was incorrectly accepted';
  END IF;

  IF (SELECT wallet_balance FROM public.profiles WHERE user_id=auth.uid()) <> before_balance
     OR (SELECT count(*) FROM public.wallet_transactions WHERE user_id=auth.uid() AND kind='job_post_boost') <> before_transactions THEN
    RAISE EXCEPTION 'Rejected job boost attempt changed wallet or ledger';
  END IF;
END $$;

-- Another user cannot spend against the job owner's post.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $$
DECLARE result jsonb;
BEGIN
  result := public.boost_job_post('30000000-0000-0000-0000-000000000001', 200, 7);
  IF COALESCE((result->>'success')::boolean, true) THEN
    RAISE EXCEPTION 'Non-owner was able to promote another user job';
  END IF;
END $$;

-- Active paid boost ranks ahead of a newer organic job; expiry restores organic ranking.
DO $$
DECLARE first_job uuid;
BEGIN
  SELECT id INTO first_job
  FROM public.get_personalized_job_posts('00000000-0000-0000-0000-000000000002', 20, 0)
  LIMIT 1;
  IF first_job IS DISTINCT FROM '30000000-0000-0000-0000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Active boosted job did not receive discovery priority';
  END IF;
END $$;

UPDATE public.job_posts
SET boost_expires_at = now() - interval '1 minute'
WHERE id='30000000-0000-0000-0000-000000000001';

DO $$
DECLARE first_job uuid;
BEGIN
  SELECT id INTO first_job
  FROM public.get_personalized_job_posts('00000000-0000-0000-0000-000000000002', 20, 0)
  LIMIT 1;
  IF first_job IS DISTINCT FROM '30000000-0000-0000-0000-000000000002'::uuid THEN
    RAISE EXCEPTION 'Expired boosted job retained discovery priority';
  END IF;
END $$;

SELECT 'job-post boost SQL tests passed' AS result;
