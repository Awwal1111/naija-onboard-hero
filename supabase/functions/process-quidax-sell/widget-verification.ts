/**
 * Pure checks for the Quidax Ramp Widget cash-out.
 *
 * The widget's `onReceiveWalletDetails` callback runs in the customer's browser, so its address
 * and amount are only a CLAIM. The master wallet may be used only when Quidax's own server-side
 * record for our reference agrees with that claim. Anything that cannot be proven fails closed
 * and the withdrawal is held for review; no funds are sent.
 */

export type WidgetClaim = { walletAddress?: unknown; amount?: unknown; network?: unknown };
export type WidgetExpected = { reference: string; usdtAmount: string; network: "celo" };

export type WidgetVerdict =
  | { ok: true; address: string }
  | { ok: false; reason: string; detail?: Record<string, unknown> };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const AMOUNT_TOLERANCE = 0.000001;

const cleanAddress = (v: unknown): string => (typeof v === "string" && ADDRESS.test(v.trim()) ? v.trim().toLowerCase() : "");
const sameAmount = (a: unknown, b: unknown): boolean => {
  const x = Number(a), y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) && x > 0 && Math.abs(x - y) <= AMOUNT_TOLERANCE;
};

/** The deposit address Quidax reports for the transaction, if it reports one at all. */
export function providerDepositAddress(t: any): string {
  const candidates = [
    t?.crypto_deposit?.address, t?.crypto_deposit?.wallet_address, t?.crypto_deposit?.deposit_address,
    t?.deposit_address, t?.wallet_address, t?.address,
  ];
  for (const c of candidates) { const a = cleanAddress(c); if (a) return a; }
  return "";
}

/** Field names only (never values), so a held withdrawal shows what Quidax actually returns. */
export function providerShape(t: any): Record<string, string[]> {
  const keys = (o: any) => (o && typeof o === "object" ? Object.keys(o).slice(0, 40) : []);
  return { transaction: keys(t), crypto_deposit: keys(t?.crypto_deposit), fiat_payout: keys(t?.fiat_payout) };
}

export function verifyWidgetClaim(
  expected: WidgetExpected,
  claim: WidgetClaim,
  provider: any,
  platformAddresses: string[],
): WidgetVerdict {
  const claimed = cleanAddress(claim.walletAddress);
  if (!claimed) return { ok: false, reason: "claim_invalid_address" };
  if (String(claim.network ?? "").toLowerCase() !== expected.network) {
    return { ok: false, reason: "claim_network_mismatch", detail: { claimed_network: String(claim.network ?? "").slice(0, 20) } };
  }
  if (!sameAmount(claim.amount, expected.usdtAmount)) {
    return { ok: false, reason: "claim_amount_mismatch", detail: { claimed_amount: String(claim.amount ?? "").slice(0, 30) } };
  }
  if (platformAddresses.map((a) => a.toLowerCase()).includes(claimed)) {
    return { ok: false, reason: "claim_is_platform_wallet" };
  }

  if (!provider || typeof provider !== "object") return { ok: false, reason: "provider_record_missing" };
  if (provider.merchant_reference !== expected.reference) return { ok: false, reason: "provider_reference_mismatch" };
  if (String(provider.status ?? "").toLowerCase() !== "pending") {
    return { ok: false, reason: "provider_status_unexpected", detail: { provider_status: String(provider.status ?? "").slice(0, 40) } };
  }
  if (provider.from_currency && String(provider.from_currency).toLowerCase() !== "usdt") return { ok: false, reason: "provider_currency_mismatch" };
  if (provider.to_currency && String(provider.to_currency).toLowerCase() !== "ngn") return { ok: false, reason: "provider_currency_mismatch" };
  if (provider.from_amount !== undefined && provider.from_amount !== null && !sameAmount(provider.from_amount, expected.usdtAmount)) {
    return { ok: false, reason: "provider_amount_mismatch" };
  }
  const providerNetwork = String(provider.network ?? provider.crypto_deposit?.network ?? "").toLowerCase();
  if (providerNetwork && providerNetwork !== expected.network) return { ok: false, reason: "provider_network_mismatch" };
  if (provider.crypto_deposit?.tx_hash || provider.crypto_deposit?.transaction_hash || provider.crypto_deposit?.txid) {
    return { ok: false, reason: "provider_already_has_deposit" };
  }

  const reported = providerDepositAddress(provider);
  if (!reported) return { ok: false, reason: "provider_address_unverifiable", detail: { shape: providerShape(provider) } };
  if (reported !== claimed) return { ok: false, reason: "provider_address_mismatch" };
  return { ok: true, address: claimed };
}
