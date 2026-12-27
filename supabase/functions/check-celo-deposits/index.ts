import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ethers } from "https://esm.sh/ethers@6.7.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * SAFE STATUS CHECK ONLY.
 *
 * Balance-difference detection is not proof of a transfer and cannot identify
 * an exact transaction. This endpoint intentionally does not credit wallets,
 * create synthetic transaction hashes, change Quidax records, or sweep funds.
 * Verified deposits are recorded by the signed Alchemy webhook and remain
 * pending until the separately reviewed settlement flow is enabled.
 */
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    if (!ANON_KEY) return json({ error: "Deposit status is temporarily unavailable" }, 503);
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Authentication required" }, 401);

    const authClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await authClient.auth.getUser(token);
    if (authError || !auth.user?.id) return json({ error: "Invalid or expired session" }, 401);

    const body = await req.json().catch(() => ({}));
    const walletAddress = body?.wallet_address;
    if (typeof walletAddress !== "string" || !ethers.isAddress(walletAddress)) {
      return json({ error: "A valid wallet_address is required" }, 400);
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("celo_wallet_address")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (profileError) {
      console.error("[CHECK-DEPOSIT] Profile lookup failed:", profileError);
      return json({ error: "Could not verify wallet ownership" }, 500);
    }
    if (!profile?.celo_wallet_address ||
        profile.celo_wallet_address.toLowerCase() !== walletAddress.toLowerCase()) {
      return json({ error: "Wallet does not belong to the authenticated user" }, 403);
    }

    const { data: transactions, error: txError } = await admin
      .from("crypto_transactions")
      .select("id, crypto_amount, crypto_currency, tx_hash, status, created_at")
      .eq("user_id", auth.user.id)
      .eq("transaction_type", "deposit")
      .eq("wallet_address", profile.celo_wallet_address)
      .in("status", ["detected", "pending_credit", "completed"])
      .order("created_at", { ascending: false })
      .limit(20);

    if (txError) {
      console.error("[CHECK-DEPOSIT] Transaction status lookup failed:", txError);
      return json({ error: "Could not retrieve deposit status" }, 500);
    }

    const pending = (transactions || []).filter((tx) => tx.status !== "completed");
    return json({
      success: true,
      deposit_detected: false,
      credited: 0,
      pending_verification: pending.length > 0,
      transactions: transactions || [],
      message: pending.length > 0
        ? "Your transfer is recorded and awaiting secure settlement. No wallet credit has been made yet."
        : "No verified deposit is awaiting settlement.",
    });
  } catch (error) {
    console.error("[CHECK-DEPOSIT] Status check failed:", error);
    return json({ error: "Deposit status check failed" }, 500);
  }
});
