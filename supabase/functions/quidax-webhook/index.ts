import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * QUIDAX WEBHOOK - STATUS UPDATES ONLY
 * 
 * This webhook receives notifications from Quidax about transaction status changes.
 * 
 * IMPORTANT: For ON-RAMP (buying crypto):
 * - This webhook ONLY updates the quidax_transactions status
 * - NC crediting and sweeping are handled by celo-deposit-webhook when 
 *   the crypto arrives in the user's Celo wallet
 * - This prevents double-crediting and ensures sweep always happens
 * 
 * For OFF-RAMP (selling crypto):
 * - Updates status and handles refunds if transaction fails
 */

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: corsHeaders });
  }

  try {
    // Verify Quidax's HMAC signature against the exact raw body before parsing
    // or trusting any transaction fields. Configure QUIDAX_WEBHOOK_SECRET in
    // Supabase Edge Function secrets to match the Quidax dashboard signing secret.
    const signingSecret = Deno.env.get("QUIDAX_WEBHOOK_SECRET");
    if (!signingSecret) {
      console.error("[QUIDAX_WEBHOOK] Missing QUIDAX_WEBHOOK_SECRET");
      return new Response(JSON.stringify({ error: "Webhook verification is not configured" }), { status: 503 });
    }
    const rawBody = await req.text();
    const signatureHeader = req.headers.get("quidax-signature") || "";
    const signatureParts = signatureHeader.split(",").map((part) => part.trim());
    const timestamp = signatureParts.find((part) => part.startsWith("t="))?.slice(2);
    const suppliedSignature = signatureParts.find((part) => part.startsWith("v1="))?.slice(3);
    const timestampSeconds = Number(timestamp);
    if (!timestamp || !suppliedSignature || !Number.isFinite(timestampSeconds) ||
        (Date.now() / 1000 - timestampSeconds) > 86400 || timestampSeconds - Date.now() / 1000 > 300) {
      return new Response(JSON.stringify({ error: "Invalid or expired webhook signature" }), { status: 401 });
    }
    const key = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(signingSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
    );
    const signedBytes = await crypto.subtle.sign(
      "HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`)
    );
    const expectedSignature = Array.from(new Uint8Array(signedBytes), (b) => b.toString(16).padStart(2, "0")).join("");
    const left = new TextEncoder().encode(expectedSignature.toLowerCase());
    const right = new TextEncoder().encode(suppliedSignature.toLowerCase());
    let signatureDiff = left.length ^ right.length;
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      signatureDiff |= (left[i] || 0) ^ (right[i] || 0);
    }
    if (signatureDiff !== 0) {
      console.warn("[QUIDAX_WEBHOOK] Signature verification failed");
      return new Response(JSON.stringify({ error: "Invalid webhook signature" }), { status: 401 });
    }

    const webhookData = JSON.parse(rawBody);
    console.log("[QUIDAX_WEBHOOK] Verified webhook received");

    const { reference, status, transaction_type, token_amount, fiat_amount } = webhookData;

    if (!reference) {
      console.error("[QUIDAX_WEBHOOK] No reference in webhook data");
      return new Response(JSON.stringify({ error: "No reference" }), { status: 400 });
    }

    // Find transaction in database
    const { data: transaction, error: txError } = await supabase
      .from('quidax_transactions')
      .select('*')
      .eq('reference', reference)
      .single();

    if (txError || !transaction) {
      console.error("[QUIDAX_WEBHOOK] Transaction not found:", reference);
      return new Response(JSON.stringify({ error: "Transaction not found" }), { status: 404 });
    }

    console.log(`[QUIDAX_WEBHOOK] Processing ${transaction_type || transaction.transaction_type} for user ${transaction.user_id}`);

    // Claim ordinary status changes conditionally. Failed off-ramp settlement
    // is handled by a single atomic RPC that claims the reference, changes the
    // status, and credits the refund in the same database transaction.
    const txType = transaction.transaction_type; // Always use the server-created transaction record.
    const allowedStatuses = ['pending', 'processing', 'completed', 'success', 'failed', 'cancelled'];
    if (!allowedStatuses.includes(status)) {
      return new Response(JSON.stringify({ error: "Unsupported transaction status" }), { status: 400 });
    }
    let atomicRefundResult: any = null;
    if (txType === 'off_ramp' && (status === 'failed' || status === 'cancelled')) {
      const { data, error } = await supabase.rpc('process_quidax_offramp_refund', {
        p_reference: reference,
        p_status: status,
      });
      if (error) {
        console.error("[QUIDAX_WEBHOOK] Atomic refund failed:", error);
        throw new Error("Off-ramp refund could not be safely completed");
      }
      atomicRefundResult = data;
    } else {
      const terminalStatuses = ['completed', 'success', 'failed', 'cancelled'];
      if (terminalStatuses.includes(transaction.status) ||
          (transaction.status === 'processing' && status === 'pending')) {
        return new Response(JSON.stringify({ success: true, duplicate: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      const { data: claimedTransaction, error: updateError } = await supabase
        .from('quidax_transactions')
        .update({
          status,
          quidax_data: webhookData,
          updated_at: new Date().toISOString()
        })
        .eq('reference', reference)
        .eq('status', transaction.status)
        .select('id')
        .maybeSingle();

      if (updateError) {
        console.error("[QUIDAX_WEBHOOK] Failed to claim transaction:", updateError);
        throw new Error("Could not safely claim transaction update");
      }
      if (!claimedTransaction) {
        return new Response(JSON.stringify({ success: true, duplicate: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
    }

    // ===== Developer-API ramp session linkage =====
    // RampSession.tsx creates references like `${rampSessionId}_${ts}` and stores
    // ramp_session_id inside quidax_data. Promote the linked developer_ramp_sessions
    // row on terminal status and fire a webhook to the developer.
    try {
      const txData: any = transaction.quidax_data || {};
      const rampSessionId: string | null = txData?.ramp_session_id || (
        typeof reference === 'string' && reference.startsWith('rs_')
          ? reference.split('_').slice(0, 5).join('_')
          : null
      );
      if (rampSessionId) {
        const { data: rampSession } = await supabase
          .from('developer_ramp_sessions')
          .select('session_id, developer_id, type, token, fiat_amount, token_amount, external_user_id, status')
          .eq('session_id', rampSessionId)
          .maybeSingle();

        if (rampSession && rampSession.status !== 'completed' && rampSession.status !== 'failed') {
          if (status === 'completed' || status === 'success') {
            await supabase
              .from('developer_ramp_sessions')
              .update({ status: 'completed', completed_at: new Date().toISOString(), reference })
              .eq('session_id', rampSessionId);
            await supabase.functions.invoke('developer-webhook', {
              body: {
                action: 'trigger',
                developer_id: rampSession.developer_id,
                event_type: `ramp.${rampSession.type}.session.completed`,
                payload: {
                  session_id: rampSession.session_id,
                  type: rampSession.type,
                  token: rampSession.token,
                  fiat_amount: rampSession.fiat_amount,
                  token_amount: rampSession.token_amount,
                  external_user_id: rampSession.external_user_id,
                  reference,
                },
              },
            });
            console.log(`[QUIDAX_WEBHOOK] Promoted dev ramp session ${rampSessionId} to completed`);
          } else if (status === 'failed' || status === 'cancelled') {
            await supabase
              .from('developer_ramp_sessions')
              .update({ status: 'failed', reference })
              .eq('session_id', rampSessionId);
            await supabase.functions.invoke('developer-webhook', {
              body: {
                action: 'trigger',
                developer_id: rampSession.developer_id,
                event_type: `ramp.${rampSession.type}.session.failed`,
                payload: { session_id: rampSession.session_id, type: rampSession.type, reference, reason: status },
              },
            });
          }
        }
      }
    } catch (e) {
      console.error('[QUIDAX_WEBHOOK] dev ramp session linkage error:', e);
    }

    if (txType === 'on_ramp') {
      // ON-RAMP: User bought crypto with fiat via Quidax
      // NC crediting and sweep will be handled by celo-deposit-webhook
      // when the crypto arrives in user's Celo wallet
      
      if (status === 'completed' || status === 'success') {
        console.log(`[QUIDAX_WEBHOOK] ✅ On-ramp completed via Quidax`);
        console.log(`[QUIDAX_WEBHOOK] Crypto will arrive in user wallet shortly`);
        console.log(`[QUIDAX_WEBHOOK] celo-deposit-webhook will handle: NC credit + sweep`);
        
        // Send notification with email via edge function
        try {
          await fetch(`${SUPABASE_URL}/functions/v1/send-notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
            },
            body: JSON.stringify({
              userId: transaction.user_id,
              type: 'deposit',
              title: 'Crypto Purchase Complete! 🎉',
              message: `Your purchase of ${token_amount || transaction.token_amount} USDT is being processed. You'll be credited shortly when it arrives in your wallet.`,
              metadata: { 
                reference, 
                status, 
                fiat_amount: fiat_amount || transaction.fiat_amount,
                transactionType: 'Deposit',
                amount: `₦${fiat_amount || transaction.fiat_amount}`
              },
              sendEmail: true,
              emailTemplate: 'transaction',
              attachPDF: true
            })
          });
          console.log(`[QUIDAX_WEBHOOK] Email notification sent for on-ramp`);
        } catch (emailErr) {
          console.error(`[QUIDAX_WEBHOOK] Failed to send email notification:`, emailErr);
          // Fallback to direct insert
          await supabase.from('notifications').insert({
            user_id: transaction.user_id,
            type: 'transaction',
            title: 'Crypto Purchase Complete! 🎉',
            message: `Your purchase of ${token_amount || transaction.token_amount} USDT is being processed. You'll be credited shortly when it arrives in your wallet.`,
            metadata: { reference, status, fiat_amount: fiat_amount || transaction.fiat_amount }
          });
        }
        
      } else if (status === 'failed' || status === 'cancelled') {
        console.log(`[QUIDAX_WEBHOOK] ❌ On-ramp failed: ${reference}`);
        
        await supabase.from('notifications').insert({
          user_id: transaction.user_id,
          type: 'transaction',
          title: 'Deposit Failed',
          message: `Your deposit of ₦${fiat_amount || transaction.fiat_amount} could not be completed. Please contact support if you were charged.`,
          metadata: { reference, status }
        });
      } else {
        console.log(`[QUIDAX_WEBHOOK] On-ramp status update: ${status}`);
      }
      
    } else if (txType === 'off_ramp') {
      // OFF-RAMP: User sold crypto for fiat
      
      if (status === 'completed' || status === 'success') {
        console.log(`[QUIDAX_WEBHOOK] ✅ Off-ramp completed: ${token_amount || transaction.token_amount} USDT → ${fiat_amount || transaction.fiat_amount} NGN`);

        // Update wallet transaction to completed
        const { error: wtError } = await supabase
          .from('wallet_transactions')
          .update({ status: 'completed' })
          .eq('user_id', transaction.user_id)
          .eq('kind', 'quidax_withdrawal')
          .eq('reference', reference)
          .eq('status', 'pending');

        if (wtError) {
          console.error("[QUIDAX_WEBHOOK] Failed to update wallet transaction:", wtError);
        }

        // Send notification with email
        try {
          await fetch(`${SUPABASE_URL}/functions/v1/send-notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
            },
            body: JSON.stringify({
              userId: transaction.user_id,
              type: 'withdrawal',
              title: 'Withdrawal Successful! 💰',
              message: `₦${fiat_amount || transaction.fiat_amount} has been sent to your bank account. It should arrive shortly.`,
              metadata: { 
                reference, 
                fiat_amount: fiat_amount || transaction.fiat_amount, 
                token_amount: token_amount || transaction.token_amount,
                transactionType: 'Withdrawal',
                amount: `₦${fiat_amount || transaction.fiat_amount}`,
                status: 'Completed'
              },
              sendEmail: true,
              emailTemplate: 'transaction',
              attachPDF: true
            })
          });
          console.log(`[QUIDAX_WEBHOOK] Email notification sent for withdrawal`);
        } catch (emailErr) {
          console.error(`[QUIDAX_WEBHOOK] Failed to send email notification:`, emailErr);
          await supabase.from('notifications').insert({
            user_id: transaction.user_id,
            type: 'transaction',
            title: 'Withdrawal Successful! 💰',
            message: `₦${fiat_amount || transaction.fiat_amount} has been sent to your bank account. It should arrive shortly.`,
            metadata: { reference, fiat_amount: fiat_amount || transaction.fiat_amount, token_amount: token_amount || transaction.token_amount }
          });
        }
        
      } else if (status === 'failed' || status === 'cancelled') {
        console.log(`[QUIDAX_WEBHOOK] ❌ Off-ramp failed: ${reference}`);

        console.log("[QUIDAX_WEBHOOK] Atomic refund result:", atomicRefundResult);

        // Mark the matching pending withdrawal as failed. The actual refund
        // credit and ledger entry were committed atomically by the RPC.
        const { error: withdrawalUpdateError } = await supabase
          .from('wallet_transactions')
          .update({ status: 'failed' })
          .eq('user_id', transaction.user_id)
          .eq('kind', 'quidax_withdrawal')
          .eq('reference', reference)
          .eq('status', 'pending');
        if (withdrawalUpdateError) {
          console.error("[QUIDAX_WEBHOOK] Failed to mark withdrawal failed:", withdrawalUpdateError);
          throw withdrawalUpdateError;
        }

        await supabase.from('notifications').insert({
          user_id: transaction.user_id,
          type: 'transaction',
          title: 'Withdrawal Failed',
          message: `Your withdrawal of ₦${transaction.fiat_amount} could not be completed. Funds have been refunded to your wallet.`,
          metadata: { reference, status }
        });
      } else {
        console.log(`[QUIDAX_WEBHOOK] Off-ramp status update: ${status}`);
      }
    }

    console.log(`[QUIDAX_WEBHOOK] ✅ Webhook processed successfully`);
    
    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    console.error("[QUIDAX_WEBHOOK] Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500
    });
  }
});
