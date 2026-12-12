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

  try {
    // Verify Quidax's documented timestamped HMAC before parsing or acting on payload data.
    const signingSecret = Deno.env.get("QUIDAX_WEBHOOK_SECRET");
    if (!signingSecret || signingSecret.length < 32) {
      console.error("[QUIDAX_WEBHOOK] QUIDAX_WEBHOOK_SECRET is missing or too short");
      return new Response(JSON.stringify({ error: "Webhook verification is not configured" }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const rawBody = await req.text();
    if (rawBody.length > 1024 * 1024) {
      return new Response(JSON.stringify({ error: "Payload too large" }), {
        status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const signatureHeader = req.headers.get("quidax-signature");
    if (!signatureHeader) {
      return new Response(JSON.stringify({ error: "Missing Quidax signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const signatureParts = new Map(signatureHeader.split(",").map((part) => {
      const separator = part.indexOf("=");
      return separator < 0 ? ["", ""] : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
    }));
    const timestamp = signatureParts.get("t") ?? signatureParts.get("timestamp");
    const signatureHex = signatureParts.get("signature") ?? signatureParts.get("v1");
    const timestampSeconds = Number(timestamp);
    if (!timestamp || !Number.isSafeInteger(timestampSeconds) || timestampSeconds <= 0 ||
        !signatureHex || !/^[0-9a-f]{64}$/i.test(signatureHex)) {
      return new Response(JSON.stringify({ error: "Malformed Quidax signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Quidax retries failed deliveries for up to 24 hours; allow that retry horizon,
    // but reject timestamps materially in the future.
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (timestampSeconds > nowSeconds + 300 || timestampSeconds < nowSeconds - 25 * 60 * 60) {
      return new Response(JSON.stringify({ error: "Expired Quidax signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const key = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(signingSecret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]
    );
    const signatureBytes = new Uint8Array(signatureHex.match(/.{2}/g)!.map((byte) => parseInt(byte, 16)));
    const signedPayload = new TextEncoder().encode(`${timestamp}.${rawBody}`);
    const signatureValid = await crypto.subtle.verify("HMAC", key, signatureBytes, signedPayload);
    if (!signatureValid) {
      return new Response(JSON.stringify({ error: "Invalid Quidax signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const webhookData = JSON.parse(rawBody);
    console.log("[QUIDAX_WEBHOOK] Verified webhook received");

    const eventData = webhookData?.data && typeof webhookData.data === "object" ? webhookData.data : webhookData;
    const reference = String(eventData?.merchant_reference || webhookData?.merchant_reference || eventData?.reference || webhookData?.reference || "");
    const providerStatus = eventData?.status || webhookData?.status;
    const status = providerStatus === "successful" ? "completed" : providerStatus;
    const token_amount = eventData?.from_amount ?? eventData?.token_amount ?? webhookData?.token_amount;
    const fiat_amount = eventData?.to_amount ?? eventData?.fiat_amount ?? webhookData?.fiat_amount;
    const allowedStatuses = new Set([
      "pending", "processing", "completed", "success", "successful", "failed", "cancelled",
      "crypto_received", "on_hold", "needs_attention", "rejected", "deposit_failed_aml"
    ]);
    if (typeof status !== "string" || !allowedStatuses.has(status)) {
      return new Response(JSON.stringify({ error: "Unsupported transaction status" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (!reference || typeof reference !== "string" || reference.length > 200) {
      console.error("[QUIDAX_WEBHOOK] No reference in webhook data");
      return new Response(JSON.stringify({ error: "No reference" }), { status: 400 });
    }

    // Find transaction in database
    let transaction: any = null;
    const { data: byMerchantReference } = await supabase
      .from('quidax_transactions').select('*').eq('reference', reference).maybeSingle();
    transaction = byMerchantReference;
    if (!transaction && eventData?.reference && eventData.reference !== reference) {
      const { data: byProviderReference } = await supabase
        .from('quidax_transactions').select('*')
        .eq('quidax_data->>provider_reference', String(eventData.reference)).maybeSingle();
      transaction = byProviderReference;
    }
    if (!transaction) {
      console.error("[QUIDAX_WEBHOOK] Transaction not found for merchant/provider reference:", reference);
      return new Response(JSON.stringify({ error: "Transaction not found" }), { status: 404 });
    }
    const localReference = transaction.reference;
    const priorQuidaxData: any = transaction.quidax_data || {};

    console.log(`[QUIDAX_WEBHOOK] Processing ${transaction.transaction_type} for user ${transaction.user_id}`);

    // Use the database transaction type, never a caller-supplied type.
    const txType = transaction.transaction_type;
    const terminalStatuses = ["completed", "success", "failed", "cancelled", "rejected", "deposit_failed_aml"];
    if (terminalStatuses.includes(transaction.status)) {
      console.log("[QUIDAX_WEBHOOK] Duplicate/late terminal event ignored:", reference);
      return new Response(JSON.stringify({ success: true, duplicate: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Claim the terminal transition atomically. Only one delivery can move this
    // transaction out of a non-terminal state, preventing duplicate refund paths.
    const verifiedTokenAmount = Number(token_amount);
    const verifiedFiatAmount = Number(fiat_amount);
    const transactionUpdate: Record<string, unknown> = {
      status,
      quidax_data: {
        ...priorQuidaxData,
        provider_status: providerStatus,
        last_webhook: webhookData,
        webhook_received_at: new Date().toISOString(),
        ...(Number.isFinite(verifiedTokenAmount) && verifiedTokenAmount > 0 ? { confirmed_token_amount: verifiedTokenAmount } : {}),
        ...(Number.isFinite(verifiedFiatAmount) && verifiedFiatAmount > 0 ? { confirmed_fiat_amount: verifiedFiatAmount, fiat_currency: 'NGN' } : {}),
      },
      updated_at: new Date().toISOString()
    };
    if (Number.isFinite(verifiedTokenAmount) && verifiedTokenAmount > 0) transactionUpdate.token_amount = verifiedTokenAmount;
    if (Number.isFinite(verifiedFiatAmount) && verifiedFiatAmount > 0) transactionUpdate.fiat_amount = verifiedFiatAmount;

    const { data: transitioned, error: updateError } = await supabase
      .from('quidax_transactions')
      .update(transactionUpdate)
      .eq('reference', localReference)
      .not('status', 'in', '("completed","success","failed","cancelled","rejected","deposit_failed_aml")')
      .select('id')
      .maybeSingle();

    if (updateError) {
      console.error("[QUIDAX_WEBHOOK] Failed to claim transaction transition:", updateError);
      return new Response(JSON.stringify({ error: "Could not safely process transaction event" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (!transitioned) {
      return new Response(JSON.stringify({ success: true, duplicate: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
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
      // Legacy hosted-widget transactions are provider-managed. New master-wallet
      // transactions must also prove that our Celo transfer was confirmed.
      const isMasterWalletCashout = priorQuidaxData?.payout_source === 'naijalancers_master_wallet';

      if (status === 'completed' || status === 'success') {
        if (isMasterWalletCashout) {
          let transferConfirmed = priorQuidaxData?.transfer_confirmed === true;
          const txHash = typeof priorQuidaxData?.tx_hash === 'string' ? priorQuidaxData.tx_hash : transaction.tx_hash;

          // The Quidax webhook can race the Edge Function's final DB update. Verify
          // the stored Celo transaction receipt directly before completing the NC ledger.
          if (!transferConfirmed && typeof txHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(txHash)) {
            try {
              const rpcResponse = await fetch('https://forno.celo.org', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ jsonrpc: '2.0', method: 'eth_getTransactionReceipt', params: [txHash], id: 1 }),
                signal: AbortSignal.timeout(10000),
              });
              const rpcPayload = await rpcResponse.json();
              transferConfirmed = rpcPayload?.result?.status === '0x1';
            } catch (rpcError) {
              console.error('[QUIDAX_WEBHOOK] Could not verify Celo transfer receipt; provider webhook will be retried.');
            }
          }

          if (!transferConfirmed || !txHash) {
            await supabase.from('quidax_transactions').update({ status: 'processing' }).eq('reference', localReference);
            return new Response(JSON.stringify({ error: 'Waiting for confirmed master-wallet transfer receipt' }), {
              status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }

          // Only a verified Quidax payout success may consume the reserved NC.
          // The RPC is idempotent, so webhook retries are safe after partial finalization.
          const reservationReference = priorQuidaxData?.reservation_reference;
          if (typeof reservationReference !== 'string' || !reservationReference.startsWith('QXNC_')) {
            console.error('[QUIDAX_WEBHOOK] Missing master-wallet NC reservation reference:', localReference);
            await supabase.from('quidax_transactions').update({ status: 'processing' }).eq('reference', localReference);
            return new Response(JSON.stringify({ error: 'NC reservation reconciliation required' }), {
              status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }
          const { data: reservationCommitted, error: reservationError } = await supabase.rpc(
            'commit_withdrawable_balance', { p_reference: reservationReference }
          );
          if (reservationError || reservationCommitted !== true) {
            console.error('[QUIDAX_WEBHOOK] Could not commit NC reservation after verified payout:', reservationError?.message || reservationCommitted);
            await supabase.from('quidax_transactions').update({ status: 'processing' }).eq('reference', localReference);
            return new Response(JSON.stringify({ error: 'NC balance finalization requires reconciliation' }), {
              status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }

          const { data: completedLedger, error: ledgerError } = await supabase.from('wallet_transactions').update({
            status: 'completed',
            metadata: {
              provider: 'quidax',
              merchant_reference: localReference,
              tx_hash: txHash,
              transfer_confirmed: true,
              payout_status: status,
              reservation_reference: reservationReference,
              nc_committed: true,
            },
          }).eq('user_id', transaction.user_id).eq('reference', localReference).eq('kind', 'quidax_sell_pending')
            .in('status', ['processing', 'pending'])
            .select('id').maybeSingle();

          if (ledgerError || !completedLedger) {
            console.error('[QUIDAX_WEBHOOK] Master-wallet ledger completion failed or pending ledger was missing:', ledgerError?.message || 'No matching pending ledger row');
            await supabase.from('quidax_transactions').update({ status: 'processing' }).eq('reference', localReference);
            return new Response(JSON.stringify({ error: 'Ledger reconciliation required' }), {
              status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }

          const { error: finalizationError } = await supabase.from('quidax_transactions').update({
            status: 'completed',
            quidax_data: {
              ...priorQuidaxData,
              tx_hash: txHash,
              transfer_confirmed: true,
              transfer_state: 'confirmed',
              provider_status: status,
              last_webhook: webhookData,
              webhook_received_at: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
          }).eq('reference', localReference).eq('status', 'completed');

          if (finalizationError) {
            console.error('[QUIDAX_WEBHOOK] Quidax transaction finalization failed:', finalizationError.message);
            await supabase.from('quidax_transactions').update({ status: 'processing' }).eq('reference', localReference);
            return new Response(JSON.stringify({ error: 'Withdrawal finalization requires reconciliation' }), {
              status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }
        }

        // Send success notification only after the internal transfer is verified
        // for master-wallet cash-outs. Legacy hosted widget cash-outs retain their
        // original provider-managed notification behavior.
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
                reference: localReference,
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
        } catch (emailErr) {
          console.error('[QUIDAX_WEBHOOK] Withdrawal notification failed:', emailErr);
          await supabase.from('notifications').insert({
            user_id: transaction.user_id,
            type: 'transaction',
            title: 'Withdrawal Successful! 💰',
            message: `₦${fiat_amount || transaction.fiat_amount} has been sent to your bank account. It should arrive shortly.`,
            metadata: { reference: localReference, fiat_amount: fiat_amount || transaction.fiat_amount, token_amount: token_amount || transaction.token_amount }
          });
        }

      } else if (status === 'failed' || status === 'cancelled' || status === 'rejected' || status === 'deposit_failed_aml') {
        console.log(`[QUIDAX_WEBHOOK] ❌ Off-ramp failed: ${localReference}`);

        if (isMasterWalletCashout) {
          // The platform may already have sent USDT or may have an ambiguous
          // broadcast. Never auto-refund NC from a provider failure webhook.
          await supabase.from('wallet_transactions').update({
            status: 'needs_attention',
            metadata: {
              provider: 'quidax',
              merchant_reference: localReference,
              tx_hash: priorQuidaxData?.tx_hash || transaction.tx_hash || null,
              transfer_confirmed: priorQuidaxData?.transfer_confirmed === true,
              payout_status: status,
              reconciliation_required: true,
            },
          }).eq('user_id', transaction.user_id).eq('reference', localReference).eq('kind', 'quidax_sell_pending');
          await supabase.from('quidax_transactions').update({ status: 'needs_attention' }).eq('reference', localReference);
          await supabase.from('notifications').insert({
            user_id: transaction.user_id,
            type: 'transaction',
            title: 'Quidax cash-out needs review',
            message: 'Quidax could not complete this bank payout. NaijaLancers is checking the crypto transfer and payout status. Please do not submit another withdrawal; contact support if you need help.',
            metadata: { reference: localReference, status, review_required: true },
          });
          return new Response(JSON.stringify({ success: true, review_required: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        // Legacy hosted-widget transactions have no NaijaLancers NC reservation.
        await supabase.from('notifications').insert({
          user_id: transaction.user_id,
          type: 'transaction',
          title: 'Withdrawal Failed',
          message: `Quidax reported that your cash-out of ₦${transaction.fiat_amount} failed. If Quidax charged you, contact support with reference ${localReference}.`,
          metadata: { reference: localReference, status }
        });
      } else if (status === 'needs_attention' || status === 'on_hold') {
        console.log(`[QUIDAX_WEBHOOK] Off-ramp requires provider review: ${localReference}`);
        if (transaction.status !== status) {
          await supabase.from('notifications').insert({
            user_id: transaction.user_id,
            type: 'transaction',
            title: 'Quidax cash-out needs review',
            message: 'Quidax has paused this cash-out for additional review. Your withdrawal is on hold while NaijaLancers verifies the payout and any crypto transfer. Please do not submit another withdrawal; contact support if you need help.',
            metadata: { reference: localReference, status, provider: 'quidax', review_required: true },
          });
        }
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
