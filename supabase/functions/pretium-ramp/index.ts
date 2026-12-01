import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ethers } from "https://esm.sh/ethers@6.7.0";
import CryptoJS from "https://esm.sh/crypto-js@4.1.1";
import { commitWithdrawal, refundWithdrawal, reserveWithdrawal } from "../_shared/withdrawal-security.ts";
import { getWithdrawalAccountAgeError } from "../_shared/account-age.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BUILD = "2026-09-08-onramp-fix";

const CELO_RPC = "https://forno.celo.org";
const USDT_ADDRESS_CELO = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e";
const CUSD_ADDRESS_CELO = "0x765DE816845861e75A25fCA122bb6898B8B1282a";

const PRETIUM_BASE = "https://api.xwift.africa";

const USDT_TO_FIAT: Record<string, number> = {
  NGN: 1600, KES: 130, GHS: 12, UGX: 3800, MWK: 1700, CDF: 2800, ETB: 130,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });

function normalizeHexKey(raw: string): string {
  let k = raw.trim().replace(/^['"]|['"]$/g, "").replace(/\s+/g, "");
  if (!k.startsWith("0x") && !k.startsWith("0X")) k = "0x" + k;
  const hex = k.slice(2);
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`Master wallet private key malformed: expected 0x + 64 hex chars, got length ${hex.length}.`);
  }
  return k;
}

/**
 * Load master wallet key — mirrors celo-withdrawal/process-quidax-sell:
 * 1. Prefer encrypted key in system_settings.master_wallet_encrypted
 *    (decrypted with WALLET_ENCRYPTION_SECRET)
 * 2. Fall back to raw CELO_MASTER_WALLET_PRIVATE_KEY env var
 */
