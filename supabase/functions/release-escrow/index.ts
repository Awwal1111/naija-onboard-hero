import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }
    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authClient = createClient(url, anonKey);
    const { data: { user }, error: authError } = await authClient.auth.getUser(authorization.slice(7));
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }
    const body = await req.json();
    if (typeof body?.escrow_id !== "string") {
      return new Response(JSON.stringify({ error: "Escrow ID is required" }), { status: 400, headers: corsHeaders });
    }

    const service = createClient(url, serviceKey);
    const { data, error } = await service.rpc("process_escrow_payment", {
      p_escrow_id: body.escrow_id,
      p_actor_id: user.id,
      p_action: "release",
    });
    if (error) throw error;
    return new Response(JSON.stringify(data), {
      status: 200, headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("[release-escrow] Error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Release failed" }), {
      status: 400, headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
