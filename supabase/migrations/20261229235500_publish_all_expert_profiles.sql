CREATE OR REPLACE FUNCTION public.get_public_experts()
RETURNS TABLE(
  user_id uuid, username text, full_name text, profession text, bio text,
  profile_picture_url text, state_name text, average_rating numeric, rating_count bigint,
  skill_category text, years_experience integer, expert_verified_at timestamptz,
  updated_at timestamptz, is_verified_expert boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT p.user_id, p.username, p.full_name, p.profession, p.bio,
         p.profile_picture_url, p.state_name, p.average_rating, p.rating_count,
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
  ORDER BY p.updated_at DESC NULLS LAST
  LIMIT 200;
$function$;

UPDATE public.profiles
SET public_profile_enabled = true, updated_at = now()
WHERE is_expert = true AND public_profile_enabled IS DISTINCT FROM true;

INSERT INTO public.notifications (user_id, type, title, message, metadata)
SELECT p.user_id, 'system', 'Your expert profile is now discoverable',
       'Your NaijaLancers expert profile is now visible in the public expert directory so clients can find your services. You can turn public visibility off at any time in Settings → Public profile visibility. Your private account details, email, phone number and wallet information are not shown on your public profile.',
       jsonb_build_object('kind','expert_public_visibility_enabled','source','platform_visibility_rollout_2026_12_29','action_url','/settings')
FROM public.profiles p
WHERE p.is_expert = true AND p.public_profile_enabled = true
  AND NULLIF(BTRIM(p.full_name), '') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.user_id = p.user_id
      AND n.metadata->>'source' = 'platform_visibility_rollout_2026_12_29'
  );
