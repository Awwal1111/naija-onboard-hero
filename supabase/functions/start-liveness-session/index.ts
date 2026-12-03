import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Challenge = "blink" | "turn_left" | "turn_right";

function shuffledChallenges(): Challenge[] {
  const values: Challenge[] = ["blink", "turn_left", "turn_right"];
  for (let i = values.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ success: false, error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error("[start-liveness-session] Missing Supabase environment configuration");
      return json({ success: false, error: "Service temporarily unavailable" }, 503);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ success: false, error: "Unauthorized" }, 401);

    // Keep this prototype endpoint restricted to super admins while it is an internal test lab.
    const { data: adminRole, error: roleError } = await userClient.rpc("get_user_admin_role");
    if (roleError || adminRole !== "super_admin") {
      return json({ success: false, error: "Forbidden" }, 403);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const now = new Date();
    const cutoff = new Date(now.getTime() - 15 * 60 * 1000).toISOString();

    // Expire old pending sessions before applying the per-user creation limit.
    const { error: expireError } = await admin
      .from("self_hosted_liveness_sessions")
      .update({ status: "expired" })
      .eq("user_id", user.id)
      .eq("status", "pending")
      .lte("expires_at", now.toISOString());
    if (expireError) throw expireError;

    const { count, error: countError } = await admin
      .from("self_hosted_liveness_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", cutoff);
    if (countError) throw countError;
    if ((count ?? 0) >= 5) {
      return json({ success: false, error: "Too many attempts. Please try again in 15 minutes." }, 429);
    }

    const token = randomToken();
    const tokenHash = await sha256(token);
    const challengeOrder = shuffledChallenges();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

    const { data: session, error: insertError } = await admin
      .from("self_hosted_liveness_sessions")
      .insert({
        user_id: user.id,
        challenge_order: challengeOrder,
        challenge_token_hash: tokenHash,
        expires_at: expiresAt,
      })
      .select("id, expires_at")
      .single();
    if (insertError || !session) throw insertError ?? new Error("Could not create challenge session");

    // The token is returned once. Only its SHA-256 hash is stored.
    // Possession of this token does not prove that a human completed the challenges.
    return json({
      success: true,
      session_id: session.id,
      challenge_token: token,
      challenge_order: challengeOrder,
      expires_at: session.expires_at,
      status: "pending",
      verified: false,
      message: "Challenge issued. Completion is not identity verification.",
    });
  } catch (error) {
    console.error("[start-liveness-session] Request failed", error);
    return json({ success: false, error: "Could not start liveness session" }, 500);
  }
});
