-- Public professional profiles are opt-in. Existing accounts remain private until
-- the account owner enables public visibility in Settings.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS public_profile_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.public_profile_enabled IS
  'Owner-controlled permission for the public professional profile and search-engine discovery. False by default.';

CREATE OR REPLACE FUNCTION public.get_public_profile_by_username(_username text)
RETURNS TABLE (
  user_id uuid, username text, full_name text, profession text, bio text,
  profile_picture_url text, state_name text, lga_name text, area text,
  is_expert boolean, expert_verified_at timestamptz, average_rating numeric,
  rating_count bigint, updated_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
  SELECT p.user_id, p.username, p.full_name, p.profession, p.bio,
         p.profile_picture_url, p.state_name, p.lga_name, p.area,
         p.is_expert, p.expert_verified_at, p.average_rating,
         p.rating_count, p.updated_at
  FROM public.profiles p
  WHERE lower(p.username) = lower(_username)
    AND p.public_profile_enabled = true
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_expert(_slug text)
RETURNS TABLE (
  user_id uuid, username text, full_name text, profession text, bio text,
  profile_picture_url text, average_rating numeric, state_name text, area text,
  lga_name text, expert_level text, portfolio_link text, skill_category text,
  years_experience integer, is_verified_expert boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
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
    AND p.public_profile_enabled = true
    AND (p.user_id::text = _slug OR p.username = _slug)
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_experts()
RETURNS TABLE (
  user_id uuid, username text, full_name text, profession text, bio text,
  profile_picture_url text, state_name text, average_rating numeric,
  rating_count bigint, skill_category text, years_experience integer,
  expert_verified_at timestamptz, updated_at timestamptz,
  is_verified_expert boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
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
    AND p.public_profile_enabled = true
    AND NULLIF(BTRIM(p.full_name), '') IS NOT NULL
    AND NULLIF(BTRIM(p.profession), '') IS NOT NULL
    AND (
      length(COALESCE(BTRIM(p.bio), '')) >= 60
      OR NULLIF(BTRIM(p.profile_picture_url), '') IS NOT NULL
    )
  ORDER BY p.updated_at DESC NULLS LAST
  LIMIT 100;
$function$;

-- Preserve the curated profile projection for public marketplace cards such as
-- gig sellers. The SEO profile route uses a separate opt-in-only lookup below.
CREATE OR REPLACE FUNCTION public.get_public_profile_by_id(_user_id uuid)
RETURNS TABLE (
  user_id uuid, username text, full_name text, profession text, bio text,
  profile_picture_url text, state_name text, lga_name text, area text,
  is_expert boolean, expert_verified_at timestamptz, average_rating numeric,
  rating_count integer, skill_category text, years_experience integer,
  updated_at timestamptz, is_verified_expert boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.get_public_profile_by_id_for_seo(_user_id uuid)
RETURNS TABLE (
  user_id uuid, username text, full_name text, profession text, bio text,
  profile_picture_url text, state_name text, lga_name text, area text,
  is_expert boolean, expert_verified_at timestamptz, average_rating numeric,
  rating_count integer, skill_category text, years_experience integer,
  updated_at timestamptz, is_verified_expert boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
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
    AND p.public_profile_enabled = true
  LIMIT 1;
$function$;

GRANT EXECUTE ON FUNCTION public.get_public_profile_by_id_for_seo(uuid) TO anon, authenticated;

-- Re-ping search engines when the owner changes public visibility.
DROP TRIGGER IF EXISTS indexnow_profiles_update ON public.profiles;
CREATE TRIGGER indexnow_profiles_update
AFTER UPDATE OF username, is_expert, full_name, bio, profession,
  profile_picture_url, country_code, state_name, public_profile_enabled
ON public.profiles
FOR EACH ROW
WHEN (
  OLD.username IS DISTINCT FROM NEW.username
  OR OLD.is_expert IS DISTINCT FROM NEW.is_expert
  OR OLD.full_name IS DISTINCT FROM NEW.full_name
  OR OLD.bio IS DISTINCT FROM NEW.bio
  OR OLD.profession IS DISTINCT FROM NEW.profession
  OR OLD.profile_picture_url IS DISTINCT FROM NEW.profile_picture_url
  OR OLD.country_code IS DISTINCT FROM NEW.country_code
  OR OLD.state_name IS DISTINCT FROM NEW.state_name
  OR OLD.public_profile_enabled IS DISTINCT FROM NEW.public_profile_enabled
)
EXECUTE FUNCTION public.notify_indexnow_on_content_change();
