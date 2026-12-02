import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface RequestBody {
  payout_id: string;
  action: "approve" | "reject";
  rejection_reason?: string;
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authClient = createClient(url, anonKey);
    const token = authHeader.slice("Bearer ".length);
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(url, serviceKey);
    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin"])
      .maybeSingle();

    if (roleError || !role) return json({ error: "Admin access required" }, 403);

    const body = await req.json() as RequestBody;
    if (!body?.payout_id || !["approve", "reject"].includes(body.action)) {
      return json({ error: "Invalid payout action" }, 400);
    }

    // Paystack has been retired. Never initiate an external transfer or mark
    // a bank payout as paid/approved without a verified replacement payment rail.
    if (body.action === "approve") {
      return json({
        error: "Paystack has been removed. Bank payout approval is paused until a replacement payment process is configured. The request and reserved funds remain unchanged.",
        code: "BANK_PAYOUT_PROVIDER_REMOVED",
      }, 409);
    }

    const { data, error } = await admin.rpc("admin_reject_payout_atomic", {
      p_payout_id: body.payout_id,
      p_admin_id: user.id,
      p_reason: body.rejection_reason?.trim() || "Rejected by admin",
    });

    if (error) {
      console.error("Atomic payout rejection failed:", error.message);
      return json({ error: error.message || "Failed to reject payout" }, 409);
    }

    return json({ success: true, message: "Payout rejected and reserved funds refunded atomically", result: data });
  } catch (error) {
    console.error("Payout action failed:", error);
    return json({ error: error instanceof Error ? error.message : "Failed to process payout" }, 500);
  }
});
