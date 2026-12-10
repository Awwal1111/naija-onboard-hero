-- Return seller LGA and community/area so marketplace location filters
-- can filter gigs using the seller's actual profile location.
DROP FUNCTION IF EXISTS public.get_personalized_gigs(uuid, integer, integer);

CREATE FUNCTION public.get_personalized_gigs(
  p_user_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_state text DEFAULT NULL,
  p_community text DEFAULT NULL
)
RETURNS TABLE(
  id uuid,
  title text,
  description text,
  price numeric,
  category text,
  photo_urls text[],
  status text,
  created_at timestamptz,
  boost_amount numeric,
  seller_id uuid,
  seller_name text,
  seller_picture text,
  seller_rating numeric,
  seller_is_expert boolean,
  seller_is_premium boolean,
  seller_state text,
  seller_lga text,
  seller_area text,
  average_rating numeric,
  review_count integer,
  relevance_score numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_state text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not authorized to search gigs for another account';
  END IF;

  SELECT p.state_name INTO v_user_state
  FROM public.profiles p
  WHERE p.user_id = p_user_id;

  RETURN QUERY
  SELECT
    js.id,
    js.title,
    js.description,
    js.price,
    js.category,
    js.photo_urls,
    js.status,
    js.created_at,
    COALESCE(js.boost_amount, 0::numeric),
    js.user_id,
    p.full_name,
    p.profile_picture_url,
    COALESCE(p.average_rating, 0::numeric),
    COALESCE(p.is_expert, false),
    COALESCE(p.is_premium, false),
    p.state_name,
    p.lga_name,
    p.area,
    COALESCE(js.average_rating, 0::numeric),
    COALESCE(js.review_count, 0),
    (
      CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 100 ELSE 0 END +
      COALESCE(js.boost_amount, 0) * 2 +
      CASE WHEN p.is_expert THEN 20 ELSE 0 END +
      CASE WHEN p.state_name = v_user_state THEN 10 ELSE 0 END +
      COALESCE(p.average_rating, 0) * 4 +
      COALESCE(js.average_rating, 0) * 4
    )::numeric
  FROM public.jobs_services js
  LEFT JOIN public.profiles p ON p.user_id = js.user_id
  WHERE js.status = 'active'
    AND js.user_id <> p_user_id
    AND (
      NULLIF(trim(p_state), '') IS NULL
      OR lower(regexp_replace(COALESCE(p.state_name, ''), '[^a-z0-9]', '', 'g')) =
         lower(regexp_replace(trim(p_state), '[^a-z0-9]', '', 'g'))
    )
    AND (
      NULLIF(trim(p_community), '') IS NULL
      OR strpos(
        lower(regexp_replace(COALESCE(p.lga_name, ''), '[^a-z0-9]', '', 'g')),
        lower(regexp_replace(trim(p_community), '[^a-z0-9]', '', 'g'))
      ) > 0
      OR strpos(
        lower(regexp_replace(COALESCE(p.area, ''), '[^a-z0-9]', '', 'g')),
        lower(regexp_replace(trim(p_community), '[^a-z0-9]', '', 'g'))
      ) > 0
    )
  ORDER BY
    (CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 1 ELSE 0 END) DESC,
    COALESCE(js.boost_amount, 0) DESC,
    (
      CASE WHEN p.is_premium = true AND p.premium_expires_at > NOW() THEN 100 ELSE 0 END +
      COALESCE(js.boost_amount, 0) * 2 +
      CASE WHEN p.is_expert THEN 20 ELSE 0 END +
      CASE WHEN p.state_name = v_user_state THEN 10 ELSE 0 END +
      COALESCE(p.average_rating, 0) * 4 +
      COALESCE(js.average_rating, 0) * 4
    ) DESC,
    js.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.get_personalized_gigs(uuid, integer, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_personalized_gigs(uuid, integer, integer, text, text) TO authenticated;
