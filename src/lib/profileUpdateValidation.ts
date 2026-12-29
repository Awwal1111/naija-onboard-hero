/**
 * Client-side defense in depth for profile edits.
 *
 * The database must independently enforce the same ownership and sensitive-field
 * rules. Never treat this allowlist as a replacement for RLS or server checks.
 */
const USER_EDITABLE_PROFILE_FIELDS = new Set([
  'full_name',
  'bio',
  'profession',
  'profile_picture_url',
  'phone_number',
  'country_code',
  'state_name',
  'lga_name',
  'area',
  'whatsapp_number',
  'facebook_url',
  'google_meet_link',
  'sms_job_alerts',
  'open_to_work',
  'user_mode',
  'onboarding_completed',
  'public_profile_enabled',
]);

export function validateUserProfileUpdates(
  updates: object,
): string | null {
  const keys = Object.keys(updates);

  if (keys.length === 0) {
    return 'No profile changes provided';
  }

  const blocked = keys.filter((key) => !USER_EDITABLE_PROFILE_FIELDS.has(key));
  if (blocked.length > 0) {
    return `These profile fields cannot be updated here: ${blocked.join(', ')}`;
  }

  return null;
}
