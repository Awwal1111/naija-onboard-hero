// USDT mini-app charges are intentionally paused.
// The former implementation could deduct NC and submit an on-chain transfer
// in separate non-atomic steps, leaving ambiguous transfers and unsafe refunds.
// Keep this endpoint fail-closed until a reconciler-backed payment state machine
// is implemented and tested end-to-end.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const auth = req.headers.get("authorization") || "";
  const token = auth.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!token) {
    return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({
    success: false,
    code: "USDT_MINIAPP_CHARGES_PAUSED",
    error: "USDT mini-app payments are temporarily paused while payment accounting and on-chain reconciliation are upgraded. Please use NC.",
  }), {
    status: 503,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "3600" },
  });
});
