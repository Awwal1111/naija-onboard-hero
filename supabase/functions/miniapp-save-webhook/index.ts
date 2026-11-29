import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { z } from "https://esm.sh/zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BodySchema = z.object({
  appId: z.string().uuid(),
  action: z.enum(["get", "save"]).optional().default("save"),
  webhookUrl: z.string().trim().optional().nullable(),
  rotateSecret: z.boolean().optional().default(false),
});

const createSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const ipLiteral = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
    return url.protocol === "https:" &&
      !url.username && !url.password &&
      !ipLiteral &&
      host !== "localhost" &&
      !host.endsWith(".localhost") &&
      !host.endsWith(".local");
  } catch {
    return false;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    );
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const service = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { appId, action, webhookUrl, rotateSecret } = parsed.data;
    const { data: app, error: appError } = await service
      .from("mini_apps")
      .select("id, developer_id, webhook_url")
      .eq("id", appId)
      .maybeSingle();

    if (appError) throw appError;
    if (!app || app.developer_id !== user.id) return json({ error: "Mini app not found" }, 404);

    const { data: existingSecret, error: secretReadError } = await service
      .from("mini_app_webhook_secrets")
      .select("secret")
      .eq("app_id", appId)
      .maybeSingle();
    if (secretReadError) throw secretReadError;

    if (action === "get") {
      return json({
        success: true,
        webhook_url: app.webhook_url || "",
        webhook_secret: existingSecret?.secret || "",
      });
    }

    const normalizedUrl = webhookUrl?.trim() ? webhookUrl.trim() : null;
    if (normalizedUrl && !isPublicHttpsUrl(normalizedUrl)) {
      return json({ error: "Webhook URL must use HTTPS and a public hostname" }, 400);
    }

    const { error: updateError } = await service
      .from("mini_apps")
      .update({ webhook_url: normalizedUrl })
      .eq("id", appId);
    if (updateError) throw updateError;

    let secret = existingSecret?.secret || "";
    if (rotateSecret || !secret) {
      secret = createSecret();
      const { error: secretWriteError } = await service
        .from("mini_app_webhook_secrets")
        .upsert({ app_id: appId, secret, updated_at: new Date().toISOString() }, { onConflict: "app_id" });
      if (secretWriteError) throw secretWriteError;
    }

    return json({
      success: true,
      webhook_url: normalizedUrl || "",
      webhook_secret: secret,
      rotated: Boolean(rotateSecret),
    });
  } catch (error) {
    console.error("[miniapp-save-webhook]", error);
    return json({ error: error instanceof Error ? error.message : "Failed to save webhook settings" }, 500);
  }
});
