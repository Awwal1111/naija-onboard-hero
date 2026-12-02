import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { assertWithdrawalEligible } from "../_shared/withdrawal-eligibility.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PayoutRequest {
  amount: number;
  method: "bank" | "airtime";
  bank_details?: {
    account_number: string;
    bank_code: string;
    account_name: string;
  };
  idempotency_key: string;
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

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );

    const token = authHeader.slice("Bearer ".length);
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    try {
      await assertWithdrawalEligible(supabaseAdmin, user.id, user.created_at);
    } catch (eligibilityError) {
      return json({ error: eligibilityError instanceof Error ? eligibilityError.message : "Withdrawal eligibility check failed" }, 403);
    }

    const body = await req.json() as PayoutRequest;
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return json({ error: "Invalid payout amount" }, 400);
    }
    if (!["bank", "airtime"].includes(body.method)) {
      return json({ error: "Unsupported payout method" }, 400);
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotency_key || "")) {
      return json({ error: "A valid idempotency key is required" }, 400);
    }

    // Run the financial operation with the caller's JWT. The database function
    // derives the user from auth.uid(), locks the profile row and commits all
    // payout, balance and ledger changes as one transaction.
    const { data, error } = await supabase.rpc("create_payout_request", {
      p_amount: amount,
      p_method: body.method,
      p_bank_details: body.method === "bank" ? body.bank_details ?? null : null,
      p_request_key: body.idempotency_key,
    });

    if (error) {
      console.error("Atomic payout reservation failed:", error.message);
      const insufficient = error.code === "23514";
      const invalid = error.code === "22023";
      return json({ error: error.message }, insufficient ? 409 : invalid ? 400 : 500);
    }

    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.payout_id) return json({ error: "Payout reservation returned no payout" }, 500);

    return json({
      success: true,
      payout_id: result.payout_id,
      message: result.was_existing
        ? "Existing payout request returned"
        : "Payout request created successfully",
    });
  } catch (error) {
    console.error("Error in create-payout:", error);
    return json({ error: "Failed to create payout request" }, 500);
  }
});
