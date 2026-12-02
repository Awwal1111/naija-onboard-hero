import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Authentication required" }, 401);

    const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: authData, error: authError } = await caller.auth.getUser();
    if (authError || !authData.user) return json({ error: "Invalid session" }, 401);
    const { data: isAdmin, error: roleError } = await caller.rpc("get_user_admin_role");
    if (roleError || !["admin", "super_admin"].includes(isAdmin)) return json({ error: "Admin access required" }, 403);

    const body = await req.json();
    const userId = typeof body.userId === "string" ? body.userId : "";
    const lift = body.action === "unban";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return json({ error: "A valid target user ID is required" }, 400);
    }
    if (!lift && reason.length < 3) return json({ error: "Enter a ban reason (at least 3 characters)" }, 400);
    if (userId === authData.user.id) return json({ error: "You cannot restrict your own admin account" }, 400);

    const { data: restriction, error: restrictionError } = await caller.rpc("admin_set_account_restriction", {
      p_user_id: userId,
      p_reason: reason,
      p_lift: lift,
      p_lift_reason: lift ? reason || "Restriction lifted by administrator" : null,
    });
    if (restrictionError) return json({ error: restrictionError.message }, 400);
    if (!restriction?.success) return json({ error: restriction?.error || "Could not update account restriction" }, 400);

    // Also prevent fresh sign-ins. The database restriction remains authoritative
    // for existing sessions and all server-side money operations.
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { error: authBanError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: lift ? "none" : "876000h",
    });
    if (authBanError) {
      console.error("[admin-account-restriction] Auth ban sync failed", authBanError.message);
      return json({
        success: false,
        action: lift ? "unbanned_in_database" : "restricted_in_database",
        warning: "The database restriction was updated, but login restriction synchronization failed. Retry or contact support.",
      }, 502);
    }

    return json({ success: true, action: lift ? "unbanned" : "banned" });
  } catch (error) {
    console.error("[admin-account-restriction] Request failed", error);
    return json({ error: "Unable to update account restriction. Please try again." }, 500);
  }
});
