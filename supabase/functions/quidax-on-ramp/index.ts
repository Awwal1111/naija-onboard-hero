import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const QUIDAX_PUBLIC_KEY = Deno.env.get("QUIDAX_PUBLIC_KEY") || "";
const QUIDAX_PRIVATE_KEY = Deno.env.get("QUIDAX_PRIVATE_KEY")!;
const QUIDAX_BASE_URL = "https://ramp-be.quidax.io/api/v1/merchants";
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
async function fetchSellLimits() {
  const response = await fetch(QUIDAX_BASE_URL + '/purchase_limits/sell?token_symbol=usdt', { headers: { accept: 'application/json', 'x-private-key': QUIDAX_PRIVATE_KEY }, signal: AbortSignal.timeout(12000) });
  const raw = await response.text(); let result: any;
  try { result = JSON.parse(raw); } catch { throw new Error('Quidax returned invalid sell limits.'); }
  const min = Number(result?.data?.min_value); const max = Number(result?.data?.max_value);
  if (!response.ok || result?.status !== 'ok' || !Number.isFinite(min) || min <= 0 || !Number.isFinite(max) || max < min) throw new Error(result?.message || 'Quidax sell limits are unavailable.');
  return { min, max, interval: String(result?.data?.interval || '') };
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.slice(7));
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const action = body?.action;

    if (action === "get_off_ramp_transaction") {
      const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
      if (!reference || reference.length > 200) return json({ error: "A valid transaction reference is required" }, 400);
      if (!QUIDAX_PRIVATE_KEY) return json({ error: "Merchant API is not configured" }, 503);

      const { data: localTx, error: localError } = await supabase
        .from("quidax_transactions")
        .select("reference, transaction_type, status, fiat_amount, fiat_currency, token, token_amount, quidax_data")
        .eq("reference", reference).eq("user_id", user.id).eq("transaction_type", "off_ramp").maybeSingle();
      if (localError) {
        console.error("[QUIDAX_VERIFY] Local transaction lookup failed");
        return json({ error: "Could not verify local transaction ownership" }, 500);
      }
      if (!localTx) return json({ error: "Transaction not found for this account" }, 404);

      const qd = localTx.quidax_data && typeof localTx.quidax_data === "object" ? localTx.quidax_data as Record<string, unknown> : {};
      const providerReference = typeof qd.merchant_reference === "string" ? qd.merchant_reference.trim() : "";
      if (!providerReference) {
        return json({
          verified: false,
          code: "QUIDAX_PROVIDER_REFERENCE_MISSING",
          message: "This local withdrawal record does not contain the Quidax merchant_reference. No provider request was made; support reconciliation is required.",
          local_status: localTx.status,
          reference,
          read_only: true,
          funds_moved: false,
          nc_deducted: false,
        }, 409);
      }

      const response = await fetch(`${QUIDAX_BASE_URL}/off_ramp_transaction/${encodeURIComponent(providerReference)}`, {
        method: "GET",
        headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
        signal: AbortSignal.timeout(15000),
      });
      const raw = await response.text();
      let provider: any = null;
      try { provider = JSON.parse(raw); } catch { provider = null; }

      if (!response.ok) {
        const message = typeof provider?.message === "string" ? provider.message : "Quidax verification request failed";
        return json({ verified: false, provider_http_status: response.status, provider_message: message, local_status: localTx.status, reference }, response.status === 404 ? 404 : 502);
      }
      const d = provider?.data ?? {};
      return json({
        verified: provider?.status === "ok" && !!d?.merchant_reference,
        provider_status: provider?.status ?? null,
        merchant_reference: d?.merchant_reference ?? providerReference,
        transaction_status: d?.status ?? null,
        from_currency: d?.from_currency ?? null,
        to_currency: d?.to_currency ?? null,
        from_amount: d?.from_amount ?? null,
        to_amount: d?.to_amount ?? null,
        network: d?.network ?? null,
        error_message: d?.error_message ?? null,
        crypto_deposit_status: d?.crypto_deposit?.status ?? null,
        fiat_payout_status: d?.fiat_payout?.status ?? null,
        local_status: localTx.status,
        reference,
        read_only: true, funds_moved: false, nc_deducted: false,
      });
    }

    switch (action) {
      case "get_sell_limits": {
        if (!QUIDAX_PRIVATE_KEY) return json({ error: "Quidax quote service is not configured." }, 503);
        try {
          const limits = await fetchSellLimits();
          const url = new URL(QUIDAX_BASE_URL + "/purchase_quotes/sell");
          url.searchParams.set("token", "usdt"); url.searchParams.set("currency", "ngn");
          url.searchParams.set("token_amount", limits.min.toFixed(8)); url.searchParams.set("token_network", "celo");
          const response = await fetch(url, { headers: { accept: "application/json", "x-private-key": QUIDAX_PRIVATE_KEY }, signal: AbortSignal.timeout(12000) });
          const raw = await response.text(); let quote: any;
          try { quote = JSON.parse(raw); } catch { throw new Error("Could not calculate minimum Naira payout."); }
          const minimumNgn = Number(quote?.data?.to_amount);
          if (!response.ok || quote?.status !== "ok" || !Number.isFinite(minimumNgn) || minimumNgn <= 0) throw new Error(quote?.message || "Could not calculate minimum Naira payout.");
          return json({ minimum_token_amount: limits.min, maximum_token_amount: limits.max, minimum_ngn: minimumNgn, interval: limits.interval, currency: "NGN" });
        } catch (error) { return json({ error: error instanceof Error ? error.message : "Could not load Quidax sell limits." }, 502); }
      }

      case "get_sell_quote": {
        const targetNgn = Number(body?.targetNgn);
        const network = typeof body?.network === "string" ? body.network.toLowerCase() : "celo";
        const allowedNetworks = new Set(["celo", "polygon", "erc20", "bep20", "lsk", "solana", "base", "ton", "trc20"]);
        if (!Number.isFinite(targetNgn) || targetNgn <= 0 || targetNgn > 100000000) {
          return json({ error: "Enter a valid naira amount within the current Quidax sell limits." }, 400);
        }
        if (!allowedNetworks.has(network)) return json({ error: "Unsupported settlement network." }, 400);
        if (!QUIDAX_PRIVATE_KEY) return json({ error: "Quidax quote service is not configured." }, 503);
        const getQuote = async (tokenAmount: number) => {
          const url = new URL(`${QUIDAX_BASE_URL}/purchase_quotes/sell`);
          url.searchParams.set("token", "usdt");
          url.searchParams.set("currency", "ngn");
          url.searchParams.set("token_amount", tokenAmount.toFixed(8));
          url.searchParams.set("token_network", network);
          const response = await fetch(url, {
            headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
            signal: AbortSignal.timeout(12000),
          });
          const raw = await response.text();
          let result: any;
          try { result = JSON.parse(raw); } catch { throw new Error("Quidax returned an invalid quote."); }
          if (!response.ok || result?.status !== "ok") throw new Error(result?.message || "A live naira quote is unavailable.");
          const payout = Number(result?.data?.to_amount);
          const fee = Number(result?.data?.fee ?? 0);
          if (!Number.isFinite(payout) || payout <= 0 || !Number.isFinite(fee) || fee < 0) throw new Error("Quidax returned an invalid naira quote.");
          return { payout, fee };
        };
        try {
          const limits = await fetchSellLimits();
          const unit = await getQuote(limits.min);
          if (targetNgn < unit.payout) {
            return json({ error: `The current minimum is approximately ₦${Math.ceil(unit.payout).toLocaleString("en-NG")}.`, minimum_ngn: unit.payout, minimum_token_amount: limits.min }, 400);
          }
          let tokenAmount = (targetNgn / unit.payout) * limits.min;
          if (!Number.isFinite(tokenAmount) || tokenAmount < limits.min || tokenAmount > limits.max) {
            return json({ error: "This naira amount is outside Quidax's current sell limits." }, 400);
          }
          let quote = unit;
          let converged = false;
          for (let attempt = 0; attempt < 3; attempt++) {
            tokenAmount = Number(tokenAmount.toFixed(8));
            quote = await getQuote(tokenAmount);
            const ratio = targetNgn / quote.payout;
            if (Math.abs(1 - ratio) <= 0.005) {
              converged = true;
              break;
            }
            if (attempt === 2) break;
            tokenAmount *= ratio;
            if (!Number.isFinite(tokenAmount) || tokenAmount < limits.min || tokenAmount > limits.max) {
              return json({ error: "This naira amount is outside Quidax's current sell limits." }, 400);
            }
          }
          if (!converged) return json({ error: "Quidax could not match that naira amount closely enough. Try a slightly different amount." }, 422);
          return json({
            fiat_currency: "NGN", requested_ngn: targetNgn, estimated_ngn: quote.payout,
            fee_ngn: quote.fee, token_amount: tokenAmount, minimum_ngn: unit.payout, minimum_token_amount: limits.min, maximum_token_amount: limits.max,
            network, quoted_at: new Date().toISOString(), expires_in_seconds: 60,
            fee_already_included: true,
          });
        } catch (error) {
          console.error("[QUIDAX_SELL_QUOTE]", error instanceof Error ? error.message : "quote failed");
          return json({ error: error instanceof Error ? error.message : "Could not calculate the naira payout." }, 502);
        }
      }

      case "create_sell_widget_session": {
        const targetNgn = Number(body?.targetNgn);
        const clientEstimate = Number(body?.estimatedNgn);
        const clientTokenAmount = Number(body?.tokenAmount);
        const network = typeof body?.network === "string" ? body.network.toLowerCase() : "celo";
        const quotedAt = Date.parse(String(body?.quotedAt || ""));
        if (!Number.isFinite(targetNgn) || targetNgn <= 0 || targetNgn > 100000000 ||
            !Number.isFinite(clientEstimate) || clientEstimate <= 0 ||
            !Number.isFinite(clientTokenAmount) || clientTokenAmount <= 0 || clientTokenAmount > 100000 ||
            !Number.isFinite(quotedAt) || Date.now() - quotedAt > 60000 || Date.now() < quotedAt) {
          return json({ error: "Your naira estimate expired or the amount is invalid. Please get a fresh estimate." }, 400);
        }
        const allowedNetworks = new Set(["celo", "polygon", "erc20", "bep20", "lsk", "solana", "base", "ton", "trc20"]);
        if (!allowedNetworks.has(network)) return json({ error: "Unsupported settlement network." }, 400);
        if (!QUIDAX_PUBLIC_KEY || !QUIDAX_PRIVATE_KEY) return json({ error: "Quidax Ramp is not configured." }, 503);
        const getQuote = async (tokenAmount: number) => {
          const quoteUrl = new URL(`${QUIDAX_BASE_URL}/purchase_quotes/sell`);
          quoteUrl.searchParams.set("token", "usdt");
          quoteUrl.searchParams.set("currency", "ngn");
          quoteUrl.searchParams.set("token_amount", tokenAmount.toFixed(8));
          quoteUrl.searchParams.set("token_network", network);
          const response = await fetch(quoteUrl, {
            headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
            signal: AbortSignal.timeout(12000),
          });
          const raw = await response.text();
          let result: any;
          try { result = JSON.parse(raw); } catch { throw new Error("Could not refresh the naira estimate."); }
          if (!response.ok || result?.status !== "ok") throw new Error(result?.message || "Could not refresh the naira estimate.");
          const payout = Number(result?.data?.to_amount);
          const fee = Number(result?.data?.fee ?? 0);
          if (!Number.isFinite(payout) || payout <= 0 || !Number.isFinite(fee) || fee < 0) throw new Error("Quidax returned an invalid naira estimate.");
          return { payout, fee };
        };
        let freshTokenAmount = clientTokenAmount;
        let freshQuote: { payout: number; fee: number } | null = null;
        try {
          const limits = await fetchSellLimits();
          const unit = await getQuote(limits.min);
          if (targetNgn < unit.payout) {
            return json({ error: `The current minimum is approximately ₦${Math.ceil(unit.payout).toLocaleString("en-NG")}.`, minimum_ngn: unit.payout, minimum_token_amount: limits.min }, 400);
          }
          freshTokenAmount = (targetNgn / unit.payout) * limits.min;
          if (!Number.isFinite(freshTokenAmount) || freshTokenAmount < limits.min || freshTokenAmount > limits.max) {
            return json({ error: "This naira amount is outside Quidax's current sell limits." }, 400);
          }
          let converged = false;
          for (let attempt = 0; attempt < 4; attempt++) {
            freshTokenAmount = Number(freshTokenAmount.toFixed(8));
            freshQuote = await getQuote(freshTokenAmount);
            const ratio = targetNgn / freshQuote.payout;
            if (Math.abs(1 - ratio) <= 0.005) { converged = true; break; }
            if (attempt === 3) break;
            freshTokenAmount *= ratio;
            if (!Number.isFinite(freshTokenAmount) || freshTokenAmount < limits.min || freshTokenAmount > limits.max) {
              return json({ error: "This naira amount is outside Quidax's current sell limits." }, 400);
            }
          }
          if (!converged || !freshQuote) {
            return json({ error: "Quidax could not refresh an estimate close enough to your requested amount. Please try again." }, 422);
          }
        } catch (error) {
          console.error("[QUIDAX_WIDGET_SESSION_QUOTE]", error instanceof Error ? error.message : "quote failed");
          return json({ error: error instanceof Error ? error.message : "Could not refresh the naira estimate." }, 502);
        }
        const freshNgn = freshQuote.payout;
        if (Math.abs(freshNgn - clientEstimate) / clientEstimate > 0.01 ||
            Math.abs(freshTokenAmount - clientTokenAmount) / clientTokenAmount > 0.01) {
          return json({ code: "QUOTE_CHANGED", requires_review: true, estimated_ngn: freshNgn,
            token_amount: freshTokenAmount, fee_ngn: freshQuote.fee, quoted_at: new Date().toISOString(),
            message: "The naira rate changed. Review the updated estimate before continuing." }, 409);
        }
        const reference = `NLQW_${user.id.slice(0, 8)}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
        const { error: insertError } = await supabase.from("quidax_transactions").insert({
          user_id: user.id, transaction_type: "off_ramp", reference,
          fiat_amount: freshNgn, fiat_currency: "NGN", token: "USDT",
          token_amount: freshTokenAmount, status: "pending",
          quidax_data: {
            provider: "quidax_widget", mode: "sell", network,
            requested_fiat_amount: targetNgn, quoted_token_amount: freshTokenAmount,
            quoted_fiat_amount: freshNgn, quote_fee_ngn: freshQuote.fee,
            quote_verified_at: new Date().toISOString(), created_at: new Date().toISOString(),
            amount_pending_from_provider: true,
          },
        });
        if (insertError) {
          console.error("[QUIDAX_WIDGET] Could not create sell session:", insertError.message);
          return json({ error: "Could not start your bank cash-out. Please try again." }, 500);
        }
        return json({ publicKey: QUIDAX_PUBLIC_KEY, reference, tokenAmount: freshTokenAmount, network, estimatedNgn: freshNgn });
      }

      case "get_payment_methods": {
        const response = await fetch(`${QUIDAX_BASE_URL}/payment_methods?currency=ngn&side=on_ramp`, {
          headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
        });
        return new Response(await response.text(), { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      case "get_purchase_limits": {
        const response = await fetch(`${QUIDAX_BASE_URL}/purchase_limits/buy?currency_symbol=ngn`, {
          headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
        });
        return new Response(await response.text(), { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      case "get_quote": {
        const fiatAmount = Number(body?.fiatAmount);
        if (!Number.isFinite(fiatAmount) || fiatAmount <= 0) return json({ error: "Invalid fiat amount" }, 400);
        const response = await fetch(`${QUIDAX_BASE_URL}/purchase_quotes/buy?currency=ngn&token=usdt&fiat_amount=${encodeURIComponent(String(fiatAmount))}&token_network=celo`, {
          headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
        });
        return new Response(await response.text(), { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      case "initiate_purchase": {
        const fiatAmount = Number(body?.fiatAmount);
        const walletAddress = typeof body?.walletAddress === "string" ? body.walletAddress.trim() : "";
        if (!Number.isFinite(fiatAmount) || fiatAmount <= 0 || !walletAddress) return json({ error: "Missing or invalid purchase parameters" }, 400);
        if (!QUIDAX_PRIVATE_KEY) return json({ error: "Merchant API is not configured" }, 503);
        const { data: profile } = await supabase.from("profiles").select("full_name, email").eq("user_id", user.id).single();
        const requestBody = {
          from_currency: "ngn", to_currency: "usdt", from_amount: String(fiatAmount),
          merchant_reference: `NL_${Date.now()}_${user.id.slice(0, 8)}`,
          customer: {
            email: user.email || profile?.email || "user@naijalancers.name.ng",
            first_name: profile?.full_name?.split(" ")[0] || "User",
            last_name: profile?.full_name?.split(" ").slice(1).join(" ") || "NaijaLancers",
          },
          wallet_address: { address: walletAddress, network: "celo" },
        };
        const response = await fetch(`${QUIDAX_BASE_URL}/on_ramp_transactions/initiate`, {
          method: "POST",
          headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY, "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
        });
        const raw = await response.text();
        let data: any;
        try { data = JSON.parse(raw); } catch { return json({ error: "Quidax returned an invalid response" }, 502); }
        if (!response.ok) return json({ error: data?.message || data?.error || "Quidax purchase request failed" }, response.status);
        if (data?.data?.reference) {
          const { error: insertError } = await supabase.from("quidax_transactions").insert({
            user_id: user.id, transaction_type: "on_ramp", reference: data.data.reference,
            fiat_amount: fiatAmount, fiat_currency: "NGN", token: "USDT",
            wallet_address: walletAddress, status: "pending", quidax_data: data.data,
          });
          if (insertError) console.error("[QUIDAX_ON_RAMP] Could not save transaction record");
        }
        return json(data, response.status);
      }
      case "get_transaction_status": {
        const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
        if (!reference || reference.length > 200) return json({ error: "Missing or invalid reference" }, 400);
        const response = await fetch(`${QUIDAX_BASE_URL}/on_ramp_transaction/${encodeURIComponent(reference)}`, {
          headers: { "accept": "application/json", "x-private-key": QUIDAX_PRIVATE_KEY },
        });
        return new Response(await response.text(), { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (error) {
    console.error("[QUIDAX_ON_RAMP] Request failed:", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Quidax request could not be completed" }, 500);
  }
});