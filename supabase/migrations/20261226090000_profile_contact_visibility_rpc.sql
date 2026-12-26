-- Separate public profile presentation from contact details.
-- Public profile RPC keeps marketplace fields only. Contact fields are returned
-- exclusively to an authenticated, active Premium viewer who is connected to
-- the target member. The caller identity is always derived from auth.uid().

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
  is_verified_expert boolean,
  connections_count integer,
  created_at timestamptz,
  is_premium boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.user_id,
    p.username,
    p.full_name,
    p.profession,
    p.bio,
    p.profile_picture_url,
    p.state_name,
    p.lga_name,
    p.area,
    p.is_expert,
    p.expert_verified_at,
    p.average_rating,
    p.rating_count,
    (
      SELECT ea.skill_category
      FROM public.expert_applications ea
      WHERE ea.user_id = p.user_id
        AND ea.status = 'approved'
      ORDER BY ea.reviewed_at DESC NULLS LAST
      LIMIT 1
    ),
    (
      SELECT ea.years_experience
      FROM public.expert_applications ea
      WHERE ea.user_id = p.user_id
        AND ea.status = 'approved'
      ORDER BY ea.reviewed_at DESC NULLS LAST
      LIMIT 1
    ),
    p.updated_at,
    COALESCE(p.verification_status = 'verified', false),
    p.connections_count,
    p.created_at,
    COALESCE(
      p.is_premium IS TRUE
      AND (p.premium_expires_at IS NULL OR p.premium_expires_at > pg_catalog.now()),
      false
    )
  FROM public.profiles p
  WHERE p.user_id = _user_id
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_profile_by_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_profile_by_id(uuid) TO anon, authenticated;

-- Never trust a client-supplied viewer ID or frontend Premium flag. This
-- function derives the viewer from the authenticated JWT and rechecks both
-- active Premium entitlement and the connection relationship in PostgreSQL.
CREATE OR REPLACE FUNCTION public.get_profile_contact_details(_target_user_id uuid)
RETURNS TABLE (
  phone_number text,
  whatsapp_number text,
  google_meet_link text,
  facebook_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    target.phone_number,
    target.whatsapp_number,
    target.google_meet_link,
    target.facebook_url
  FROM public.profiles target
  WHERE auth.uid() IS NOT NULL
    AND target.user_id = _target_user_id
    AND target.user_id <> auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.profiles viewer
      WHERE viewer.user_id = auth.uid()
        AND viewer.is_premium IS TRUE
        AND (
          viewer.premium_expires_at IS NULL
          OR viewer.premium_expires_at > pg_catalog.now()
        )
    )
    AND EXISTS (
      SELECT 1
      FROM public.connections connection_row
      WHERE (
        connection_row.user1_id = auth.uid()
        AND connection_row.user2_id = target.user_id
      ) OR (
        connection_row.user1_id = target.user_id
        AND connection_row.user2_id = auth.uid()
      )
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_profile_contact_details(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_profile_contact_details(uuid) TO authenticated;
