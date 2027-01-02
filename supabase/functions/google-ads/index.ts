import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const APP_ORIGIN = Deno.env.get("APP_ORIGIN") || "https://naijalancers.name.ng";
const cors = { "Access-Control-Allow-Origin": APP_ORIGIN, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API_VERSION = "v26";
const API_ROOT = `https://googleads.googleapis.com/${API_VERSION}`;

function keyBytes(): Uint8Array {
  const raw = Deno.env.get("ADS_TOKEN_ENCRYPTION_KEY") || "";
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("Advertising token encryption is not configured.");
  return bytes;
}
function decode64url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
async function decryptToken(value: string): Promise<string> {
  const [ivPart, cipherPart] = value.split(".");
  if (!ivPart || !cipherPart) throw new Error("Stored Google connection is invalid.");
  const key = await crypto.subtle.importKey("raw", keyBytes(), "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode64url(ivPart) }, key, decode64url(cipherPart));
  return new TextDecoder().decode(plain);
}
function encode64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function encryptToken(value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", keyBytes(), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return `${encode64url(iv)}.${encode64url(new Uint8Array(encrypted))}`;
}
function cleanCustomerId(value: unknown) {
  const id = String(value || "").replace(/\D/g, "");
  if (!/^\d{10}$/.test(id)) throw new Error("Choose a valid 10-digit Google Ads customer account.");
  return id;
}
function safeGoogleError(data: any) {
  const errors = data?.error?.details?.flatMap((d: any) => d?.errors || []) || [];
  const message = errors.map((e: any) => e.message).filter(Boolean).join("; ") || data?.error?.message;
  return message || "Google Ads could not complete this request. Check the account, billing and API access.";
}
async function googleRequest(path: string, token: string, body?: unknown, customerId?: string) {
  const headers: Record<string,string> = {
    Authorization: `Bearer ${token}`,
    "developer-token": Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN") || "",
    "Content-Type": "application/json",
  };
  const managerId = Deno.env.get("GOOGLE_ADS_LOGIN_CUSTOMER_ID");
  if (managerId) headers["login-customer-id"] = managerId.replace(/\D/g, "");
  const response = await fetch(`${API_ROOT}/${path}`, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(safeGoogleError(data));
  return data;
}
async function getAccessToken(admin: any, userId: string) {
  const { data: connection, error } = await admin.from("ads_provider_connections")
    .select("access_token_ciphertext,refresh_token_ciphertext,token_expires_at")
    .eq("user_id", userId).eq("provider", "google").maybeSingle();
  if (error || !connection) throw new Error("Connect your Google Ads account first.");
  const expiresSoon = !connection.token_expires_at || new Date(connection.token_expires_at).getTime() < Date.now() + 60_000;
  if (!expiresSoon) return decryptToken(connection.access_token_ciphertext);
  if (!connection.refresh_token_ciphertext) throw new Error("Your Google connection expired. Disconnect and reconnect Google Ads.");
  const refreshToken = await decryptToken(connection.refresh_token_ciphertext);
  const form = new URLSearchParams({
    client_id: Deno.env.get("GOOGLE_ADS_CLIENT_ID") || "",
    client_secret: Deno.env.get("GOOGLE_ADS_CLIENT_SECRET") || "",
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Google could not refresh your connection. Please reconnect your account.");
  const { error: saveError } = await admin.from("ads_provider_connections").update({
    access_token_ciphertext: await encryptToken(result.access_token),
    token_expires_at: new Date(Date.now() + Number(result.expires_in || 3600) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("user_id", userId).eq("provider", "google");
  if (saveError) throw new Error("Could not update the secure Google connection.");
  return result.access_token as string;
}
async function listCustomers(admin: any, userId: string, token: string) {
  const data = await googleRequest("customers:listAccessibleCustomers", token);
  const ids = (data.resourceNames || []).map((name: string) => name.split("/").pop()).filter((id: string) => /^\d{10}$/.test(id));
  const rows = [];
  for (const id of ids.slice(0, 30)) {
    try {
      const info = await googleRequest(`customers/${id}/googleAds:search`, token, {
        query: "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager FROM customer LIMIT 1"
      });
      const c = info.results?.[0]?.customer;
      if (c?.id) rows.push({ user_id: userId, customer_id: String(c.id), descriptive_name: c.descriptiveName || `Google Ads ${id}`, currency_code: c.currencyCode || "USD", manager: !!c.manager, updated_at: new Date().toISOString() });
    } catch { /* inaccessible accounts are skipped; the user can select an accessible client account */ }
  }
  if (rows.length) {
    const { error } = await admin.from("ads_google_customers").upsert(rows, { onConflict: "user_id,customer_id" });
    if (error) throw new Error("Could not save Google Ads account list.");
  }
  return rows;
}
function campaignIdFromResource(resource: string) { return resource?.split("/").pop() || ""; }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Sign in required" }, 401);
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Your session is invalid. Please sign in again." }, 401);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const payload = await req.json();
    const action = String(payload.action || "");
    if (!Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN")) return json({ error: "Google Ads API developer token is not configured by NaijaLancers yet." }, 503);
    const token = await getAccessToken(admin, user.id);

    if (action === "accounts") {
      const accounts = await listCustomers(admin, user.id, token);
      return json({ accounts });
    }
    if (action === "campaigns") {
      const { data, error } = await admin.from("ads_campaign_drafts").select("id,campaign_name,status,google_customer_id,google_campaign_id,currency_code,daily_budget_ngn,landing_url,impressions,clicks,cost_micros,last_metrics_sync_at,created_at")
        .eq("user_id", user.id).eq("platform", "google").order("created_at", { ascending: false }).limit(100);
      if (error) throw new Error("Could not load your campaigns.");
      return json({ campaigns: data || [] });
    }
    if (action === "create") {
      const draftId = String(payload.draftId || "");
      const customerId = cleanCustomerId(payload.customerId);
      const { data: draft, error } = await admin.from("ads_campaign_drafts").select("*").eq("id", draftId).eq("user_id", user.id).eq("platform", "google").maybeSingle();
      if (error || !draft) throw new Error("Campaign draft not found in your account.");
      if (draft.google_campaign_resource_name) throw new Error("This draft has already been sent to Google Ads.");
      const { data: account } = await admin.from("ads_google_customers").select("customer_id,currency_code,manager").eq("user_id", user.id).eq("customer_id", customerId).maybeSingle();
      if (!account || account.manager) throw new Error("Select an accessible Google Ads client account, not a manager account. Refresh your account list if needed.");
      const budgetAmount = Number(payload.dailyBudget);
      if (!Number.isFinite(budgetAmount) || budgetAmount < 500 || budgetAmount > 1000000) throw new Error("Daily budget must be between 500 and 1,000,000 in your Google Ads account currency.");
      const headlines = [draft.campaign_name, draft.ad_text.slice(0, 30), "Discover on NaijaLancers"].map((text: string) => text.slice(0, 30));
      const descriptions = [draft.ad_text.slice(0, 90), "Find trusted services and professionals on NaijaLancers."].map((text: string) => text.slice(0, 90));
      const keywordSeed = [draft.campaign_name, draft.ad_text].join(" ").toLowerCase().match(/[a-z0-9][a-z0-9 +.-]{2,35}/g) || [];
      const keywords = [...new Set(keywordSeed.map((s: string) => s.trim()).filter((s: string) => s.length >= 3))].slice(0, 10);
      if (headlines.length < 3 || descriptions.length < 2 || keywords.length < 1) throw new Error("Add a clearer campaign name and advert text before publishing.");
      const customer = `customers/${customerId}`;
      const suffix = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
      const mutateOperations = [
        { campaignBudgetOperation: { create: { resourceName: `${customer}/campaignBudgets/-1`, name: `NaijaLancers ${suffix} budget`, deliveryMethod: "STANDARD", explicitlyShared: false, amountMicros: String(Math.round(budgetAmount * 1_000_000)) } } },
        { campaignOperation: { create: { resourceName: `${customer}/campaigns/-2`, name: draft.campaign_name.slice(0, 128), advertisingChannelType: "SEARCH", status: "PAUSED", campaignBudget: `${customer}/campaignBudgets/-1`, manualCpc: { enhancedCpcEnabled: false }, networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false, targetPartnerSearchNetwork: false }, containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING" } } },
        { adGroupOperation: { create: { resourceName: `${customer}/adGroups/-3`, name: `${draft.campaign_name.slice(0, 90)} group`, campaign: `${customer}/campaigns/-2`, status: "ENABLED", type: "SEARCH_STANDARD", cpcBidMicros: "1000000" } } },
        ...keywords.map((keyword: string) => ({ adGroupCriterionOperation: { create: { adGroup: `${customer}/adGroups/-3`, status: "ENABLED", keyword: { text: keyword, matchType: "PHRASE" } } } })),
        { adGroupAdOperation: { create: { adGroup: `${customer}/adGroups/-3`, status: "ENABLED", ad: { finalUrls: [draft.landing_url], responsiveSearchAd: { headlines: headlines.map((text: string) => ({ text })), descriptions: descriptions.map((text: string) => ({ text })) } } } } },
      ];
      const result = await googleRequest(`customers/${customerId}/googleAds:mutate`, token, { mutateOperations, partialFailure: false, validateOnly: false });
      const responses = result.mutateOperationResponses || [];
      const campaignResource = responses.find((r: any) => r.campaignResult?.resourceName)?.campaignResult?.resourceName;
      if (!campaignResource) throw new Error("Google did not return a campaign ID. The campaign was not recorded in NaijaLancers.");
      const campaignId = campaignIdFromResource(campaignResource);
      const { error: updateError } = await admin.from("ads_campaign_drafts").update({
        google_customer_id: customerId, google_campaign_resource_name: campaignResource, google_campaign_id: campaignId,
        currency_code: account.currency_code, daily_budget_ngn: Math.round(budgetAmount * 100), status: "paused", updated_at: new Date().toISOString()
      }).eq("id", draft.id).eq("user_id", user.id);
      if (updateError) throw new Error("Google created the campaign, but NaijaLancers could not save its ID. Contact support before retrying.");
      return json({ success: true, campaignId, status: "paused", currencyCode: account.currency_code, message: "Campaign created in Google Ads as paused. Review it in Google Ads before enabling it." });
    }
    if (action === "setStatus") {
      const campaignId = String(payload.campaignId || "").replace(/\D/g, "");
      const status = payload.status === "active" ? "ENABLED" : payload.status === "paused" ? "PAUSED" : "";
      if (!/^\d+$/.test(campaignId) || !status) throw new Error("Invalid campaign action.");
      const { data: row } = await admin.from("ads_campaign_drafts").select("id,google_customer_id,google_campaign_resource_name").eq("google_campaign_id", campaignId).eq("user_id", user.id).maybeSingle();
      if (!row?.google_campaign_resource_name) throw new Error("Campaign not found in your account.");
      await googleRequest(`customers/${row.google_customer_id}/campaigns:mutate`, token, {
        operations: [{ update: { resourceName: row.google_campaign_resource_name, status }, updateMask: "status" }]
      });
      const { error } = await admin.from("ads_campaign_drafts").update({ status: payload.status, updated_at: new Date().toISOString() }).eq("id", row.id).eq("user_id", user.id);
      if (error) throw new Error("Google changed campaign status, but NaijaLancers could not update its status.");
      return json({ success: true, status: payload.status });
    }
    if (action === "syncMetrics") {
      const customerId = cleanCustomerId(payload.customerId);
      const { data: rows } = await admin.from("ads_campaign_drafts").select("id,google_campaign_id").eq("user_id", user.id).eq("google_customer_id", customerId).not("google_campaign_id", "is", null);
      if (!rows?.length) return json({ campaigns: [] });
      const ids = rows.map((r: any) => r.google_campaign_id).filter(Boolean);
      const query = `SELECT campaign.id, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros FROM campaign WHERE campaign.id IN (${ids.join(",")}) AND segments.date DURING LAST_30_DAYS`;
      const report = await googleRequest(`customers/${customerId}/googleAds:search`, token, { query });
      const metricsById = new Map((report.results || []).map((r: any) => [String(r.campaign.id), r]));
      for (const row of rows) {
        const m: any = metricsById.get(String(row.google_campaign_id));
        if (m) await admin.from("ads_campaign_drafts").update({
          impressions: Number(m.metrics?.impressions || 0), clicks: Number(m.metrics?.clicks || 0),
          cost_micros: Number(m.metrics?.costMicros || 0), last_metrics_sync_at: new Date().toISOString(),
          status: m.campaign?.status === "ENABLED" ? "active" : m.campaign?.status === "PAUSED" ? "paused" : "removed"
        }).eq("id", row.id).eq("user_id", user.id);
      }
      return json({ success: true, campaigns: report.results || [] });
    }
    return json({ error: "Unsupported Google Ads action." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Google Ads request failed." }, 400);
  }
});
