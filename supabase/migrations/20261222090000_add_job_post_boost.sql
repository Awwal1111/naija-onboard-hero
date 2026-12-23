-- Add wallet-backed promotion support for employer job posts.
-- This migration is intentionally applied through the normal reviewed deployment process.
ALTER TABLE public.job_posts
  ADD COLUMN IF NOT EXISTS boost_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS boosted_at timestamptz,
  ADD COLUMN IF NOT EXISTS boost_expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.boost_job_post(
  p_job_post_id uuid,
  p_amount numeric,
  p_duration_days integer DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_owner_id uuid;
  v_title text;
  v_status text;
  v_moderation_status text;
  v_wallet_balance numeric;
  v_withdrawable numeric;
  v_non_withdrawable numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
  v_new_total numeric;
  v_new_expiry timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  IF p_amount IS NULL OR p_amount < 200 OR p_amount > 1000000
     OR p_amount <> round(p_amount, 2) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Boost amount must be between ₦200 and ₦1,000,000');
  END IF;

  IF p_duration_days IS NULL OR p_duration_days NOT IN (1, 7, 30) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Duration must be 1, 7, or 30 days');
  END IF;

  SELECT user_id, title, status, moderation_status, COALESCE(boost_amount, 0), boost_expires_at
    INTO v_owner_id, v_title, v_status, v_moderation_status, v_new_total, v_new_expiry
    FROM public.job_posts
   WHERE id = p_job_post_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Job post not found');
  END IF;

  IF v_owner_id IS DISTINCT FROM v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only promote your own job posts');
  END IF;

  IF v_status IS DISTINCT FROM 'open' OR v_moderation_status IS DISTINCT FROM 'approved' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only open, approved job posts can be promoted');
  END IF;

  SELECT wallet_balance, balance_withdrawable, balance_non_withdrawable
    INTO v_wallet_balance, v_withdrawable, v_non_withdrawable
    FROM public.profiles
   WHERE user_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF COALESCE(v_wallet_balance, 0) < p_amount
     OR COALESCE(v_withdrawable, 0) + COALESCE(v_non_withdrawable, 0) < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  IF COALESCE(v_withdrawable, 0) >= p_amount THEN
    v_deduct_withdrawable := p_amount;
    v_deduct_non_withdrawable := 0;
  ELSE
    v_deduct_withdrawable := GREATEST(COALESCE(v_withdrawable, 0), 0);
    v_deduct_non_withdrawable := p_amount - v_deduct_withdrawable;
  END IF;

  UPDATE public.profiles
     SET wallet_balance = wallet_balance - p_amount,
         balance_withdrawable = GREATEST(balance_withdrawable - v_deduct_withdrawable, 0),
         balance_non_withdrawable = GREATEST(balance_non_withdrawable - v_deduct_non_withdrawable, 0),
         updated_at = now()
   WHERE user_id = v_user_id;

  v_new_total := v_new_total + p_amount;
  v_new_expiry := CASE
    WHEN v_new_expiry IS NOT NULL AND v_new_expiry > now()
      THEN v_new_expiry + make_interval(days => p_duration_days)
    ELSE now() + make_interval(days => p_duration_days)
  END;

  UPDATE public.job_posts
     SET boost_amount = v_new_total,
         boosted_at = now(),
         boost_expires_at = v_new_expiry,
         updated_at = now()
   WHERE id = p_job_post_id;

  INSERT INTO public.wallet_transactions(user_id, kind, amount, status, reference, metadata)
  VALUES (
    v_user_id, 'job_post_boost', -p_amount, 'completed',
    'Boost for job: ' || COALESCE(LEFT(v_title, 50), p_job_post_id::text),
    jsonb_build_object('job_post_id', p_job_post_id, 'duration_days', p_duration_days)
  );

  RETURN jsonb_build_object(
    'success', true,
    'amount_paid', p_amount,
    'new_total_boost', v_new_total,
    'expires_at', v_new_expiry
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.boost_job_post(uuid, numeric, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boost_job_post(uuid, numeric, integer) TO authenticated;


-- Keep the existing result shape for app compatibility, but rank currently
-- boosted jobs ahead of organic results. Expired boosts lose their priority
-- automatically; no sticky featured flag or expiry cron is required.
CREATE OR REPLACE FUNCTION public.get_personalized_job_posts(
  p_user_id uuid,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  title text,
  description text,
  company_name text,
  location text,
  budget_min numeric,
  budget_max numeric,
  job_type text,
  experience_level text,
  required_skills text[],
  is_remote boolean,
  application_deadline timestamptz,
  applications_count integer,
  views_count integer,
  created_at timestamptz,
  user_id uuid,
  poster_name text,
  poster_picture text,
  poster_profession text,
  relevance_score numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_state text;
  v_user_lga text;
  v_user_profession text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not authorized to search jobs for another account';
  END IF;

  SELECT pr.state_name, pr.lga_name, pr.profession
    INTO v_user_state, v_user_lga, v_user_profession
  FROM public.profiles pr
  WHERE pr.user_id = p_user_id;

  RETURN QUERY
  SELECT
    jp.id,
    jp.title,
    jp.description,
    jp.company_name,
    jp.location,
    jp.budget_min::numeric,
    jp.budget_max::numeric,
    jp.job_type,
    jp.experience_level,
    jp.required_skills,
    COALESCE(jp.is_remote, false),
    jp.application_deadline,
    COALESCE(jp.applications_count, 0)::int,
    COALESCE(jp.views_count, 0)::int,
    jp.created_at,
    jp.user_id,
    pr.full_name,
    pr.profile_picture_url,
    pr.profession,
    (
      CASE WHEN jp.required_skills IS NOT NULL
                 AND v_user_profession IS NOT NULL
                 AND EXISTS (
                   SELECT 1
                   FROM unnest(jp.required_skills) skill
                   WHERE skill ILIKE '%' || v_user_profession || '%'
                      OR v_user_profession ILIKE '%' || skill || '%'
                 )
           THEN 35 ELSE 0 END
      + CASE WHEN jp.location ILIKE '%' || v_user_state || '%' THEN 15
             WHEN jp.location ILIKE '%' || v_user_lga || '%' THEN 25
             ELSE 0 END
      + CASE WHEN jp.is_remote = true THEN 10 ELSE 0 END
      + LEAST(COALESCE(jp.budget_max, 0) / 5000, 20)
      + GREATEST(0, 30 - EXTRACT(DAY FROM (NOW() - jp.created_at)))
      + CASE WHEN pr.email_verified = true THEN 3 ELSE 0 END
      + CASE WHEN pr.phone_verified = true THEN 3 ELSE 0 END
      + CASE WHEN pr.face_verified = true THEN 6 ELSE 0 END
    )::numeric AS relevance_score
  FROM public.job_posts jp
  JOIN public.profiles pr ON pr.user_id = jp.user_id
  WHERE jp.status = 'open'
    AND jp.moderation_status = 'approved'
    AND jp.user_id <> p_user_id
  ORDER BY
    CASE WHEN jp.boost_expires_at > now()
      THEN LEAST(COALESCE(jp.boost_amount, 0), 5000)
      ELSE 0
    END DESC,
    relevance_score DESC,
    jp.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_personalized_job_posts(uuid, integer, integer) TO authenticated;
