-- Disposable integration assertions. All accounts and wallet values are synthetic.
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003'),
 ('00000000-0000-0000-0000-000000000004');

INSERT INTO public.profiles
 (user_id, wallet_balance, balance_withdrawable, balance_non_withdrawable,
  user_mode, state_name, lga_name, full_name)
VALUES
 ('00000000-0000-0000-0000-000000000001', 1000, 1000, 0, 'freelancer', 'Kano', 'Nasarawa', 'Seller'),
 ('00000000-0000-0000-0000-000000000002', 0, 0, 0, 'client', 'Kano', 'Nasarawa', 'Client'),
 ('00000000-0000-0000-0000-000000000003', 0, 0, 0, 'freelancer', 'Kano', 'Nasarawa', 'Freelancer'),
 ('00000000-0000-0000-0000-000000000004', 0, 0, 0, 'both', 'Kano', 'Nasarawa', 'Both');

INSERT INTO public.posts(id, user_id, content_type, title, content, status, visibility)
VALUES ('10000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001', 'post', 'Targeted post', 'test', 'active', 'public');

INSERT INTO public.jobs_services(id, user_id, title, description, price, category, status)
VALUES ('20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001', 'Targeted gig', 'test', 100, 'Design', 'active');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE r jsonb;
BEGIN
  r := public.boost_post(
    '10000000-0000-0000-0000-000000000001', 100,
    'custom', ARRAY['client']::text[], 'Kano', 'Nasarawa'
  );
  IF NOT COALESCE((r->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'Post boost failed: %', r;
  END IF;
  r := public.boost_gig(
    '20000000-0000-0000-0000-000000000001', 200,
    'custom', ARRAY['freelancer']::text[], 'Kano', 'Nasarawa'
  );
  IF NOT COALESCE((r->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'Gig boost failed: %', r;
  END IF;
END $$;

DO $$
BEGIN
  IF (SELECT wallet_balance FROM public.profiles WHERE user_id='00000000-0000-0000-0000-000000000001') <> 700 THEN
    RAISE EXCEPTION 'Wallet debit mismatch';
  END IF;
  IF (SELECT count(*) FROM public.wallet_transactions WHERE user_id='00000000-0000-0000-0000-000000000001') <> 2 THEN
    RAISE EXCEPTION 'Expected exactly two wallet transactions';
  END IF;
  IF (SELECT count(*) FROM public.promotion_targeting WHERE owner_id='00000000-0000-0000-0000-000000000001') <> 2 THEN
    RAISE EXCEPTION 'Targeting rows were not atomically persisted';
  END IF;
END $$;

-- A custom client-targeted post is visible to clients and both-mode users, not freelancers.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.get_personalized_feed('00000000-0000-0000-0000-000000000002', 100, 0)
    WHERE id='10000000-0000-0000-0000-000000000001'
  ) THEN RAISE EXCEPTION 'Client did not receive client-targeted post'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.get_personalized_feed('00000000-0000-0000-0000-000000000003', 100, 0)
    WHERE id='10000000-0000-0000-0000-000000000001'
  ) THEN RAISE EXCEPTION 'Freelancer incorrectly received client-targeted post'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.get_personalized_feed('00000000-0000-0000-0000-000000000004', 100, 0)
    WHERE id='10000000-0000-0000-0000-000000000001'
  ) THEN RAISE EXCEPTION 'Both-mode user did not receive client-targeted post'; END IF;
END $$;

-- Gig targeting is checked against the VIEWER's state/LGA and user_mode.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.get_personalized_gigs('00000000-0000-0000-0000-000000000003', 100, 0, NULL, NULL)
    WHERE id='20000000-0000-0000-0000-000000000001'
  ) THEN RAISE EXCEPTION 'Freelancer did not receive freelancer-targeted gig'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.get_personalized_gigs('00000000-0000-0000-0000-000000000002', 100, 0, NULL, NULL)
    WHERE id='20000000-0000-0000-0000-000000000001'
  ) THEN RAISE EXCEPTION 'Client incorrectly received freelancer-targeted gig'; END IF;
END $$;

-- Insufficient funds must not update boost, targeting or transaction history.
INSERT INTO public.posts(id, user_id, content_type, title, content, status, visibility)
VALUES ('10000000-0000-0000-0000-000000000002',
        '00000000-0000-0000-0000-000000000001', 'post', 'No funds', 'test', 'active', 'public');
