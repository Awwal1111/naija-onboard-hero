import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim().toUpperCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readJwtClaims(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) return json({ error: "Sign in first" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Recovery service is not configured" }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userResult, error: userError } = await admin.auth.getUser(token);
  const user = userResult?.user;
  if (userError || !user) return json({ error: "Your sign-in session expired. Sign in again." }, 401);

  let code = "";
  try {
    const body = await req.json();
    code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  } catch {
    return json({ error: "Enter one recovery code" }, 400);
  }
  if (!/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){2}$/.test(code)) {
    return json({ error: "Recovery code format is invalid" }, 400);
  }

  // getUser(token) above validates the JWT signature. Only then trust its AAL claim.
  const claims = readJwtClaims(token);
  if (claims?.aal !== "aal1") {
    return json({ error: "Recovery is only available before authenticator verification" }, 403);
  }

  const { data: factors, error: factorsError } = await admin.auth.admin.mfa.listFactors({ userId: user.id });
  if (factorsError) {
    console.error("Could not list MFA factors for recovery", factorsError);
    return json({ error: "Recovery is temporarily unavailable. Contact support if this continues." }, 503);
  }
  const verifiedTotpFactors = (factors?.factors ?? []).filter(
    (factor) => factor.factor_type === "totp" && factor.status === "verified",
  );
  if (verifiedTotpFactors.length === 0) return json({ error: "No verified authenticator is enrolled on this account." }, 409);

  const codeHash = await sha256(code);
  const { data: consumed, error: consumeError } = await admin.rpc("consume_mfa_recovery_code", {
    p_user_id: user.id,
    p_code_hash: codeHash,
  });
  if (consumeError) {
    console.error("MFA recovery validation failed", consumeError);
    return json({ error: "Recovery is temporarily unavailable. Try again later." }, 503);
  }
  if (consumed !== true) return json({ error: "That recovery code is invalid, expired, or already used." }, 400);

  for (const factor of factors?.factors ?? []) {
    if (factor.factor_type === "totp" && factor.status === "verified") {
      const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: user.id });
      if (deleteError) {
        console.error("Could not remove recovered MFA factor", deleteError);
        const { error: restoreError } = await admin.rpc("restore_mfa_recovery_code", {
          p_user_id: user.id,
          p_code_hash: codeHash,
        });
        if (restoreError) console.error("Could not restore recovery code after factor-removal failure", restoreError);
        return json({
          error: restoreError
            ? "Authenticator recovery could not finish. Contact support before trying again."
            : "Authenticator recovery could not finish. Your recovery code has been restored; please try again.",
        }, 503);
      }
    }
  }

  const { error: cleanupError } = await admin.rpc("clear_mfa_recovery_codes", { p_user_id: user.id });
  if (cleanupError) {
    console.error("Authenticator was removed but unused recovery-code cleanup failed", cleanupError);
    // The verified factors have already been removed. Report the completed
    // recovery explicitly so the client signs out instead of leaving the user
    // in a misleading "recovery failed" state. Do not enroll a new factor until
    // support confirms the stale recovery-code records have been cleared.
    return json({
      success: true,
      cleanupPending: true,
      message: "Your old authenticator was removed, but recovery-code cleanup is incomplete. Sign in again and contact support before enrolling a new authenticator.",
    });
  }

  return json({ success: true, message: "Recovery accepted. Your old authenticator was removed. Sign in again and set up a new authenticator." });
});
