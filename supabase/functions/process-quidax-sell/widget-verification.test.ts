import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { providerDepositAddress, verifyWidgetClaim } from "./widget-verification.ts";

const REF = "NLQM_abc12345_deadbeef";
const ADDR = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const MASTER = "0x3333333333333333333333333333333333333333";
const expected = { reference: REF, usdtAmount: "3.500000", network: "celo" as const };
const claim = { walletAddress: ADDR, amount: "3.5", network: "CELO" };
const provider = (over: Record<string, unknown> = {}) => ({
  merchant_reference: REF, status: "pending", from_currency: "usdt", to_currency: "ngn",
  from_amount: "3.5", network: "celo", crypto_deposit: { address: ADDR }, ...over,
});

Deno.test("sends only when Quidax itself reports the same address and amount", () => {
  assertEquals(verifyWidgetClaim(expected, claim, provider(), [MASTER]), { ok: true, address: ADDR });
});

Deno.test("a browser claim for a different address than Quidax reports is refused", () => {
  const v = verifyWidgetClaim(expected, { ...claim, walletAddress: OTHER }, provider(), [MASTER]);
  assertEquals(v.ok, false);
  assertEquals((v as any).reason, "provider_address_mismatch");
});

Deno.test("fails closed when Quidax does not report any deposit address", () => {
  const v = verifyWidgetClaim(expected, claim, provider({ crypto_deposit: {} }), [MASTER]);
  assertEquals((v as any).reason, "provider_address_unverifiable");
});

Deno.test("refuses a claimed amount that differs from what NC was reserved for", () => {
  const v = verifyWidgetClaim(expected, { ...claim, amount: "35" }, provider(), [MASTER]);
  assertEquals((v as any).reason, "claim_amount_mismatch");
});

Deno.test("refuses a wrong network or the platform's own wallet", () => {
  assertEquals((verifyWidgetClaim(expected, { ...claim, network: "bep20" }, provider(), [MASTER]) as any).reason, "claim_network_mismatch");
  assertEquals((verifyWidgetClaim(expected, { ...claim, walletAddress: MASTER }, provider(), [MASTER]) as any).reason, "claim_is_platform_wallet");
});

Deno.test("refuses a malformed address", () => {
  assertEquals((verifyWidgetClaim(expected, { ...claim, walletAddress: "0xabc" }, provider(), [MASTER]) as any).reason, "claim_invalid_address");
});

Deno.test("refuses when Quidax's record disagrees on reference, status, amount or already has a deposit", () => {
  assertEquals((verifyWidgetClaim(expected, claim, provider({ merchant_reference: "x" }), [MASTER]) as any).reason, "provider_reference_mismatch");
  assertEquals((verifyWidgetClaim(expected, claim, provider({ status: "completed" }), [MASTER]) as any).reason, "provider_status_unexpected");
  assertEquals((verifyWidgetClaim(expected, claim, provider({ from_amount: "9" }), [MASTER]) as any).reason, "provider_amount_mismatch");
  assertEquals((verifyWidgetClaim(expected, claim, provider({ crypto_deposit: { address: ADDR, tx_hash: "0xabc" } }), [MASTER]) as any).reason, "provider_already_has_deposit");
});

Deno.test("reads the address from the provider record in any documented spot", () => {
  assertEquals(providerDepositAddress({ deposit_address: ADDR }), ADDR);
  assertEquals(providerDepositAddress({ crypto_deposit: { wallet_address: ADDR.toUpperCase().replace("0X", "0x") } }), ADDR);
  assertEquals(providerDepositAddress({}), "");
});