async function loadMasterKey(supabaseAdmin: any): Promise<string> {
  try {
    const { data } = await supabaseAdmin
      .from("system_settings").select("value")
      .eq("key", "master_wallet_encrypted").maybeSingle();
    if (data?.value) {
      const encSecret = Deno.env.get("WALLET_ENCRYPTION_SECRET");
      if (!encSecret) throw new Error("WALLET_ENCRYPTION_SECRET is not configured");
      const decrypted = CryptoJS.AES.decrypt(data.value, encSecret).toString(CryptoJS.enc.Utf8);
      if (decrypted && decrypted.length >= 64) return normalizeHexKey(decrypted);
    }
  } catch (e) {
    console.warn("[PRETIUM-RAMP] encrypted master key load failed:", (e as Error)?.message);
  }
  const raw = Deno.env.get("CELO_MASTER_WALLET_PRIVATE_KEY");
  if (!raw) throw new Error("Master wallet key unavailable (system_settings.master_wallet_encrypted missing and CELO_MASTER_WALLET_PRIVATE_KEY not set)");
  return normalizeHexKey(raw);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const PRETIUM_KEY = Deno.env.get("PRETIUM_CONSUMER_KEY")?.trim();
    if (!PRETIUM_KEY) throw new Error("PRETIUM_CONSUMER_KEY not configured");

    const callPretium = async (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set("x-api-key", PRETIUM_KEY);
      if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
      const resp = await fetch(`${PRETIUM_BASE}${path}`, { ...init, headers });
      const text = await resp.text();
      let data: any = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* keep raw */ }
      return { resp, data, raw: text };
    };

    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // Read-only market lookups carry no user data — allow them without a session
    // so the deposit form can show live availability before sign-in.
    const PUBLIC_ACTIONS = new Set(["banks", "exchangeRate", "onrampStatus"]);

    const authHeader = req.headers.get("Authorization");
    let user: any = null;
    if (!PUBLIC_ACTIONS.has(action)) {
      if (!authHeader) return json({ error: "Missing authorization" }, 401);
      const { data: authData, error: authErr } = await supabaseAuth.auth.getUser(
        authHeader.replace("Bearer ", "")
      );
      if (authErr || !authData?.user) return json({ error: "Unauthorized" }, 401);
      user = authData.user;
    }


    // ---------- Public lookups ----------
    if (action === "banks") {
      const { resp, data, raw } = await callPretium("/v1/banks", { method: "POST" });
      if (!resp.ok) return json({ success: false, error: data?.message || raw });
      return json({ success: true, banks: data?.data || [] });
    }

    if (action === "validateAccount") {
      const { account_number, bank_code, currency = "NGN" } = body;
      if (!account_number || !bank_code) return json({ error: "account_number and bank_code required" }, 400);
      const { resp, data, raw } = await callPretium(`/v1/validation/${currency}`, {
        method: "POST",
        body: JSON.stringify({ account_number: String(account_number), bank_code: String(bank_code) }),
      });
      if (!resp.ok || data?.code && data.code >= 400) {
        return json({ success: false, error: data?.message || raw });
      }
      return json({ success: true, ...data?.data });
    }

    if (action === "exchangeRate") {
      const { currency_code } = body;
      const { resp, data, raw } = await callPretium("/v1/exchange-rate", {
        method: "POST",
        body: JSON.stringify({ currency_code }),
      });
      if (!resp.ok) return json({ success: false, error: data?.message || raw });
      return json({ success: true, ...data?.data });
    }

    // ---------- Off-ramp NGN: convert NC → bank ----------
    if (action === "offrampNGN") {
      const accountAgeError = getWithdrawalAccountAgeError(user.created_at);
      if (accountAgeError) return json({ error: accountAgeError }, 403);

      // Enforce the same withdrawal verification requirement server-side.
      // The UI check is for feedback only and must not be the security boundary.
      const { data: verificationProfile, error: verificationError } = await supabaseAdmin
        .from("profiles")
        .select("verification_level")
        .eq("user_id", user.id)
        .maybeSingle();
      if (verificationError) {
        console.error("[PRETIUM-RAMP] verification lookup failed:", verificationError.message);
        return json({ error: "Unable to verify account eligibility. Please try again." }, 500);
      }
      if (!["verified", "fully_verified"].includes(verificationProfile?.verification_level || "")) {
        return json({ error: "Complete account verification before withdrawing funds." }, 403);
      }

      const { ncAmount, account_name, account_number, bank_name, bank_code, dryRun } = body;
      if (typeof ncAmount !== "number" || !Number.isFinite(ncAmount) || ncAmount < 1000) {
        return json({ error: "Minimum withdrawal is NC 1000" }, 400);
      }
      if (!account_number || !bank_code || !account_name || !bank_name) {
        return json({ error: "Missing bank details" }, 400);
      }

      // Dry-run: validate end-to-end wiring without debiting funds or sending on-chain.
      // Re-runs validateAccount + exchange-rate + master-wallet balance check.
      if (dryRun) {
        const checks: Record<string, any> = {};
        const v = await callPretium(`/v1/validation/NGN`, {
          method: "POST",
          body: JSON.stringify({ account_number: String(account_number), bank_code: String(bank_code) }),
        });
        checks.validateAccount = { ok: v.resp.ok, status: v.resp.status, body: v.data };
        const r = await callPretium(`/v1/exchange-rate`, {
          method: "POST",
          body: JSON.stringify({ currency_code: "NGN" }),
        });
        checks.exchangeRate = { ok: r.resp.ok, status: r.resp.status, body: r.data };
        try {
          const masterPk = await loadMasterKey(supabaseAdmin);
          const settlement = Deno.env.get("PRETIUM_SETTLEMENT_ADDRESS")?.trim();
          if (!settlement) throw new Error("Settlement address not configured");
          const provider = new ethers.JsonRpcProvider(CELO_RPC);
          const signer = new ethers.Wallet(masterPk, provider);
          const erc20 = new ethers.Contract(
            USDT_ADDRESS_CELO,
            ["function decimals() view returns (uint8)", "function balanceOf(address) view returns (uint256)"],
            signer,
          );
          const decimals: number = Number(await erc20.decimals());
          const bal: bigint = await erc20.balanceOf(signer.address);
          const usdtNeeded = Number(ncAmount) / 1600;
          const value = ethers.parseUnits(usdtNeeded.toFixed(decimals), decimals);
          checks.masterWallet = {
            ok: true,
            address: signer.address,
            settlement,
            usdt_balance: ethers.formatUnits(bal, decimals),
            usdt_needed: usdtNeeded.toFixed(decimals),
            sufficient: bal >= value,
          };
        } catch (e: any) {
          checks.masterWallet = { ok: false, error: e?.message || "unknown" };
        }
        const allOk = checks.validateAccount?.ok && checks.exchangeRate?.ok && checks.masterWallet?.ok && checks.masterWallet?.sufficient;
        return json({
          success: true,
          dryRun: true,
          allOk,
          message: allOk
            ? "All Pretium checks passed. Live withdrawal would succeed."
            : "Pretium dry-run found one or more issues — see checks.",
          checks,
        });
      }

      // 1 NC == ₦1 (internal). Fiat payout amount equals NC amount.
      const fiatAmount = Math.round(Number(ncAmount));

      // CRITICAL: fetch Pretium's LIVE NGN/USDT rate so the on-chain USDT we
      // send matches what they expect. Hardcoding 1600 caused
      // "amount mismatch equivalent amount in USD" + auto-refunds.
      let pretiumRate = 0;
      try {
        const { resp: rResp, data: rData } = await callPretium("/v1/exchange-rate", {
          method: "POST",
          body: JSON.stringify({ currency_code: "NGN" }),
        });
        if (rResp.ok) {
          // Pretium returns { data: { selling_rate, buying_rate } } — for offramp
          // (we sell USDT, they pay NGN) use buying_rate; fall back to selling_rate.
          const d = rData?.data || {};
          pretiumRate = Number(d.buying_rate || d.selling_rate || d.rate || 0);
        }
      } catch (e) {
        console.warn("[PRETIUM-RAMP] rate fetch failed:", (e as Error)?.message);
      }
      if (!pretiumRate || pretiumRate < 100) {
        return json({ error: "Could not fetch Pretium exchange rate. Try again shortly." }, 502);
      }
      const usdtAmount = Number((fiatAmount / pretiumRate).toFixed(6));
      console.log(`[PRETIUM-RAMP] rate=${pretiumRate} NGN/USDT → ${fiatAmount} NGN = ${usdtAmount} USDT`);

      const webhookSecret = Deno.env.get("PRETIUM_WEBHOOK_SECRET")?.trim();
      if (!webhookSecret || webhookSecret.length < 32) {
        return json({ error: "Pretium webhook security is not configured. Withdrawals are temporarily unavailable; contact support." }, 503);
      }

      const reference = crypto.randomUUID();

      await reserveWithdrawal(supabaseAdmin, user.id, ncAmount, body.transactionPin, reference);

      const { error: ledgerError } = await supabaseAdmin.from("wallet_transactions").insert({
        user_id: user.id,
        amount: -ncAmount,
        currency: "NC",
        kind: "withdrawal_pending",
        status: "pending",
        reference,
        metadata: { provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount, pretium_rate: pretiumRate, usdt_amount: usdtAmount, bank_code, account_number },
      });
      if (ledgerError) {
        await refundWithdrawal(supabaseAdmin, reference);
        throw new Error("Failed to record withdrawal transaction");
      }

      // Create the provider transaction before any payout request can trigger
      // a fast callback. The reference is unique and is the join key for every
      // subsequent wallet/provider state transition.
      const { error: pretiumRecordError } = await supabaseAdmin.from("pretium_transactions").insert({
        user_id: user.id,
        reference,
        type: "offramp",
        currency: "NGN",
        fiat_amount: fiatAmount,
        asset: "USDT",
        asset_amount: usdtAmount,
        chain: "CELO",
        status: "settlement_pending",
        bank_code: String(bank_code),
        account_number: String(account_number),
        account_name,
        metadata: { bank_name, ncAmount, pretium_rate: pretiumRate },
      });
      if (pretiumRecordError) {
        await refundWithdrawal(supabaseAdmin, reference);
        await supabaseAdmin.from("wallet_transactions").update({
          status: "failed", kind: "withdrawal_failed",
          metadata: { provider: "pretium", error: "Could not create provider transaction record", refunded: true },
        }).eq("reference", reference).eq("user_id", user.id);
        throw new Error("Could not create Pretium transaction record; reserved balance was refunded");
      }

      const refund = async (msg: string) => {
        await refundWithdrawal(supabaseAdmin, reference);
        const { error } = await supabaseAdmin.from("wallet_transactions").update({
          status: "failed", kind: "withdrawal_failed",
          metadata: { provider: "pretium", error: msg, refunded: true },
        }).eq("reference", reference).eq("user_id", user.id);
        const { error: providerError } = await supabaseAdmin.from("pretium_transactions").update({
          status: "failed",
          metadata: { provider: "pretium", error: msg, refunded: true },
          updated_at: new Date().toISOString(),
        }).eq("reference", reference).eq("user_id", user.id);
        if (error || providerError) throw new Error("Failed to update failed withdrawal records");
      };

      // Settlement: master wallet sends USDT to Pretium settlement address.
      // We invoke our existing celo-master-transfer edge function for the on-chain step.
      const settlementAddress = Deno.env.get("PRETIUM_SETTLEMENT_ADDRESS")?.trim();
      if (!settlementAddress) {
        await refund("PRETIUM_SETTLEMENT_ADDRESS not configured");
        return json({ error: "Pretium settlement address not configured. Contact admin." }, 500);
      }

      let txHash: string | null = null;
      let settlementSubmitted = false;
      try {
        const masterPk = await loadMasterKey(supabaseAdmin);
        const provider = new ethers.JsonRpcProvider(CELO_RPC);
        const signer = new ethers.Wallet(masterPk, provider);
        const erc20 = new ethers.Contract(
          USDT_ADDRESS_CELO,
          [
            "function transfer(address to, uint256 amount) returns (bool)",
            "function decimals() view returns (uint8)",
            "function balanceOf(address) view returns (uint256)",
          ],
          signer,
        );
        const decimals: number = Number(await erc20.decimals());
        const value = ethers.parseUnits(usdtAmount.toFixed(decimals), decimals);
        const bal: bigint = await erc20.balanceOf(signer.address);
        if (bal < value) throw new Error("Master wallet USDT balance too low");
        const tx = await erc20.transfer(ethers.getAddress(settlementAddress), value);
        settlementSubmitted = true;
        txHash = tx.hash;
        await Promise.all([
          supabaseAdmin.from("pretium_transactions").update({
            transaction_hash: txHash,
            status: "settlement_submitted",
            metadata: { bank_name, ncAmount, pretium_rate: pretiumRate, settlement_sent: true },
            updated_at: new Date().toISOString(),
          }).eq("reference", reference).eq("user_id", user.id),
          supabaseAdmin.from("wallet_transactions").update({
            metadata: { provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount, transaction_hash: txHash, settlement_sent: true },
          }).eq("reference", reference).eq("user_id", user.id),
        ]);
        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) throw new Error("Pretium settlement transfer was not confirmed successfully");
        txHash = receipt.hash || tx.hash;
        console.log("[PRETIUM-RAMP] Settlement tx:", txHash);
      } catch (err: any) {
        console.error("[PRETIUM-RAMP] settlement transfer failed:", err?.message);
        if (!settlementSubmitted) {
          await refund(`Settlement transfer failed: ${err?.message || "unknown"}`);
        } else {
          await Promise.all([
            supabaseAdmin.from("pretium_transactions").update({
              status: "reconciliation_required",
              transaction_hash: txHash,
              metadata: { bank_name, ncAmount, settlement_sent: true, reconciliation_required: true, settlement_error: err?.message || "unknown" },
              updated_at: new Date().toISOString(),
            }).eq("reference", reference).eq("user_id", user.id),
            supabaseAdmin.from("wallet_transactions").update({
              metadata: { provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount, transaction_hash: txHash, settlement_sent: true, reconciliation_required: true, settlement_error: err?.message || "unknown" },
            }).eq("reference", reference).eq("user_id", user.id),
          ]);
        }
        return json({ error: settlementSubmitted
          ? "Settlement transaction was broadcast but not confirmed. This withdrawal is under reconciliation; do not retry."
          : `Could not settle on-chain: ${err?.message || "unknown"}` }, 500);
      }

      try {
        await commitWithdrawal(supabaseAdmin, reference);
      } catch (commitError: any) {
        await Promise.all([
          supabaseAdmin.from("pretium_transactions").update({
            status: "reconciliation_required",
            transaction_hash: txHash,
            metadata: { bank_name, ncAmount, settlement_sent: true, reconciliation_required: true, commit_error: commitError?.message || "unknown" },
            updated_at: new Date().toISOString(),
          }).eq("reference", reference).eq("user_id", user.id),
          supabaseAdmin.from("wallet_transactions").update({
            metadata: { provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount, transaction_hash: txHash, settlement_sent: true, reconciliation_required: true, commit_error: commitError?.message || "unknown" },
          }).eq("reference", reference).eq("user_id", user.id),
        ]);
        return json({ error: "Settlement was sent but wallet reservation finalization failed. This withdrawal is under reconciliation; do not retry." }, 502);
      }
      const callback = new URL(`${Deno.env.get("SUPABASE_URL")}/functions/v1/pretium-webhook`);
      callback.searchParams.set("ref", reference);
      callback.searchParams.set("secret", webhookSecret);
      const callbackUrl = callback.toString();

      await supabaseAdmin.from("pretium_transactions").update({
        status: "pending",
        transaction_hash: txHash,
        metadata: { bank_name, ncAmount, pretium_rate: pretiumRate, settlement_sent: true },
        updated_at: new Date().toISOString(),
      }).eq("reference", reference).eq("user_id", user.id);

      const { resp: payResp, data: payData, raw: payRaw } = await callPretium("/v1/pay/NGN", {
        method: "POST",
        body: JSON.stringify({
          type: "BANK_TRANSFER",
          account_name, account_number, bank_name,
          bank_code: String(bank_code),
          amount: String(fiatAmount),
          chain: "CELO",
          transaction_hash: txHash,
          callback_url: callbackUrl,
        }),
      });

      if (!payResp.ok || payData?.code >= 400) {
        const msg = payData?.message || payRaw || "Pretium payout failed";
        const { error: reconciliationError } = await supabaseAdmin.from("wallet_transactions").update({
          status: "pending",
          metadata: {
            provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount,
            bank_code, account_number, transaction_hash: txHash,
            settlement_sent: true, payout_error: msg, reconciliation_required: true,
          },
        }).eq("reference", reference).eq("user_id", user.id);
        const { error: providerUpdateError } = await supabaseAdmin.from("pretium_transactions").update({
          status: "reconciliation_required",
          transaction_hash: txHash,
          metadata: { bank_name, ncAmount, settlement_sent: true, payout_error: msg, reconciliation_required: true },
          updated_at: new Date().toISOString(),
        }).eq("reference", reference).eq("user_id", user.id);
        if (reconciliationError || providerUpdateError) {
          throw new Error("Settlement was sent, but reconciliation details could not be fully recorded");
        }
        return json({ error: "Settlement was sent, but the payout was not confirmed. The transaction is being reconciled; do not retry this withdrawal." }, 502);
      }

      const txCode = payData?.data?.transaction_code || null;
      const { error: providerUpdateError } = await supabaseAdmin.from("pretium_transactions").update({
        transaction_code: txCode,
        status: "pending",
        transaction_hash: txHash,
        metadata: { bank_name, ncAmount, transaction_code: txCode, settlement_sent: true },
        updated_at: new Date().toISOString(),
      }).eq("reference", reference).eq("user_id", user.id);
      if (providerUpdateError) {
        await supabaseAdmin.from("wallet_transactions").update({
          metadata: { provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount, transaction_hash: txHash, reconciliation_required: true, provider_record_update_error: providerUpdateError.message },
        }).eq("reference", reference).eq("user_id", user.id);
        return json({ error: "Payout was submitted but its provider record needs reconciliation. Do not retry this withdrawal." }, 502);
      }

      await supabaseAdmin.from("wallet_transactions").update({
        kind: "withdrawal",
        metadata: {
          provider: "pretium", fiat_currency: "NGN", fiat_amount: fiatAmount,
          bank_code, account_number, account_name,
          transaction_code: txCode, transaction_hash: txHash,
          submitted_at: new Date().toISOString(),
        },
      }).eq("reference", reference).eq("user_id", user.id);

      return json({
        success: true, reference, transaction_code: txCode, fiatAmount,
        message: `₦${fiatAmount.toLocaleString()} withdrawal to ${account_number} is processing`,
      });
    }

    // ---------- On-ramp availability (diagnostic / preflight) ----------
    if (action === "onrampStatus") {
      const codes: string[] = Array.isArray(body.currencies) && body.currencies.length
        ? body.currencies.map((c: any) => String(c).toUpperCase())
        : ["KES", "GHS", "UGX", "MWK", "CDF"];
      const out: Record<string, any> = {};
      for (const c of codes) {
        const { resp, data, raw } = await callPretium("/v2/exchange-rate", {
          method: "POST",
          body: JSON.stringify({ currency_code: c }),
        });
        out[c] = resp.ok
          ? {
              ok: true,
              onramp: data?.data?.is_onramp_active !== false,
              offramp: data?.data?.is_offramp_active !== false,
              buying_rate: data?.data?.buying_rate,
              selling_rate: data?.data?.selling_rate,
            }
          : { ok: false, status: resp.status, error: data?.message || raw };
      }
      return json({ success: true, build: BUILD, markets: out });
    }

    // ---------- On-ramp (mobile money): KES/GHS/UGX/MWK/CDF ----------
    if (action === "onramp") {
      const { currency: rawCurrency, shortcode, amount, mobile_network, asset = "USDT" } = body;
      const currency = String(rawCurrency || "").toUpperCase();
      if (!currency || !shortcode || !amount || !mobile_network) {
        return json({ error: "currency, shortcode, amount, mobile_network are required" }, 400);
      }

      // Pretium's current onramp contract expects the local mobile-money
      // shortcode (for example 0712345678), not an E.164 dial string.
      const DIAL: Record<string, string> = {
        KES: "254", UGX: "256", GHS: "233", MWK: "265", CDF: "243", NGN: "234", ETB: "251",
      };
      const dial = DIAL[currency];
      const normalizeShortcode = (input: string): string => {
        let n = String(input).replace(/[^\d]/g, "");
        if (!dial) return n;
        if (n.startsWith("00" + dial)) n = n.slice(2);
        if (n.startsWith(dial)) n = n.slice(dial.length);
        return n.startsWith("0") ? n : "0" + n;
      };
      const msisdn = normalizeShortcode(shortcode);
      if (msisdn.length < 9 || msisdn.length > 11) return json({ error: "Enter a valid mobile money number" }, 400);

      // Preflight: is this market's onramp actually open right now?
      try {
        const { resp: sResp, data: sData } = await callPretium("/v2/exchange-rate", {
          method: "POST",
          body: JSON.stringify({ currency_code: currency }),
        });
        if (sResp.ok && sData?.data?.is_onramp_active === false) {
          return json({ error: `${currency} mobile-money deposits are temporarily paused by the provider. Please try another method or try again later.` }, 503);
        }
        if (sResp.status === 401 || sResp.status === 403) {
          return json({ error: sData?.message || "Pretium rejected our API credentials for this market." }, 502);
        }
      } catch (_e) { /* non-fatal — continue to the live call */ }

      const { data: profile } = await supabaseAdmin
        .from("profiles").select("celo_wallet_address").eq("user_id", user.id).maybeSingle();
      let address = (profile as any)?.celo_wallet_address;
      if (!address) {
        // Provision wallet if missing
        const wresp = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/create-user-wallet`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": authHeader,
            "apikey": Deno.env.get("SUPABASE_ANON_KEY") ?? "",
          },
        });
        const wdata = await wresp.json().catch(() => ({}));
        if (!wresp.ok || !wdata?.address) {
          console.error("[PRETIUM-RAMP] wallet provisioning failed", wresp.status, wdata?.error || wdata?.message || "Unknown error");
          return json({ error: wdata?.error || wdata?.message || `Could not provision wallet (${wresp.status})` }, 500);
        }
        address = wdata.address;
      }

      const webhookSecret = Deno.env.get("PRETIUM_WEBHOOK_SECRET")?.trim();
      if (!webhookSecret || webhookSecret.length < 32) {
        return json({ error: "Pretium webhook security is not configured. Deposits are temporarily unavailable; contact support." }, 503);
      }

      const reference = crypto.randomUUID();
      const callback = new URL(`${Deno.env.get("SUPABASE_URL")}/functions/v1/pretium-webhook`);
      callback.searchParams.set("ref", reference);
      callback.searchParams.set("secret", webhookSecret);
      const callbackUrl = callback.toString();

      const payload = {
        shortcode: msisdn,
        amount: Number(amount),
        mobile_network: String(mobile_network),
        chain: "CELO",
        asset: String(asset),
        address,
        callback_url: callbackUrl,
        reference,
      };
      console.log(`[PRETIUM-RAMP] onramp ${currency}`, JSON.stringify({
        reference, shortcode: msisdn, amount: payload.amount, mobile_network,
        chain: payload.chain, asset: payload.asset, address,
      }));

      const { resp, data, raw } = await callPretium(`/v1/onramp/${currency}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!resp.ok || (data?.code && data.code >= 400)) {
        console.error(`[PRETIUM-RAMP] onramp ${currency} failed`, resp.status, raw?.slice(0, 500));
        return json({
          success: false,
          error: data?.message || raw || "Onramp failed",
          status: resp.status,
        });
      }

      const txCode = data?.data?.transaction_code || null;
      await supabaseAdmin.from("pretium_transactions").insert({
        user_id: user.id,
        reference,
        transaction_code: txCode,
        type: "onramp",
        currency,
        fiat_amount: Number(amount),
        asset,
        chain: "CELO",
        status: "pending",
        recipient_address: address,
        metadata: { shortcode: msisdn, mobile_network },
      });

      return json({
        success: true, reference, transaction_code: txCode,
        message: data?.data?.message || "Prompt sent. Approve on your phone to complete the deposit.",
      });
    }


    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (err: any) {
    console.error("[PRETIUM-RAMP] error:", err?.message);
    return json({ error: err?.message || "Internal error" }, 500);
  }
});
