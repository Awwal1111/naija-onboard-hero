import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const GEOAPIFY_API_KEY = Deno.env.get("GEOAPIFY_API_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

type Place = {
  place_id: string;
  display_name: string;
  lat: string;
  lon: string;
  address: Record<string, string>;
  attribution?: string;
  attribution_url?: string;
  data_source?: string;
  data_license?: string;
};

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function roundPublicCoordinate(value: number): number {
  return Number(value.toFixed(2));
}

function mapAddress(p: Record<string, any>): Record<string, string> {
  const result: Record<string, string> = {};
  const put = (key: string, value: unknown) => {
    if (typeof value === "string" && value.trim()) result[key] = value.trim();
  };
  put("neighbourhood", p.neighbourhood || p.suburb || p.quarter);
  put("suburb", p.suburb || p.district);
  put("village", p.village);
  put("town", p.town);
  put("city", p.city || p.municipality);
  put("municipality", p.municipality);
  put("city_district", p.city_district);
  put("county", p.county);
  put("state", p.state || p.region);
  put("province", p.province);
  put("region", p.region);
  put("country", p.country);
  put("country_code", p.country_code);
  return result;
}

function toPlace(p: Record<string, any>): Place | null {
  const rawLat = Number(p.lat);
  const rawLon = Number(p.lon);
  if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon) ||
      rawLat < -90 || rawLat > 90 || rawLon < -180 || rawLon > 180) return null;

  const address = mapAddress(p);
  const locality = address.neighbourhood || address.suburb || address.village || address.town;
  const city = address.city || address.town || address.village || address.municipality;
  const region = address.state || address.province || address.region;
  const country = address.country;
  const labelParts = [p.name, locality, city, region, country]
    .filter((v): v is string => typeof v === "string" && Boolean(v.trim()))
    .map((v) => v.trim())
    .filter((v, i, all) => all.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i);

  const lat = roundPublicCoordinate(rawLat);
  const lon = roundPublicCoordinate(rawLon);
  return {
    place_id: String(p.place_id || p.datasource?.raw?.place_id || p.datasource?.raw?.osm_id || `${lat},${lon}`),
    display_name: labelParts.join(", ") || [region, country].filter(Boolean).join(", ") || "Selected place",
    lat: String(lat),
    lon: String(lon),
    address,
    attribution: typeof p.datasource?.attribution === 'string' ? p.datasource.attribution : undefined,
    attribution_url: typeof p.datasource?.url === 'string' ? p.datasource.url : undefined,
    data_source: typeof p.datasource?.sourcename === 'string' ? p.datasource.sourcename : undefined,
    data_license: typeof p.datasource?.license === 'string' ? p.datasource.license : undefined,
  };
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function consumeQuota(key: string, windowSeconds: number, limit: number): Promise<boolean> {
  const { data, error } = await admin.rpc("consume_geocode_quota", {
    p_bucket_key: key,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  });
  if (error) {
    console.error("Geocode quota check failed:", error.message);
    throw new Error("quota_unavailable");
  }
  return Number(data) <= limit;
}

async function loadCached(cacheKey: string): Promise<unknown | null> {
  const { data, error } = await admin
    .from("geocode_cache")
    .select("payload")
    .eq("cache_key", cacheKey)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) {
    console.warn("Geocode cache read failed:", error.message);
    return null;
  }
  return data?.payload ?? null;
}

async function saveCached(cacheKey: string, payload: unknown, ttlDays: number): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlDays * 86400000).toISOString();
  const { error } = await admin.from("geocode_cache").upsert(
    { cache_key: cacheKey, payload, expires_at: expiresAt },
    { onConflict: "cache_key" },
  );
  if (error) console.warn("Geocode cache write failed:", error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return json({ error: "Location service is not configured" }, 503);

  try {
    const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in to search for a location" }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !authData.user) return json({ error: "Your session is invalid. Please sign in again." }, 401);
    const userId = authData.user.id;

    const body = await req.json().catch(() => null);
    if (!body || !["search", "reverse"].includes(body.action)) {
      return json({ error: "Unsupported location request" }, 400);
    }

    let providerUrl: URL;
    let cacheIdentity: string;
    if (body.action === "search") {
      const query = typeof body.query === "string" ? body.query.trim().replace(/\s+/g, " ") : "";
      if (query.length < 3 || query.length > 160) return json({ error: "Enter a place name between 3 and 160 characters" }, 400);
      cacheIdentity = `search:${query.toLocaleLowerCase()}`;
      providerUrl = new URL("https://api.geoapify.com/v1/geocode/search");
      providerUrl.searchParams.set("text", query);
      providerUrl.searchParams.set("format", "json");
      providerUrl.searchParams.set("limit", "5");
      providerUrl.searchParams.set("lang", "en");
    } else {
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return json({ error: "Valid coordinates are required" }, 400);
      }
      // Reverse lookup uses a coarse location to avoid sending an exact device fix.
      const coarseLat = roundPublicCoordinate(lat);
      const coarseLon = roundPublicCoordinate(lon);
      cacheIdentity = `reverse:${coarseLat},${coarseLon}`;
      providerUrl = new URL("https://api.geoapify.com/v1/geocode/reverse");
      providerUrl.searchParams.set("lat", String(coarseLat));
      providerUrl.searchParams.set("lon", String(coarseLon));
      providerUrl.searchParams.set("format", "json");
      providerUrl.searchParams.set("lang", "en");
    }

    // Per-user limits also apply to cache hits, preventing one account from
    // flooding the function while keeping shared provider capacity for misses.
    const userAllowed = await consumeQuota(`user:${userId}:minute`, 60, 20)
      && await consumeQuota(`user:${userId}:day`, 86400, 100);
    if (!userAllowed) return json({ error: "You've reached the location search limit. Please try again later." }, 429);

    const cacheKey = await sha256(cacheIdentity);
    const cached = await loadCached(cacheKey);
    if (cached) return json({ results: cached, cached: true });

    if (!GEOAPIFY_API_KEY) {
      return json({ error: "Location search is being configured. You can still enter the place name manually." }, 503);
    }

    // Protect both the provider's per-second rate and its daily free allowance.
    // The 2,500/day ceiling intentionally leaves headroom below 3,000 credits.
    const providerSecondAllowed = await consumeQuota("global:second", 1, 4);
    const providerDayAllowed = providerSecondAllowed
      && await consumeQuota("global:day", 86400, 2500);
    if (!providerSecondAllowed || !providerDayAllowed) {
      return json({ error: "Location search is busy. Please wait a moment and try again." }, 429);
    }
    providerUrl.searchParams.set("apiKey", GEOAPIFY_API_KEY);

    const upstream = await fetch(providerUrl, { signal: AbortSignal.timeout(8000) });
    if (upstream.status === 429) {
      return json({ error: "Location search is temporarily busy. Please try again shortly." }, 503);
    }
    if (!upstream.ok) {
      console.error("Geoapify returned status:", upstream.status);
      return json({ error: "Location search is temporarily unavailable. You can enter the place name manually." }, 503);
    }
    const payload = await upstream.json();
    const rawResults = Array.isArray(payload.results) ? payload.results : [];
    const places = rawResults.map((item: Record<string, any>) => toPlace(item)).filter(Boolean) as Place[];
    await saveCached(cacheKey, places, 30);
    return json({ results: places, cached: false });
  } catch (error) {
    if (error instanceof Error && error.message === "quota_unavailable") {
      return json({ error: "Location search is temporarily unavailable. Please try again shortly." }, 503);
    }
    console.error("Location proxy error:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Location search is temporarily unavailable. Please try again." }, 503);
  }
});
