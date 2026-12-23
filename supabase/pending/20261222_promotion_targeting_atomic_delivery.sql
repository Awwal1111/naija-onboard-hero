-- STAGED ONLY: atomic promotion targeting + delivery enforcement.
-- Do not apply to production until reviewed and acceptance-tested.
-- Existing wallet logic is preserved inside the extended boost RPCs.

CREATE TABLE IF NOT EXISTS public.promotion_targeting (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('post', 'gig')),
  content_id uuid NOT NULL,
  audience_mode text NOT NULL DEFAULT 'smart' CHECK (audience_mode IN ('smart', 'custom')),
  target_user_modes text[] NOT NULL DEFAULT ARRAY[]::text[],
  target_state_name text,
  target_lga_name text,
  placement text NOT NULL CHECK (placement IN ('home_feed', 'gig_discovery')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promotion_targeting_modes_valid CHECK (
    target_user_modes <@ ARRAY['client', 'freelancer']::text[]
  ),
  CONSTRAINT promotion_targeting_custom_has_filter CHECK (
    audience_mode <> 'custom'
    OR cardinality(target_user_modes) > 0
    OR NULLIF(trim(target_state_name), '') IS NOT NULL
    OR NULLIF(trim(target_lga_name), '') IS NOT NULL
  ),
  CONSTRAINT promotion_targeting_content_unique UNIQUE (content_type, content_id)
);

