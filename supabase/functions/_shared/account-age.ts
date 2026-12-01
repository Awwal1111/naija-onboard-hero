/** Server-side account-age guard for cash withdrawals.
 * Uses Supabase Auth's immutable user.created_at, never a client-supplied timestamp.
 */
export const WITHDRAWAL_ACCOUNT_AGE_MS = 24 * 60 * 60 * 1000;

export function getWithdrawalAccountAgeError(createdAt: string | undefined, now = Date.now()): string | null {
  const createdAtMs = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(createdAtMs) || createdAtMs > now) return 'Unable to verify account age. Please contact support.';
  const eligibleAt = createdAtMs + WITHDRAWAL_ACCOUNT_AGE_MS;
  if (now < eligibleAt) {
    const remainingHours = Math.ceil((eligibleAt - now) / (60 * 60 * 1000));
    return `Withdrawals are available 24 hours after account creation. Please try again in about ${remainingHours} hour(s).`;
  }
  return null;
}
