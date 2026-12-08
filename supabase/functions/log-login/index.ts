import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Content-Type": "application/json",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

async function hashDeviceId(userId: string, deviceId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${userId}:${deviceId}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      console.error("[log-login] Required Supabase environment is missing");
      return json({ success: false }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ success: false }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return json({ success: false }, 401);

    const body = await req.json().catch(() => ({}));
    const deviceId = typeof body.device_id === "string" ? body.device_id : "";
    // The stable device identifier is a client-held random token, not an authenticator.
    // Only its user-scoped hash is stored. Invalid/missing values disable device comparison.
    const validDeviceId = /^[0-9a-f-]{36}$/i.test(deviceId);
    const deviceFingerprint = validDeviceId ? await hashDeviceId(user.id, deviceId) : null;

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    let hasPriorFingerprintedDevice = false;
    let isNewDevice = false;

    if (deviceFingerprint) {
      const { data: knownDevice, error: knownDeviceError } = await supabase
        .from("login_history")
        .select("id")
        .eq("user_id", user.id)
        .eq("device_fingerprint", deviceFingerprint)
        .limit(1)
        .maybeSingle();

      const { data: priorDevice, error: priorDeviceError } = await supabase
        .from("login_history")
        .select("id")
        .eq("user_id", user.id)
        .not("device_fingerprint", "is", null)
        .limit(1)
        .maybeSingle();

      if (!knownDeviceError && !priorDeviceError) {
        hasPriorFingerprintedDevice = !!priorDevice;
        isNewDevice = hasPriorFingerprintedDevice && !knownDevice;
      } else {
        console.warn("[log-login] Device comparison unavailable; recording login without alert");
      }
    }

    const userAgent = req.headers.get("user-agent");
    const loginMethod = typeof body.login_method === "string" && body.login_method.length <= 40
      ? body.login_method
      : "email";
    const allowedText = (value: unknown, max: number) =>
      typeof value === "string" ? value.slice(0, max) : null;

    const { error: insertError } = await supabase.from("login_history").insert({
      user_id: user.id,
      // Do not accept IP addresses supplied by browser JavaScript.
      // IP remains null until a trusted edge-provided source is explicitly verified.
      ip_address: null,
      user_agent: userAgent,
      device_type: allowedText(body.device_type, 30),
      browser: allowedText(body.browser, 60),
      os: allowedText(body.os, 60),
      login_method: loginMethod,
      device_fingerprint: deviceFingerprint,
    });

    if (insertError) {
      console.error("[log-login] Could not insert login history:", insertError.message);
      return json({ success: false }, 500);
    }

    const { count, error: countError } = await supabase
      .from("login_history")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    if (!countError) {
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ last_login_at: new Date().toISOString(), login_count: count || 0 })
        .eq("user_id", user.id);
      if (profileError) console.warn("[log-login] Profile login stats update failed:", profileError.message);
    }

    if (isNewDevice) {
      const browser = allowedText(body.browser, 60) || "Unknown browser";
      const os = allowedText(body.os, 60) || "Unknown operating system";
      const deviceType = allowedText(body.device_type, 30) || "Unknown device";
      const title = "New device sign-in";
      const message = `A sign-in to your NaijaLancers account was detected from a new device: ${browser} on ${os} (${deviceType}). If this was not you, secure your account and change your password.`;
      const metadata = {
        event: "new_device_login",
        browser,
        os,
        device_type: deviceType,
        login_method: loginMethod,
        occurred_at: new Date().toISOString(),
      };

      // Alerts are best-effort: delivery failures must never block a legitimate login.
      const results = await Promise.allSettled([
        supabase.functions.invoke("send-notification", {
          body: {
            userId: user.id,
            type: "security_new_device",
            title,
            message,
            metadata,
            sendEmail: true,
            emailTemplate: "general",
          },
        }),
        supabase.functions.invoke("send-telegram-notification", {
          body: {
            user_id: user.id,
            message: `🔐 NaijaLancers security alert\n\n${message}\n\nIf this wasn't you, sign in and secure your account immediately.`,
          },
        }),
      ]);
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.warn(`[log-login] Security alert channel ${index} failed`);
        } else if (result.value.error) {
          console.warn(`[log-login] Security alert channel ${index} returned an error:`, result.value.error.message);
        }
      });
    }

    return json({ success: true, new_device: isNewDevice });
  } catch (error) {
    console.error("[log-login] Error:", error);
    return json({ success: false }, 500);
  }
});
