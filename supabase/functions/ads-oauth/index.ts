import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "https://naijalancers.name.ng", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hex = (bytes: Uint8Array) => Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");

function readEncryptionKeyBytes(): Uint8Array | null {
  try {
    const raw = Deno.env.get("ADS_TOKEN_ENCRYPTION_KEY") || "";
    if (!raw) return null;
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    return bytes.length === 32 ? bytes : null;
  } catch {
    return null;
  }
}

async function encryptToken(token: string) {
  const keyBytes = readEncryptionKeyBytes();
  if (!keyBytes) throw new Error("ADS_TOKEN_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(token));
  return `${base64url(iv)}.${base64url(new Uint8Array(encrypted))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const callbackUrl = `${supabaseUrl}/functions/v1/ads-oauth`;

  if (req.method === "GET") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const providerError = url.searchParams.get("error");
    const fail = (reason: string) => Response.redirect(`${Deno.env.get("APP_ORIGIN") || "https://naijalancers.name.ng"}/promote?ads_error=${encodeURIComponent(reason)}`, 302);
    if (!state) return fail("Invalid OAuth response");

    // Consume the state in one atomic DELETE ... RETURNING operation. A separate
    // SELECT followed by DELETE permits two concurrent callbacks to reuse it.
    const stateHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state))));
    const { data: stateRow, error: stateError } = await admin
      .from("ads_oauth_states")
      .delete()
      .select("user_id,provider")
      .eq("state_hash", stateHash)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (stateError || !stateRow) return fail("The connection request expired or was already used. Please try again.");
    const provider = stateRow.provider as "google" | "meta";
    if (providerError) return fail("You cancelled or denied the advertising account connection.");
    if (!code) return fail("The advertising provider did not return an authorization code.");

    const isGoogle = provider === "google";
    const clientId = Deno.env.get(isGoogle ? "GOOGLE_ADS_CLIENT_ID" : "META_APP_ID");
    const clientSecret = Deno.env.get(isGoogle ? "GOOGLE_ADS_CLIENT_SECRET" : "META_APP_SECRET");
    if (!clientId || !clientSecret) return fail("NaijaLancers has not finished configuring this provider.");
    const tokenEndpoint = isGoogle ? "https://oauth2.googleapis.com/token" : "https://graph.facebook.com/v23.0/oauth/access_token";
    const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: callbackUrl, grant_type: "authorization_code" });
    const tokenResponse = await fetch(tokenEndpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) return fail("The advertising provider rejected the connection.");
    const accessCipher = await encryptToken(tokenData.access_token);
    const refreshCipher = tokenData.refresh_token ? await encryptToken(tokenData.refresh_token) : null;
    const scopes = typeof tokenData.scope === "string" ? tokenData.scope.split(/[ ,]+/) : [];
    const expiresAt = tokenData.expires_in ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString() : null;
    const { error } = await admin.from("ads_provider_connections").upsert({
      user_id: stateRow.user_id, provider, access_token_ciphertext: accessCipher, refresh_token_ciphertext: refreshCipher,
      token_expires_at: expiresAt, scopes, updated_at: new Date().toISOString()
    }, { onConflict: "user_id,provider" });
    if (error) return fail("Could not securely save the advertising connection.");
    return Response.redirect(`${Deno.env.get("APP_ORIGIN") || "https://naijalancers.name.ng"}/promote?connected=${provider}`, 302);
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Sign in required" }, 401);
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "", { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: "Invalid session" }, 401);
  const payload = await req.json().catch(() => ({}));

  if (payload.action === "status") {
    const { data, error } = await admin.from("ads_provider_connections").select("provider,account_name,provider_account_id,connected_at").eq("user_id", user.id);
    if (error) return json({ error: "Could not load advertising accounts" }, 500);
    return json({
      connections: ["google", "meta"].map((provider) => {
        const item = data?.find((row) => row.provider === provider);
        return { provider, connected: !!item, accountName: item?.account_name || null };
      }),
      // Expose readiness booleans only. Never return secret values to the browser.
      configuration: {
        googleOAuth: !!Deno.env.get("GOOGLE_ADS_CLIENT_ID") && !!Deno.env.get("GOOGLE_ADS_CLIENT_SECRET"),
        tokenEncryption: !!readEncryptionKeyBytes(),
        googleDeveloperToken: !!Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN"),
      },
    });
  }

  if (payload.action !== "start" || !["google", "meta"].includes(payload.provider)) return json({ error: "Unsupported action" }, 400);
  const provider = payload.provider as "google" | "meta";
  const isGoogle = provider === "google";
  const clientId = Deno.env.get(isGoogle ? "GOOGLE_ADS_CLIENT_ID" : "META_APP_ID");
  if (!clientId) return json({ error: "This advertising provider is not configured yet. NaijaLancers must add its official app credentials first." }, 503);
  const random = crypto.getRandomValues(new Uint8Array(32));
  const state = base64url(random);
  const stateHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state))));
  const { error } = await admin.from("ads_oauth_states").insert({ state_hash: stateHash, user_id: user.id, provider, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() });
  if (error) return json({ error: "Could not start secure account connection" }, 500);
  const redirectUri = callbackUrl;
  const authUrl = new URL(isGoogle ? "https://accounts.google.com/o/oauth2/v2/auth" : "https://www.facebook.com/v23.0/dialog/oauth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("state", state);
  if (isGoogle) {
    authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/adwords");
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
  } else {
    authUrl.searchParams.set("scope", "ads_management,ads_read,business_management");
  }
  return json({ authorizationUrl: authUrl.toString() });
});