UPDATE public.profiles SET wallet_balance=0, balance_withdrawable=0, balance_non_withdrawable=0
WHERE user_id='00000000-0000-0000-0000-000000000001';
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE r jsonb; n integer;
BEGIN
  SELECT count(*) INTO n FROM public.wallet_transactions;
  r := public.boost_post('10000000-0000-0000-0000-000000000002', 100, 'smart', ARRAY[]::text[], NULL, NULL);
  IF COALESCE((r->>'success')::boolean, true) THEN RAISE EXCEPTION 'Insufficient funds unexpectedly succeeded'; END IF;
  IF (SELECT boost_amount FROM public.posts WHERE id='10000000-0000-0000-0000-000000000002') <> 0 THEN
    RAISE EXCEPTION 'Insufficient funds changed post boost';
  END IF;
  IF (SELECT count(*) FROM public.wallet_transactions) <> n THEN
    RAISE EXCEPTION 'Insufficient funds wrote a wallet transaction';
  END IF;
END $$;

-- Failed targeting upsert (conflicting owner) must roll back wallet, boost and ledger.
UPDATE public.profiles SET wallet_balance=500, balance_withdrawable=500
WHERE user_id='00000000-0000-0000-0000-000000000001';
INSERT INTO public.promotion_targeting
 (owner_id, content_type, content_id, audience_mode, target_user_modes, placement)
VALUES ('00000000-0000-0000-0000-000000000002', 'post',
        '10000000-0000-0000-0000-000000000002', 'smart', ARRAY[]::text[], 'home_feed');
DO $$
DECLARE before_balance numeric; before_transactions integer;
BEGIN
  SELECT wallet_balance INTO before_balance FROM public.profiles
  WHERE user_id='00000000-0000-0000-0000-000000000001';
  SELECT count(*) INTO before_transactions FROM public.wallet_transactions;
  BEGIN
    PERFORM public.boost_post('10000000-0000-0000-0000-000000000002', 100,
      'smart', ARRAY[]::text[], NULL, NULL);
    RAISE EXCEPTION 'Expected owner-conflict rollback did not occur';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Expected owner-conflict rollback did not occur' THEN RAISE; END IF;
  END;
  IF (SELECT wallet_balance FROM public.profiles WHERE user_id='00000000-0000-0000-0000-000000000001') <> before_balance THEN
    RAISE EXCEPTION 'Wallet debit was not rolled back';
  END IF;
  IF (SELECT count(*) FROM public.wallet_transactions) <> before_transactions THEN
    RAISE EXCEPTION 'Wallet ledger write was not rolled back';
  END IF;
  IF (SELECT boost_amount FROM public.posts WHERE id='10000000-0000-0000-0000-000000000002') <> 0 THEN
    RAISE EXCEPTION 'Post boost update was not rolled back';
  END IF;
END $$;

-- Remove the deliberately conflicting fixture row before RLS visibility checks.
DELETE FROM public.promotion_targeting
WHERE content_type='post' AND content_id='10000000-0000-0000-0000-000000000002';

-- A mismatched viewer geography must not receive the custom post.
UPDATE public.profiles SET state_name='Lagos' WHERE user_id='00000000-0000-0000-0000-000000000002';
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.get_personalized_feed('00000000-0000-0000-0000-000000000002', 100, 0)
    WHERE id='10000000-0000-0000-0000-000000000001'
  ) THEN RAISE EXCEPTION 'Viewer outside the campaign state received the post'; END IF;
END $$;
UPDATE public.profiles SET state_name='Kano' WHERE user_id='00000000-0000-0000-0000-000000000002';

-- RLS: an authenticated owner sees only their own campaign preferences.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.promotion_targeting) <> 2 THEN
    RAISE EXCEPTION 'Owner cannot read exactly their own targeting rows';
  END IF;
END $$;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.promotion_targeting) <> 0 THEN
    RAISE EXCEPTION 'Another user can read private targeting rows';
  END IF;
  IF has_table_privilege('authenticated', 'public.promotion_targeting', 'INSERT')
     OR has_table_privilege('authenticated', 'public.promotion_targeting', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated clients have direct write access to targeting';
  END IF;
END $$;
RESET ROLE;

SELECT 'promotion targeting SQL tests passed' AS result;
