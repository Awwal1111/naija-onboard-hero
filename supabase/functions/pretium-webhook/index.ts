import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const constantTimeEqual = (left: string, right: string): boolean => {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
};

// 1 USDT ≈ 1600 NC (matches the rest of the platform)
const NC_PER_USDT = 1600;
const USDT_PER_FIAT: Record<string, number> = {
  NGN: 1 / 1600, KES: 1 / 130, GHS: 1 / 12, UGX: 1 / 3800,
  MWK: 1 / 1700, CDF: 1 / 2800, ETB: 1 / 130,
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  try {
    const url = new URL(req.url);

    // This endpoint uses service-role credentials and can mutate wallet state.
    // Fail closed: an unset secret must never turn webhook authentication off.
    const expectedSecret = Deno.env.get("PRETIUM_WEBHOOK_SECRET")?.trim() || "";
    if (expectedSecret.length < 32) {
      console.error("[PRETIUM-WEBHOOK] PRETIUM_WEBHOOK_SECRET is missing or too short");
      return new Response("webhook unavailable", { status: 503, headers: corsHeaders });
    }
    const provided = url.searchParams.get("secret") ?? req.headers.get("x-webhook-secret") ?? "";
    if (!provided || !constantTimeEqual(provided, expectedSecret)) {
      console.warn("[PRETIUM-WEBHOOK] rejected: invalid webhook credential");
      return new Response("unauthorized", { status: 401, headers: corsHeaders });
    }

    const reference = url.searchParams.get("ref");
    if (!reference) return new Response("missing reference", { status: 400, headers: corsHeaders });
    const payload = await req.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return new Response("invalid payload", { status: 400, headers: corsHeaders });
    }

    const status = String(payload.status || "").toUpperCase();
    console.log("[PRETIUM-WEBHOOK] event received", { reference, status });

    const txCode = payload.transaction_code || null;
    const receipt = payload.receipt_number || null;
    const isReleased = payload.is_released === true;

    // Find the pretium row by reference (preferred) or transaction_code
    let q = supabase.from("pretium_transactions")
      .select("id, user_id, type, currency, fiat_amount, asset, asset_amount, status, metadata, transaction_code")
      .limit(1);
    if (reference) q = q.eq("reference", reference);
    else if (txCode) q = q.eq("transaction_code", txCode);
    const { data: rows } = await q;
    const row = rows?.[0];
    if (!row) {
      console.warn("[PRETIUM-WEBHOOK] no matching tx for ref/txCode");
      return new Response("ok", { headers: corsHeaders });
    }

    // Claim the on-ramp release atomically: only the first request that moves the row
    // to "released" may credit NC. A replayed or simultaneous webhook finds the row
    // already released and credits nothing.
    let claimedRelease = false;
    if (row.type === "onramp" && isReleased) {
      const { data: claimedRows } = await supabase.from("pretium_transactions")
        .update({ status: "released", updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .neq("status", "released")
        .select("id");
      claimedRelease = (claimedRows?.length ?? 0) > 0;
    }

    // Update the pretium tx itself
    const newStatus = isReleased ? "released" : (status === "COMPLETE" ? "complete" : status.toLowerCase() || row.status);
    await supabase.from("pretium_transactions").update({
      status: newStatus,
      receipt_number: receipt,
      is_released: isReleased || row.status === "released",
      transaction_code: txCode || (row as any).transaction_code,
      metadata: { ...(row.metadata || {}), webhook: payload, last_event_at: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    }).eq("id", row.id);

    // ===== Off-ramp NGN: mark wallet_transactions completed when COMPLETE =====
    if (row.type === "offramp" && status === "COMPLETE") {
      const { error: walletUpdateError } = await supabase.from("wallet_transactions").update({
        status: "completed",
        kind: "withdrawal",
        metadata: {
          ...(row.metadata || {}),
          provider: "pretium",
          receipt_number: receipt,
          transaction_code: txCode || row.transaction_code,
          completed_at: new Date().toISOString(),
          reconciliation_required: false,
        },
      }).eq("reference", reference).eq("user_id", row.user_id);
      if (walletUpdateError) {
        console.error("[PRETIUM-WEBHOOK] provider completed but wallet ledger update failed", {
          reference, error: walletUpdateError.message,
        });
        return new Response("reconciliation required", { status: 500, headers: corsHeaders });
      }
    }

    // ===== On-ramp: when funds released to user wallet, credit NC balance =====
    if (row.type === "onramp" && (isReleased || status === "COMPLETE")) {
      // Only credit on the asset-release event (final), not the first collection event.
      const shouldCredit = claimedRelease;
      if (shouldCredit) {
        const fiat = Number(row.fiat_amount || 0);
        const usdt = fiat * (USDT_PER_FIAT[row.currency] || 0);
        const nc = Math.round(usdt * NC_PER_USDT);

        if (nc > 0) {
          // Atomic credit (the old read-then-write could lose or double a credit).
          const { data: credited } = await supabase.rpc("credit_user_balances", {
            p_user_id: row.user_id, p_wallet: nc, p_withdrawable: nc,
          });
          if (credited === true) {
            await supabase.from("wallet_transactions").insert({
              user_id: row.user_id,
              amount: nc,
              currency: "NC",
              kind: "deposit",
              status: "completed",
              reference: reference || crypto.randomUUID(),
              metadata: {
                provider: "pretium", fiat_currency: row.currency, fiat_amount: fiat,
                receipt_number: receipt, transaction_code: txCode,
              },
            });
          }
        }
      }
    }

    return new Response("ok", { headers: corsHeaders });
  } catch (err: any) {
    console.error("[PRETIUM-WEBHOOK] error:", err?.message);
    return new Response("error", { status: 500, headers: corsHeaders });
  }
});
