import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }

  // Fail closed: do not reserve user balances while no verified payout rail
  // is available. Existing payout rows and ledger history are preserved.
  return new Response(JSON.stringify({
    error: "Withdrawals are temporarily paused while NaijaLancers replaces its payout provider. Your balance has not been deducted. Please try again later or contact support.",
    code: "PAYOUTS_TEMPORARILY_UNAVAILABLE",
  }), {
    status: 503,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
});
