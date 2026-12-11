/** NaijaLancers credits and debits NC at a 1:1 NGN reference value. */
export function ngnToNc(ngn: number): number {
  if (!Number.isFinite(ngn) || ngn <= 0) {
    throw new Error("A positive, finite NGN payout is required.");
  }
  return Math.round((ngn + Number.EPSILON) * 100) / 100;
}
