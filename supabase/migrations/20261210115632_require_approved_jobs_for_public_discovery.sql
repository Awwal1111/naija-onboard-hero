-- Keep user-submitted jobs out of every public discovery RPC until admin/AI moderation approves them.
-- The INSERT trigger deliberately forces user submissions to moderation_status='pending'.
-- These SECURITY DEFINER functions must enforce that state themselves.

CREATE OR REPLACE FUNCTION public.get_public_jobs()
RETURNS TABLE (
  id uuid,
  user_id uuid,
  title text,
  description text,
  budget_min numeric,
  budget_max numeric,
  job_type text,
  location text,
  status text,
  created_at timestamptz,
  required_skills text[],
  company_name text,
  poster_name text,
  poster_username text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT j.id, j.user_id, j.title, j.description, j.budget_min, j.budget_max,
         j.job_type, j.location, j.status, j.created_at,
         j.required_skills, j.company_name, p.full_name, p.username
  FROM public.job_posts j
  LEFT JOIN public.profiles p ON p.user_id = j.user_id
  WHERE j.status = 'open'
    AND j.moderation_status = 'approved'
  ORDER BY j.created_at DESC
  LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public.get_public_job(_job_id uuid)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  title text,
  description text,
  company_name text,
  location text,
  budget_min numeric,
  budget_max numeric,
  currency text,
  job_type text,
  required_skills text[],
  experience_level text,
  created_at timestamptz,
  application_deadline timestamptz,
  poster_name text,
  poster_username text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT j.id, j.user_id, j.title, j.description, j.company_name,
         j.location, j.budget_min, j.budget_max,
         j.currency, j.job_type, j.required_skills, j.experience_level,
         j.created_at, j.application_deadline,
         p.full_name, p.username
  FROM public.job_posts j
  LEFT JOIN public.profiles p ON p.user_id = j.user_id
  WHERE j.id = _job_id
    AND j.status = 'open'
    AND j.moderation_status = 'approved'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_personalized_job_posts(
  p_user_id uuid,
  p_limit int DEFAULT 20,
  p_offset int DEFAULT 0
)
RETURNS TABLE (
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
  applications_count int,
  views_count int,
  created_at timestamptz,
  user_id uuid,
  poster_name text,
  poster_picture text,
  poster_profession text,
  relevance_score numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_state text;
  v_user_lga text;
  v_user_profession text;
BEGIN
  -- This is a personalized discovery endpoint, not a public profile-probing API.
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
  ORDER BY relevance_score DESC, jp.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;


-- Personalized results may only be requested by the matching signed-in user.
REVOKE ALL ON FUNCTION public.get_personalized_job_posts(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_personalized_job_posts(uuid, integer, integer) TO authenticated;
