/** Consistent human-readable identity for every NaijaLancers account type. */
export type DisplayNameProfile = { full_name?: string | null; username?: string | null };

export function getDisplayName(profile?: DisplayNameProfile | null, fallback = "NaijaLancers Member"): string {
  return profile?.full_name?.trim() || profile?.username?.trim() || fallback;
}