CREATE INDEX IF NOT EXISTS idx_promotion_targeting_owner
  ON public.promotion_targeting (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_promotion_targeting_delivery
  ON public.promotion_targeting (content_type, placement, audience_mode);

ALTER TABLE public.promotion_targeting ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Owners can read their promotion targeting" ON public.promotion_targeting;
CREATE POLICY "Owners can read their promotion targeting"
  ON public.promotion_targeting FOR SELECT TO authenticated
  USING ((select auth.uid()) = owner_id);
REVOKE ALL ON public.promotion_targeting FROM anon, authenticated;
GRANT SELECT ON public.promotion_targeting TO authenticated;

-- Writes happen only inside the SECURITY DEFINER boost RPCs below.
-- No client INSERT/UPDATE/DELETE grants or policies are provided.

-- Replace the legacy two-argument functions with wrappers so old clients
-- still use smart targeting and cannot bypass campaign persistence.
DROP FUNCTION IF EXISTS public.boost_post(uuid, numeric);
DROP FUNCTION IF EXISTS public.boost_gig(uuid, numeric);

CREATE OR REPLACE FUNCTION public.boost_post(
  p_post_id uuid,
  p_amount numeric,
  p_audience_mode text,
  p_target_user_modes text[],
  p_state text,
  p_lga text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_current_boost numeric;
  v_wallet_balance numeric;
  v_withdrawable numeric;
  v_non_withdrawable numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
  v_new_total numeric;
  v_modes text[] := COALESCE(p_target_user_modes, ARRAY[]::text[]);
  v_audience text := COALESCE(NULLIF(trim(p_audience_mode), ''), 'smart');
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_amount IS NULL OR p_amount < 100 OR p_amount > 1000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Boost amount must be between ₦100 and ₦1,000,000');
  END IF;
  IF v_audience NOT IN ('smart', 'custom')
     OR NOT (v_modes <@ ARRAY['client', 'freelancer']::text[])
     OR (v_audience = 'custom' AND cardinality(v_modes) = 0
         AND NULLIF(trim(p_state), '') IS NULL AND NULLIF(trim(p_lga), '') IS NULL) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Choose a valid audience or use Smart audience');
  END IF;

  SELECT user_id, COALESCE(boost_amount, 0)
    INTO v_owner, v_current_boost
  FROM public.posts WHERE id = p_post_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Post not found');
  END IF;
  IF v_owner <> v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only boost your own posts');
  END IF;

  SELECT wallet_balance, balance_withdrawable, balance_non_withdrawable
    INTO v_wallet_balance, v_withdrawable, v_non_withdrawable
  FROM public.profiles WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;
  IF COALESCE(v_wallet_balance, 0) < p_amount THEN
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
      updated_at = NOW()
  WHERE user_id = v_user_id;

  v_new_total := v_current_boost + p_amount;
  UPDATE public.posts SET boost_amount = v_new_total, boosted_at = NOW() WHERE id = p_post_id;

  INSERT INTO public.wallet_transactions (user_id, kind, amount, status, reference)
  VALUES (v_user_id, 'post_boost', -p_amount, 'completed', 'Boost for post: ' || p_post_id::text);

  INSERT INTO public.promotion_targeting
    (owner_id, content_type, content_id, audience_mode, target_user_modes,
     target_state_name, target_lga_name, placement, updated_at)
  VALUES
    (v_user_id, 'post', p_post_id, v_audience, v_modes,
     NULLIF(trim(p_state), ''), NULLIF(trim(p_lga), ''), 'home_feed', now())
  ON CONFLICT (content_type, content_id) DO UPDATE
    SET owner_id = EXCLUDED.owner_id,
        audience_mode = EXCLUDED.audience_mode,
        target_user_modes = EXCLUDED.target_user_modes,
        target_state_name = EXCLUDED.target_state_name,
        target_lga_name = EXCLUDED.target_lga_name,
        placement = EXCLUDED.placement,
        updated_at = now()
    WHERE public.promotion_targeting.owner_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Promotion targeting owner mismatch';
  END IF;

  RETURN jsonb_build_object('success', true, 'new_total_boost', v_new_total, 'amount_paid', p_amount);
END;
$function$;

CREATE OR REPLACE FUNCTION public.boost_gig(
  p_gig_id uuid,
  p_amount numeric,
  p_audience_mode text,
  p_target_user_modes text[],
  p_state text,
  p_lga text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_title text;
  v_current_boost numeric;
  v_wallet_balance numeric;
  v_withdrawable numeric;
  v_non_withdrawable numeric;
  v_deduct_withdrawable numeric;
  v_deduct_non_withdrawable numeric;
  v_new_total numeric;
  v_modes text[] := COALESCE(p_target_user_modes, ARRAY[]::text[]);
  v_audience text := COALESCE(NULLIF(trim(p_audience_mode), ''), 'smart');
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_amount IS NULL OR p_amount < 200 OR p_amount > 1000000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Boost amount must be between ₦200 and ₦1,000,000');
  END IF;
  IF v_audience NOT IN ('smart', 'custom')
     OR NOT (v_modes <@ ARRAY['client', 'freelancer']::text[])
     OR (v_audience = 'custom' AND cardinality(v_modes) = 0
         AND NULLIF(trim(p_state), '') IS NULL AND NULLIF(trim(p_lga), '') IS NULL) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Choose a valid audience or use Smart audience');
  END IF;

  SELECT user_id, title, COALESCE(boost_amount, 0)
    INTO v_owner, v_title, v_current_boost
  FROM public.jobs_services WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Gig not found');
  END IF;
  IF v_owner <> v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only boost your own gigs');
  END IF;

  SELECT wallet_balance, balance_withdrawable, balance_non_withdrawable
    INTO v_wallet_balance, v_withdrawable, v_non_withdrawable
  FROM public.profiles WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;
  IF COALESCE(v_wallet_balance, 0) < p_amount THEN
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
      updated_at = NOW()
  WHERE user_id = v_user_id;

  v_new_total := v_current_boost + p_amount;
  UPDATE public.jobs_services SET boost_amount = v_new_total, boosted_at = NOW() WHERE id = p_gig_id;

  INSERT INTO public.wallet_transactions (user_id, kind, amount, status, reference)
  VALUES (v_user_id, 'gig_boost', -p_amount, 'completed',
          'Boost for gig: ' || COALESCE(LEFT(v_title, 50), p_gig_id::text));

  INSERT INTO public.promotion_targeting
    (owner_id, content_type, content_id, audience_mode, target_user_modes,
     target_state_name, target_lga_name, placement, updated_at)
  VALUES
    (v_user_id, 'gig', p_gig_id, v_audience, v_modes,
     NULLIF(trim(p_state), ''), NULLIF(trim(p_lga), ''), 'gig_discovery', now())
  ON CONFLICT (content_type, content_id) DO UPDATE
    SET owner_id = EXCLUDED.owner_id,
        audience_mode = EXCLUDED.audience_mode,
        target_user_modes = EXCLUDED.target_user_modes,
        target_state_name = EXCLUDED.target_state_name,
        target_lga_name = EXCLUDED.target_lga_name,
        placement = EXCLUDED.placement,
        updated_at = now()
    WHERE public.promotion_targeting.owner_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Promotion targeting owner mismatch';
  END IF;

  RETURN jsonb_build_object('success', true, 'new_total_boost', v_new_total, 'amount_paid', p_amount);
END;
$function$;

-- Legacy two-argument calls remain safe: they explicitly create Smart campaigns.
CREATE OR REPLACE FUNCTION public.boost_post(p_post_id uuid, p_amount numeric)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT public.boost_post(p_post_id, p_amount, 'smart', ARRAY[]::text[], NULL, NULL);
$function$;

CREATE OR REPLACE FUNCTION public.boost_gig(p_gig_id uuid, p_amount numeric)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT public.boost_gig(p_gig_id, p_amount, 'smart', ARRAY[]::text[], NULL, NULL);
$function$;

REVOKE ALL ON FUNCTION public.boost_post(uuid, numeric, text, text[], text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boost_gig(uuid, numeric, text, text[], text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boost_post(uuid, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boost_gig(uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boost_post(uuid, numeric, text, text[], text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boost_gig(uuid, numeric, text, text[], text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boost_post(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boost_gig(uuid, numeric) TO authenticated;

-- Feed: retain recent organic inventory and union in older boosted public posts.
CREATE OR REPLACE FUNCTION public.get_personalized_feed(
  p_user_id uuid, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0
) RETURNS TABLE(
  id uuid, user_id uuid, content_type text, title text, content text, media_urls text[],
  metadata jsonb, likes_count integer, comments_count integer, shares_count integer,
  views_count integer, status text, created_at timestamptz, updated_at timestamptz,
  visibility text, boost_amount numeric, boosted_at timestamptz, relevance_score numeric
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_viewer_mode text;
  v_viewer_state text;
  v_viewer_lga text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not authorized to request another user feed' USING ERRCODE = '42501';
  END IF;

  SELECT viewer_profile.user_mode, viewer_profile.state_name, viewer_profile.lga_name
    INTO v_viewer_mode, v_viewer_state, v_viewer_lga
  FROM public.profiles AS viewer_profile
  WHERE viewer_profile.user_id = p_user_id;

  RETURN QUERY
  WITH recent AS (
    SELECT p0.* FROM public.posts p0
    WHERE p0.status = 'active'
      AND (p0.visibility = 'public' OR p0.user_id = p_user_id)
    ORDER BY p0.created_at DESC LIMIT 500
  ), promoted AS (
    SELECT p1.* FROM public.posts p1
    WHERE p1.status = 'active' AND p1.visibility = 'public'
      AND p1.user_id <> p_user_id AND COALESCE(p1.boost_amount, 0) > 0
      AND NOT EXISTS (SELECT 1 FROM recent r0 WHERE r0.id = p1.id)
  ), candidates AS (
    SELECT * FROM recent UNION ALL SELECT * FROM promoted
  ), eligible AS (
    SELECT p.*, t.audience_mode, t.target_user_modes, t.target_state_name, t.target_lga_name
    FROM candidates p
    LEFT JOIN public.promotion_targeting t
      ON t.content_type = 'post' AND t.content_id = p.id
    WHERE p.user_id = p_user_id OR (
      p.visibility = 'public' AND (
        t.id IS NULL OR t.audience_mode = 'smart' OR (
          t.placement = 'home_feed'
          AND (cardinality(t.target_user_modes) = 0
               OR v_viewer_mode = 'both'
               OR v_viewer_mode = ANY(t.target_user_modes))
          AND (t.target_state_name IS NULL OR
               lower(regexp_replace(COALESCE(v_viewer_state, ''), '[^a-z0-9]', '', 'g')) =
               lower(regexp_replace(t.target_state_name, '[^a-z0-9]', '', 'g')))
          AND (t.target_lga_name IS NULL OR
               lower(regexp_replace(COALESCE(v_viewer_lga, ''), '[^a-z0-9]', '', 'g')) =
               lower(regexp_replace(t.target_lga_name, '[^a-z0-9]', '', 'g')))
        )
      )
    )
  ), scored AS (
    SELECT e.id AS s_id, e.user_id AS s_user, e.created_at AS s_created,
      (CASE WHEN pr.is_premium = true AND pr.premium_expires_at > NOW() THEN 80 ELSE 0 END
       + LEAST(COALESCE(e.boost_amount, 0), 5000) * 0.02
       + CASE WHEN EXISTS (
          SELECT 1 FROM public.connections c
          WHERE (c.user1_id = p_user_id AND c.user2_id = e.user_id)
             OR (c.user2_id = p_user_id AND c.user1_id = e.user_id)
         ) THEN 50 ELSE 0 END
       + (COALESCE(e.likes_count, 0) + COALESCE(e.comments_count, 0) * 2
          + COALESCE(e.shares_count, 0) * 3) * 0.5
       + GREATEST(0, 100 - EXTRACT(EPOCH FROM (now() - e.created_at)) / 3600)
      )::numeric AS score
    FROM eligible e LEFT JOIN public.profiles pr ON pr.user_id = e.user_id
  ), ranked AS (
    SELECT s.s_id, s.score,
      ROW_NUMBER() OVER (PARTITION BY s.s_user ORDER BY s.score DESC, s.s_created DESC) AS author_rank
    FROM scored s
  )
  SELECT p.id, p.user_id, p.content_type, p.title, p.content, p.media_urls, p.metadata,
    p.likes_count, p.comments_count, p.shares_count, p.views_count, p.status,
    p.created_at, p.updated_at, p.visibility, COALESCE(p.boost_amount, 0)::numeric,
    p.boosted_at, (r.score * POWER(0.4, r.author_rank - 1))::numeric
  FROM ranked r JOIN candidates p ON p.id = r.s_id
  ORDER BY (r.author_rank > 2),
    (r.score * POWER(0.4, r.author_rank - 1)) DESC, p.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

-- Gig discovery: enforce the same audience and geography rules for promoted gigs.
CREATE OR REPLACE FUNCTION public.get_personalized_gigs(
  p_user_id uuid, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0,
  p_state text DEFAULT NULL, p_community text DEFAULT NULL
) RETURNS TABLE(
  id uuid, title text, description text, price numeric, category text, photo_urls text[],
  status text, created_at timestamptz, boost_amount numeric, seller_id uuid,
  seller_name text, seller_picture text, seller_rating numeric, seller_is_expert boolean,
  seller_is_premium boolean, seller_state text, seller_lga text, seller_area text,
  average_rating numeric, review_count integer, relevance_score numeric
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_user_state text;
  v_user_lga text;
  v_user_mode text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not authorized to search gigs for another account';
  END IF;

  SELECT state_name, lga_name, user_mode
    INTO v_user_state, v_user_lga, v_user_mode
  FROM public.profiles WHERE user_id = p_user_id;

  RETURN QUERY
  SELECT js.id, js.title, js.description, js.price, js.category, js.photo_urls,
    js.status, js.created_at, COALESCE(js.boost_amount, 0::numeric), js.user_id,
    p.full_name, p.profile_picture_url, COALESCE(p.average_rating, 0::numeric),
    COALESCE(p.is_expert, false), COALESCE(p.is_premium, false), p.state_name,
    p.lga_name, p.area, COALESCE(js.average_rating, 0::numeric),
    COALESCE(js.review_count, 0),
    (CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 100 ELSE 0 END
      + LEAST(COALESCE(js.boost_amount, 0), 5000) * 0.02
      + CASE WHEN p.is_expert THEN 20 ELSE 0 END
      + CASE WHEN p.state_name = v_user_state THEN 10 ELSE 0 END
      + COALESCE(p.average_rating, 0) * 4 + COALESCE(js.average_rating, 0) * 4
    )::numeric
  FROM public.jobs_services js
  LEFT JOIN public.profiles p ON p.user_id = js.user_id
  LEFT JOIN public.promotion_targeting t
    ON t.content_type = 'gig' AND t.content_id = js.id
  WHERE js.status = 'active' AND js.user_id <> p_user_id
    AND (NULLIF(trim(p_state), '') IS NULL OR
      lower(regexp_replace(COALESCE(p.state_name, ''), '[^a-z0-9]', '', 'g')) =
      lower(regexp_replace(trim(p_state), '[^a-z0-9]', '', 'g')))
    AND (NULLIF(trim(p_community), '') IS NULL OR
      strpos(lower(regexp_replace(COALESCE(p.lga_name, ''), '[^a-z0-9]', '', 'g')),
             lower(regexp_replace(trim(p_community), '[^a-z0-9]', '', 'g'))) > 0 OR
      strpos(lower(regexp_replace(COALESCE(p.area, ''), '[^a-z0-9]', '', 'g')),
             lower(regexp_replace(trim(p_community), '[^a-z0-9]', '', 'g'))) > 0)
    AND (t.id IS NULL OR t.audience_mode = 'smart' OR (
      t.placement = 'gig_discovery'
      AND (cardinality(t.target_user_modes) = 0 OR v_user_mode = 'both'
           OR v_user_mode = ANY(t.target_user_modes))
      AND (t.target_state_name IS NULL OR
        lower(regexp_replace(COALESCE(v_user_state, ''), '[^a-z0-9]', '', 'g')) =
        lower(regexp_replace(t.target_state_name, '[^a-z0-9]', '', 'g')))
      AND (t.target_lga_name IS NULL OR
        lower(regexp_replace(COALESCE(v_user_lga, ''), '[^a-z0-9]', '', 'g')) =
        lower(regexp_replace(t.target_lga_name, '[^a-z0-9]', '', 'g')))
    ))
  ORDER BY
    (CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 1 ELSE 0 END) DESC,
    LEAST(COALESCE(js.boost_amount, 0), 5000) DESC,
    (CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 100 ELSE 0 END
      + LEAST(COALESCE(js.boost_amount, 0), 5000) * 0.02
      + CASE WHEN p.is_expert THEN 20 ELSE 0 END
      + CASE WHEN p.state_name = v_user_state THEN 10 ELSE 0 END
      + COALESCE(p.average_rating, 0) * 4 + COALESCE(js.average_rating, 0) * 4) DESC,
    js.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

-- Restore explicit RPC permissions for the existing authenticated app.
GRANT EXECUTE ON FUNCTION public.get_personalized_feed(uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_personalized_gigs(uuid, integer, integer, text, text) TO authenticated;

-- Still required before deployment: execute in isolated test DB, validate function
-- return signatures, wallet rollback, role/geography matrix, RLS and two-account delivery.
