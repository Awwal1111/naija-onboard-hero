import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const APP_ORIGIN = Deno.env.get("APP_ORIGIN") || "https://naijalancers.name.ng";
const allowedOrigins = new Set([APP_ORIGIN, "https://naijalancers.name.ng", "https://www.naijalancers.name.ng"]);
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : APP_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !authorization) {
    return json({ error: "Authentication is required" }, 401, origin);
  }

  try {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "Invalid or expired session" }, 401, origin);

    const body = await req.json().catch(() => ({}));
    const productId = typeof body.product_id === "string" ? body.product_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
      return json({ error: "A valid product ID is required" }, 400, origin);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: purchase, error: purchaseError } = await admin
      .from("digital_product_purchases")
      .select("id")
      .eq("product_id", productId)
      .eq("buyer_id", authData.user.id)
      .maybeSingle();
    if (purchaseError) throw purchaseError;
    if (!purchase) return json({ error: "Purchase required before downloading this product" }, 403, origin);

    const { data: file, error: fileError } = await admin
      .from("digital_product_files")
      .select("bucket_id, object_path, file_name, legacy_external_url")
      .eq("product_id", productId)
      .maybeSingle();
    if (fileError) throw fileError;
    if (!file) return json({ error: "The seller has not uploaded a downloadable file yet" }, 404, origin);

    // Compatibility for existing purchases only. External URLs cannot be revoked.
    if (!file.object_path && file.legacy_external_url) {
      return json({ download_url: file.legacy_external_url, legacy_delivery: true }, 200, origin);
    }
    if (!file.object_path || file.bucket_id !== "digital-product-files") {
      return json({ error: "The product file is not configured for secure delivery" }, 409, origin);
    }

    const { data: signed, error: signError } = await admin.storage
      .from(file.bucket_id)
      .createSignedUrl(file.object_path, 60, { download: file.file_name });
    if (signError || !signed?.signedUrl) throw signError || new Error("Could not create a secure download link");

    const { error: downloadError } = await admin
      .from("product_downloads")
      .update({ download_count: 1, last_downloaded_at: new Date().toISOString() })
      .eq("product_id", productId)
      .eq("buyer_id", authData.user.id);
    if (downloadError) throw downloadError;

    return json({ download_url: signed.signedUrl, expires_in: 60 }, 200, origin);
  } catch (error) {
    console.error("[download-digital-product]", error);
    return json({ error: "Unable to authorize this download right now" }, 500, origin);
  }
});
