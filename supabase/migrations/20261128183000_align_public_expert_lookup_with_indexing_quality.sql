-- Keep direct public expert lookups aligned with the sitemap's indexability rules.
-- Profiles without a profession or useful public detail should not resolve as SEO landing pages.
CREATE OR REPLACE FUNCTION public.get_public_expert(_slug text)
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
  years_experience integer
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
          ORDER BY ea.reviewed_at DESC NULLS LAST LIMIT 1)
  FROM public.profiles p
  WHERE p.is_expert = true
    AND (p.user_id::text = _slug OR lower(p.username) = lower(_slug))
    AND NULLIF(BTRIM(p.profession), '') IS NOT NULL
    AND (
      length(COALESCE(BTRIM(p.bio), '')) >= 60
      OR NULLIF(BTRIM(p.profile_picture_url), '') IS NOT NULL
    )
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_expert(text) TO anon, authenticated;
