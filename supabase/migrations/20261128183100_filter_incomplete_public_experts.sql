-- Keep the public expert directory aligned with profile-page and sitemap quality rules.
CREATE OR REPLACE FUNCTION public.get_public_experts()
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
  updated_at timestamptz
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
         p.expert_verified_at, p.updated_at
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

GRANT EXECUTE ON FUNCTION public.get_public_experts() TO anon, authenticated;
