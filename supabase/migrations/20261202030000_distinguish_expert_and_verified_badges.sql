-- Keep Expert approval distinct from the separately paid Verified Expert status.
DROP FUNCTION IF EXISTS public.get_personalized_experts(uuid, integer, integer);
CREATE FUNCTION public.get_personalized_experts(
  p_user_id uuid,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  profession text,
  bio text,
  profile_picture_url text,
  state_name text,
  lga_name text,
  area text,
  average_rating numeric,
  rating_count bigint,
  connections_count bigint,
  is_expert boolean,
  expert_verified_at timestamptz,
  is_boosted boolean,
  boost_expires_at timestamptz,
  is_premium boolean,
  premium_expires_at timestamptz,
  skill_category text,
  years_experience integer,
  relevance_score numeric,
  is_verified_expert boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_state text;
BEGIN
  SELECT p.state_name INTO v_user_state
  FROM public.profiles p
  WHERE p.user_id = get_personalized_experts.p_user_id;

  RETURN QUERY
  SELECT
    p.user_id,
    p.full_name,
    p.profession,
    p.bio,
    p.profile_picture_url,
    p.state_name,
    p.lga_name,
    p.area,
    COALESCE(p.average_rating, 0::numeric),
    COALESCE(p.rating_count, 0::bigint),
    COALESCE(p.connections_count, 0::bigint),
    p.is_expert,
    p.expert_verified_at,
    COALESCE(p.is_boosted, false),
    p.boost_expires_at,
    COALESCE(p.is_premium, false),
    p.premium_expires_at,
    ea.skill_category,
    ea.years_experience,
    (
      CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 100 ELSE 0 END +
      CASE WHEN p.is_boosted = true AND p.boost_expires_at > NOW() THEN 80 ELSE 0 END +
      CASE WHEN p.verification_status = 'verified' THEN 30 ELSE 0 END +
      COALESCE(p.average_rating, 0) * 5 +
      CASE WHEN p.state_name = v_user_state THEN 15 ELSE 0 END +
      LEAST(COALESCE(p.rating_count, 0), 10) +
      LEAST(COALESCE(p.connections_count, 0) / 10, 10)
    )::numeric,
    COALESCE(p.verification_status = 'verified', false)
  FROM public.profiles p
  LEFT JOIN public.expert_applications ea
    ON ea.user_id = p.user_id AND ea.status = 'approved'
  WHERE p.is_expert = true
    AND p.user_id != get_personalized_experts.p_user_id
  ORDER BY
    (CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 1 ELSE 0 END) DESC,
    (CASE WHEN p.is_boosted = true AND p.boost_expires_at > NOW() THEN 1 ELSE 0 END) DESC,
    relevance_score DESC,
    p.average_rating DESC NULLS LAST,
    p.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

-- Add only a boolean trust indicator to public profile RPCs; never expose
-- application notes, payment records, identity data, or verification documents.
DROP FUNCTION IF EXISTS public.get_public_experts();
CREATE FUNCTION public.get_public_experts()
RETURNS TABLE (
  user_id uuid,
  username text,
  full_name text,
  profession text,
  bio text,
  profile_picture_url text,
  state_name text,
  average_rating numeric,
  rating_count bigint,
  skill_category text,
  years_experience integer,
  expert_verified_at timestamptz,
  updated_at timestamptz,
  is_verified_expert boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id, p.username, p.full_name, p.profession, p.bio,
         p.profile_picture_url, p.state_name, p.average_rating,
         p.rating_count,
         (SELECT ea.skill_category FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         (SELECT ea.years_experience FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         p.expert_verified_at, p.updated_at,
         COALESCE(p.verification_status = 'verified', false)
  FROM public.profiles p
  WHERE p.is_expert = true
    AND NULLIF(BTRIM(p.full_name), '') IS NOT NULL
    AND NULLIF(BTRIM(p.profession), '') IS NOT NULL
    AND (
      length(COALESCE(BTRIM(p.bio), '')) >= 60
      OR NULLIF(BTRIM(p.profile_picture_url), '') IS NOT NULL
    )
  ORDER BY p.updated_at DESC NULLS LAST
  LIMIT 100;
$$;

DROP FUNCTION IF EXISTS public.get_public_profile_by_id(uuid);
CREATE FUNCTION public.get_public_profile_by_id(_user_id uuid)
RETURNS TABLE (
  user_id uuid,
  username text,
  full_name text,
  profession text,
  bio text,
  profile_picture_url text,
  state_name text,
  lga_name text,
  area text,
  is_expert boolean,
  expert_verified_at timestamptz,
  average_rating numeric,
  rating_count integer,
  skill_category text,
  years_experience integer,
  updated_at timestamptz,
  is_verified_expert boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id, p.username, p.full_name, p.profession, p.bio,
         p.profile_picture_url, p.state_name, p.lga_name, p.area,
         p.is_expert, p.expert_verified_at, p.average_rating,
         p.rating_count,
         (SELECT ea.skill_category FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         (SELECT ea.years_experience FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         p.updated_at,
         COALESCE(p.verification_status = 'verified', false)
  FROM public.profiles p
  WHERE p.user_id = _user_id
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_experts() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_profile_by_id(uuid) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.get_public_expert(text);
CREATE FUNCTION public.get_public_expert(_slug text)
RETURNS TABLE (
  user_id uuid,
  username text,
  full_name text,
  profession text,
  bio text,
  profile_picture_url text,
  average_rating numeric,
  state_name text,
  area text,
  lga_name text,
  expert_level text,
  portfolio_link text,
  skill_category text,
  years_experience integer,
  is_verified_expert boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id, p.username, p.full_name, p.profession, p.bio,
         p.profile_picture_url, p.average_rating, p.state_name, p.area,
         p.lga_name, p.expert_level,
         (SELECT ea.portfolio_link FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         (SELECT ea.skill_category FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         (SELECT ea.years_experience FROM public.expert_applications ea
          WHERE ea.user_id = p.user_id AND ea.status = 'approved'
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1),
         COALESCE(p.verification_status = 'verified', false)
  FROM public.profiles p
  WHERE p.is_expert = true
    AND (p.user_id::text = _slug OR p.username = _slug)
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_expert(text) TO anon, authenticated;

-- The personalized directory contains public marketplace fields only; authenticated users only.
REVOKE ALL ON FUNCTION public.get_personalized_experts(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_personalized_experts(uuid, integer, integer) TO authenticated;
