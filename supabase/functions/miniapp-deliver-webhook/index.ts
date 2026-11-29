// Deliver a mini-app charge webhook only after verifying a completed ledger row.
// The browser supplies a transaction reference, never the payment details to sign.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const auth = req.headers.get("authorization") || "";
    const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json({ error: "Unauthorized" }, 401);

    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const miniAppId = String(body?.miniAppId || "");
    const event = String(body?.event || "");
    const txRef = String(body?.data?.tx_ref || body?.data?.txRef || "");

    if (!miniAppId || !txRef) return json({ error: "miniAppId and a completed transaction reference are required" }, 400);
    if (event !== "charge.completed") return json({ error: "Unsupported webhook event" }, 400);

    const { data: app, error: appErr } = await supabase
      .from("mini_apps")
      .select("id, app_name, status, webhook_url")
      .eq("id", miniAppId)
      .eq("status", "approved")
      .maybeSingle();
    if (appErr || !app) return json({ error: "Approved mini app not found" }, 404);
    const { data: secretRow, error: secretError } = await supabase
      .from("mini_app_webhook_secrets")
      .select("secret")
      .eq("app_id", app.id)
      .maybeSingle();
    if (secretError) throw secretError;
    if (!app.webhook_url || !secretRow?.secret) {
      return json({ delivered: false, reason: "no_webhook_configured" });
    }

    // Only the authenticated payer can trigger a webhook for their own
    // completed NC transaction. Amounts and identities are read from the ledger.
    const { data: tx, error: txErr } = await supabase
      .from("mini_app_transactions")
      .select("id, mini_app_id, user_id, amount, description, tx_ref, status, developer_amount, commission_amount, created_at")
      .eq("tx_ref", txRef)
      .eq("mini_app_id", miniAppId)
      .eq("user_id", user.id)
      .eq("status", "completed")
      .maybeSingle();
    if (txErr || !tx) return json({ error: "No matching completed payment found for this user and app" }, 403);

    let target: URL;
    try {
      target = new URL(app.webhook_url);
    } catch {
      return json({ error: "Developer webhook URL is invalid" }, 400);
    }
    const host = target.hostname.toLowerCase();
    const isIpLiteral = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
    if (target.protocol !== "https:" ||
        isIpLiteral ||
        host === "localhost" ||
        host.endsWith(".localhost") ||
        host.endsWith(".local")) {
      return json({ error: "Developer webhook must use a public HTTPS hostname" }, 400);
    }

    const payload = {
      // Stable ID lets developers safely deduplicate webhook retries.
      id: tx.tx_ref,
      event: "charge.completed",
      mini_app_id: app.id,
      created_at: new Date().toISOString(),
      data: {
        transaction_id: tx.id,
        request_id: tx.tx_ref,
        tx_ref: tx.tx_ref,
        user_id: tx.user_id,
        currency: "NC",
        amount: Number(tx.amount),
        description: tx.description || "",
        developer_amount: Number(tx.developer_amount || 0),
        commission_amount: Number(tx.commission_amount || 0),
        paid_at: tx.created_at,
      },
    };
    const serialized = JSON.stringify(payload);
    const signature = await hmacSha256Hex(secretRow.secret, serialized);
    const webhookId = payload.id;

    let lastError: string | null = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(target.toString(), {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            "X-Naijalancers-Signature": `sha256=${signature}`,
            "X-Naijalancers-Event": event,
            "X-Webhook-ID": webhookId,
            "User-Agent": "NaijaLancers-MiniApp-Webhook/1.0",
          },
          body: serialized,
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) return json({ delivered: true, status: response.status, webhook_id: webhookId });
        lastError = `HTTP ${response.status}`;
      } catch (error) {
        lastError = error instanceof Error ? error.message : "Delivery failed";
      }
      if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, 750));
    }

    return json({ delivered: false, error: lastError, webhook_id: webhookId }, 502);
  } catch (error) {
    console.error("[miniapp-deliver-webhook]", error);
    return json({ error: "Webhook delivery failed" }, 500);
  }
});
