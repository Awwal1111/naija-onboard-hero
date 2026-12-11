import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { fetchQuidaxSellLimits, fetchQuidaxSellQuote, quoteQuidaxSellForNgn } from "./quidax-sell-quote.ts";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

Deno.test("reads live USDT sell limits and interval", async () => {
  const limits = await fetchQuidaxSellLimits("https://example.test", "secret", async () =>
    response({ status: "ok", data: { min_value: "2", max_value: "3000", interval: "daily" } }));
  assertEquals(limits, { min: 2, max: 3000, interval: "daily" });
});

Deno.test("rejects malformed or failed limits responses", async () => {
  await assertRejects(() => fetchQuidaxSellLimits("https://example.test", "secret", async () =>
    response({ status: "bad_request", message: "unavailable" }, 400)), Error, "unavailable");
});

Deno.test("uses Quidax net payout and does not subtract fee twice", async () => {
  const quote = await fetchQuidaxSellQuote("https://example.test", "secret", 10, "celo", async () =>
    response({ status: "ok", data: { fee: "50", to_amount: "15947.94" } }));
  assertEquals(quote, { payout: 15947.94, fee: 50 });
});

Deno.test("converts a naira target to a bounded USDT quote", async () => {
  const fetcher = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/purchase_limits/sell")) {
      return response({ status: "ok", data: { min_value: "2", max_value: "3000", interval: "daily" } });
    }
    const amount = Number(url.searchParams.get("token_amount"));
    return response({ status: "ok", data: { fee: "10", to_amount: String(amount * 1500 - 10) } });
  };
  const result = await quoteQuidaxSellForNgn("https://example.test", "secret", 14990, "celo", fetcher);
  assertEquals(result.tokenAmount >= 2 && result.tokenAmount <= 3000, true);
  assertEquals(Math.abs(result.quote.payout - 14990) / 14990 <= 0.005, true);
  assertEquals(result.limits.min, 2);
});

Deno.test("rejects targets below live minimum", async () => {
  const fetcher = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/purchase_limits/sell")) {
      return response({ status: "ok", data: { min_value: "2", max_value: "3000" } });
    }
    return response({ status: "ok", data: { fee: "0", to_amount: "3000" } });
  };
  await assertRejects(() => quoteQuidaxSellForNgn("https://example.test", "secret", 2500, "celo", fetcher), Error, "minimum");
});
