-- Staged only: do not apply until the frontend migration in this PR is ready.
-- Returns only the signed-in user's private profile projection. It deliberately
-- does not return the full profiles row or secrets such as transaction_pin.
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'full_name', p.full_name,
    'profession', p.profession,
    'bio', p.bio,
    'profile_picture_url', p.profile_picture_url,
    'phone_number', p.phone_number,
    'country_code', p.country_code,
    'state_name', p.state_name,
    'state_id', p.state_id,
    'lga_name', p.lga_name,
    'area', p.area,
    'is_expert', p.is_expert,
    'expert_verified_at', p.expert_verified_at,
    'wallet_balance', p.wallet_balance,
    'balance_withdrawable', p.balance_withdrawable,
    'balance_non_withdrawable', p.balance_non_withdrawable,
    'connections_count', p.connections_count,
    'average_rating', p.average_rating,
    'rating_count', p.rating_count,
    'referral_code', p.referral_code,
    'email_verified', p.email_verified,
    'phone_verified', p.phone_verified,
    'face_verified', p.face_verified,
    'created_at', p.created_at,
    'updated_at', p.updated_at,
    'premium_expires_at', p.premium_expires_at,
    'avg_response_time_seconds', p.avg_response_time_seconds,
    'account_type', p.account_type,
    'user_mode', p.user_mode,
    'onboarding_completed', p.onboarding_completed,
    'is_premium', p.is_premium,
    'verification_level', p.verification_level,
    'telegram_user_id', p.telegram_user_id,
    'telegram_username', p.telegram_username,
    'whatsapp_number', p.whatsapp_number,
    'facebook_url', p.facebook_url,
    'google_meet_link', p.google_meet_link,
    'sms_job_alerts', p.sms_job_alerts,
    'username', p.username,
    'business_name', p.business_name
  )
  FROM public.profiles AS p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
