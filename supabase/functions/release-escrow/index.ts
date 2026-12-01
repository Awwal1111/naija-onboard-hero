import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ReleaseEscrowRequest {
  escrow_id: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get authenticated user
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);

    if (authError || !user) {
      throw new Error("Unauthorized");
    }

    const { escrow_id }: ReleaseEscrowRequest = await req.json();

    if (!escrow_id) {
      throw new Error("Escrow ID is required");
    }

    // Use service role for database operations
    const supabaseService = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Get escrow details and verify ownership
    const { data: escrow, error: escrowError } = await supabaseService
      .from('escrow_payments')
      .select('*')
      .eq('id', escrow_id)
      .eq('client_id', user.id) // Only client can release
      .single();

    if (escrowError || !escrow) {
      throw new Error("Escrow payment not found or unauthorized");
    }

    if (escrow.client_id === escrow.expert_id) {
      throw new Error("Invalid escrow: client and expert cannot be the same account");
    }

    if (escrow.status !== 'holding') {
      throw new Error("Escrow payment is not in holding status");
    }

    // Claim the escrow atomically: the status filter makes the UPDATE succeed for
    // only one request, so two simultaneous releases cannot both pay the expert.
    const { data: claimed, error: updateError } = await supabaseService
      .from('escrow_payments')
      .update({
        status: 'released',
        released_at: new Date().toISOString()
      })
      .eq('id', escrow_id)
      .eq('status', 'holding')
      .select('id')
      .maybeSingle();

    if (updateError) {
      console.error("Error updating escrow:", updateError);
      throw new Error("Failed to release escrow payment");
    }
    if (!claimed) {
      throw new Error("Escrow payment is not in holding status");
    }

    // Platform takes 5%; the expert receives the rest.
    const commission = escrow.amount * 0.05;
    const expertCut = escrow.amount - commission;

    // Add funds to expert's wallet
    const { data: expertWallet, error: walletFetchError } = await supabaseService
      .from('wallets')
      .select('balance')
      .eq('user_id', escrow.expert_id)
      .single();

    if (walletFetchError) {
      // Create wallet if it doesn't exist
      await supabaseService
        .from('wallets')
        .insert({
          user_id: escrow.expert_id,
          balance: expertCut
        });
    } else {
      // Update existing wallet
      await supabaseService
        .from('wallets')
        .update({
          balance: expertWallet.balance + expertCut,
          last_update: new Date().toISOString()
        })
        .eq('user_id', escrow.expert_id);
    }

    // Also update profiles table for backward compatibility. This used to call
    // supabase-js `.raw()`, which does not exist and made the whole function throw
    // after the escrow was already marked released. Use an atomic database function.
    const { error: creditError } = await supabaseService.rpc('credit_user_balances', {
      p_user_id: escrow.expert_id,
      p_wallet: expertCut,
      p_withdrawable: 0
    });
    if (creditError) {
      console.error("Error crediting profile balance:", creditError);
      throw new Error("Escrow state changed but profile credit failed; reconciliation required");
    }

    // Create wallet transaction for expert
    await supabaseService
      .from('wallet_transactions')
      .insert({
        user_id: escrow.expert_id,
        amount: expertCut,
        transaction_type: 'credit',
        description: `Escrow payment released - Job ${escrow.job_id}`,
        reference_id: escrow_id,
        status: 'completed'
      });

    // Create commission record
    await supabaseService
      .from('commissions')
      .insert({
        transaction_id: escrow_id,
        expert_cut: expertCut,
        platform_cut: commission,
        released_at: new Date().toISOString()
      });

    console.log("Escrow released successfully:", {
      escrow_id,
      expert_id: escrow.expert_id,
      amount: escrow.amount,
      commission
    });

    return new Response(
      JSON.stringify({
        success: true,
        message: "Escrow payment released successfully",
        amount_released: escrow.amount,
        expert_id: escrow.expert_id
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders,
        },
      }
    );
  } catch (error: any) {
    console.error("Error in release-escrow:", error);
    return new Response(
      JSON.stringify({
        error: error.message || "Failed to release escrow payment"
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders,
        },
      }
    );
  }
});