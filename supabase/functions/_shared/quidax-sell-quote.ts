export type QuidaxSellLimits = { min: number; max: number; interval: string };
export type QuidaxSellQuote = { payout: number; fee: number };

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function fetchQuidaxSellLimits(
  baseUrl: string,
  privateKey: string,
  fetcher: FetchLike = fetch,
): Promise<QuidaxSellLimits> {
  if (!privateKey) throw new Error("Quidax quote service is not configured.");
  const response = await fetcher(baseUrl + "/purchase_limits/sell?token_symbol=usdt", {
    headers: { accept: "application/json", "x-private-key": privateKey },
    signal: AbortSignal.timeout(12000),
  });
  const raw = await response.text();
  let result: any;
  try { result = JSON.parse(raw); } catch { throw new Error("Quidax returned invalid sell limits."); }
  const min = Number(result?.data?.min_value);
  const max = Number(result?.data?.max_value);
  if (!response.ok || result?.status !== "ok" || !Number.isFinite(min) || min <= 0 ||
      !Number.isFinite(max) || max < min) {
    throw new Error(result?.message || "Quidax sell limits are unavailable.");
  }
  return { min, max, interval: String(result?.data?.interval || "") };
}

export async function fetchQuidaxSellQuote(
  baseUrl: string,
  privateKey: string,
  tokenAmount: number,
  network = "celo",
  fetcher: FetchLike = fetch,
): Promise<QuidaxSellQuote> {
  if (!Number.isFinite(tokenAmount) || tokenAmount <= 0) throw new Error("Enter a valid USDT amount.");
  const url = new URL(baseUrl + "/purchase_quotes/sell");
  url.searchParams.set("token", "usdt");
  url.searchParams.set("currency", "ngn");
  url.searchParams.set("token_amount", tokenAmount.toFixed(8));
  url.searchParams.set("token_network", network);
  const response = await fetcher(url, {
    headers: { accept: "application/json", "x-private-key": privateKey },
    signal: AbortSignal.timeout(12000),
  });
  const raw = await response.text();
  let result: any;
  try { result = JSON.parse(raw); } catch { throw new Error("Quidax returned an invalid sell quote."); }
  const payout = Number(result?.data?.to_amount);
  const fee = Number(result?.data?.fee ?? 0);
  if (!response.ok || result?.status !== "ok" || !Number.isFinite(payout) ||
      payout <= 0 || !Number.isFinite(fee) || fee < 0) {
    throw new Error(result?.message || "A live naira quote is unavailable.");
  }
  // Quidax's to_amount is already net of fee; never subtract fee again.
  return { payout, fee };
}

export async function quoteQuidaxSellForNgn(
  baseUrl: string,
  privateKey: string,
  targetNgn: number,
  network = "celo",
  fetcher: FetchLike = fetch,
): Promise<{ tokenAmount: number; quote: QuidaxSellQuote; limits: QuidaxSellLimits; minimumNgn: number }> {
  if (!Number.isFinite(targetNgn) || targetNgn <= 0) throw new Error("Enter a valid naira amount.");
  const limits = await fetchQuidaxSellLimits(baseUrl, privateKey, fetcher);
  const minimum = await fetchQuidaxSellQuote(baseUrl, privateKey, limits.min, network, fetcher);
  if (targetNgn < minimum.payout) {
    throw new Error(`The current minimum is approximately ₦${Math.ceil(minimum.payout).toLocaleString("en-NG")}.`);
  }
  let tokenAmount = (targetNgn / minimum.payout) * limits.min;
  if (!Number.isFinite(tokenAmount) || tokenAmount < limits.min || tokenAmount > limits.max) {
    throw new Error("This naira amount is outside Quidax's current sell limits.");
  }
  let quote = minimum;
  for (let attempt = 0; attempt < 4; attempt++) {
    tokenAmount = Number(tokenAmount.toFixed(8));
    if (tokenAmount < limits.min || tokenAmount > limits.max) {
      throw new Error("This naira amount is outside Quidax's current sell limits.");
    }
    quote = await fetchQuidaxSellQuote(baseUrl, privateKey, tokenAmount, network, fetcher);
    const ratio = targetNgn / quote.payout;
    if (Math.abs(1 - ratio) <= 0.005) {
      return { tokenAmount, quote, limits, minimumNgn: minimum.payout };
    }
    if (attempt === 3) break;
    tokenAmount *= ratio;
  }
  throw new Error("Quidax could not match that naira amount closely enough. Try a slightly different amount.");
}
