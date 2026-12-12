import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { ethers } from "https://esm.sh/ethers@6.13.4";
import CryptoJS from "https://esm.sh/crypto-js@4.1.1";
import { assertWithdrawalEligible } from "./withdrawal-eligibility.ts";
import { reserveWithdrawal, refundWithdrawal } from "./withdrawal-security.ts";
import { fetchQuidaxSellLimits, fetchQuidaxSellQuote, quoteQuidaxSellForNgn } from "../_shared/quidax-sell-quote.ts";
import { validateQuidaxBankAccount } from "./bank-account-validation.ts";
import { ngnToNc } from "./cashout-accounting.ts";
import { normalizeNigerianBanks } from "./bank-list.ts";
import { verifyWidgetClaim } from "./widget-verification.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const privateKey = Deno.env.get("QUIDAX_PRIVATE_KEY") || "";
const widgetPublicKey = Deno.env.get("QUIDAX_PUBLIC_KEY") || "";
const base = "https://ramp-be.quidax.io/api/v1/merchants";
const rpcUrl = "https://forno.celo.org";
const chainId = 42220n;
const usdtAddress = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e";
const minNc = 3200;
const WIDGET_PROVIDER = "quidax_widget_master";
const WIDGET_WINDOW_MS = 20 * 60 * 1000;
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

async function authUser(req: Request) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) throw new Error("Please sign in again.");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Error("Your session has expired. Sign in again.");
  return data.user;
}

async function provider(path: string, init: RequestInit = {}) {
  if (!privateKey) throw new Error("Quidax merchant API is not configured. Contact support.");
  const res = await fetch(base + path, {
    ...init, signal: AbortSignal.timeout(20000),
    headers: { accept: "application/json", "x-private-key": privateKey,
      ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) },
  });
  const raw = await res.text();
  let data: any = null;
  try { data = JSON.parse(raw); } catch { /* ignore non-json provider errors */ }
  if (!res.ok || data?.status !== "ok") {
    const e = new Error(typeof data?.message === "string" ? data.message : "Quidax could not process this request.");
    (e as any).providerStatus = res.status;
    throw e;
  }
  return data;
}

function usdt(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000_000) throw new Error("Enter a valid USDT amount.");
  const s = n.toFixed(6);
  if (Number(s) <= 0) throw new Error("USDT amount is too small.");
  return s;
}

async function quote(amount: string) {
  const numericAmount = Number(amount);
  const limits = await fetchQuidaxSellLimits(base, privateKey);
  if (!Number.isFinite(numericAmount) || numericAmount < limits.min || numericAmount > limits.max) {
    throw new Error(`Enter a USDT amount between ${limits.min} and ${limits.max}.`);
  }
  const result = await fetchQuidaxSellQuote(base, privateKey, numericAmount, "celo");
  if (result.payout < minNc) throw new Error("This amount is below the NaijaLancers minimum cash-out of NC 3,200.");
  return result;
}

async function profile(userId: string) {
  const { data, error } = await db.from("profiles").select("full_name")
    .eq("user_id", userId).maybeSingle();
  if (error || !data?.full_name?.trim()) throw new Error("Add your full name to your profile before withdrawing.");
  return data;
}

async function reserve(userId: string, amount: number, pin: string, ref: string) {
  const { data, error } = await db.rpc("reserve_withdrawable_balance", {
    p_user_id: userId, p_amount: amount, p_pin: pin, p_reference: ref,
  });
  if (error) throw new Error("Unable to authorize withdrawal.");
  const messages: Record<string, string> = {
    invalid_amount: "Invalid withdrawal amount.",
    insufficient_balance: "Insufficient withdrawable NC balance.",
    pin_not_set: "Set up your transaction PIN first.",
    pin_locked: "Too many incorrect PIN attempts. Try again in 15 minutes.",
    duplicate_reference: "Duplicate withdrawal request.",
  };
  if (data !== "ok") throw new Error(messages[String(data)] || "Incorrect transaction PIN.");
}
async function refund(ref: string) {
  const { data, error } = await db.rpc("refund_withdrawable_balance", { p_reference: ref });
  if (error || data !== true) throw new Error("Unable to safely restore the reserved NC. Contact support.");
}
async function commit(ref: string) {
  const { data, error } = await db.rpc("commit_withdrawable_balance", { p_reference: ref });
  if (error || data !== true) throw new Error("The confirmed transfer needs balance reconciliation.");
}

async function masterWallet() {
  const encryption = Deno.env.get("WALLET_ENCRYPTION_SECRET") || "";
  if (encryption.length < 32) throw new Error("Master wallet encryption is not configured.");
  const { data, error } = await db.from("system_settings").select("key,value")
    .in("key", ["master_wallet_encrypted", "master_wallet_address"]);
  if (error) throw new Error("Could not load the platform payout wallet.");
  const settings = new Map((data || []).map((r: any) => [r.key, r.value]));
  const encrypted = settings.get("master_wallet_encrypted");
  const expected = settings.get("master_wallet_address");
  if (typeof encrypted !== "string" || typeof expected !== "string" || !ethers.isAddress(expected)) {
    throw new Error("NaijaLancers master wallet is not configured.");
  }
  const pk = CryptoJS.AES.decrypt(encrypted, encryption).toString(CryptoJS.enc.Utf8);
  if (!/^(?:0x)?[0-9a-fA-F]{64}$/.test(pk)) throw new Error("Master wallet could not be unlocked.");
  const rpc = new ethers.JsonRpcProvider(rpcUrl);
  const network = await rpc.getNetwork();
  if (network.chainId !== chainId) throw new Error("Celo network verification failed.");
  const wallet = new ethers.Wallet(pk.startsWith("0x") ? pk : "0x" + pk, rpc);
  if (ethers.getAddress(wallet.address) !== ethers.getAddress(expected)) throw new Error("Master wallet address verification failed.");
  return wallet;
}

// ---- Widget cash-out helpers -------------------------------------------------------------
// Only the caller that moves a row awaiting_wallet -> releasing may refund its reservation, so
// expiry, cancel and a late wallet callback can never refund or send twice.
async function releaseUnsentWidgetCashout(row: any, finalStatus: "expired" | "cancelled") {
  const { data: claimed } = await db.from("quidax_transactions")
    .update({ status: "releasing", updated_at: new Date().toISOString() })
    .eq("id", row.id).eq("status", "awaiting_wallet").select("id").maybeSingle();
  if (!claimed) return false;
  const resRef = row.quidax_data?.reservation_reference;
  try {
    if (typeof resRef !== "string" || !resRef.startsWith("QXNC_")) throw new Error("missing reservation");
    await refund(resRef);
  } catch {
    await db.from("quidax_transactions").update({
      status: "needs_attention", updated_at: new Date().toISOString(),
      quidax_data: { ...(row.quidax_data || {}), reconciliation_required: true,
        reconciliation_reason: "nc_refund_failed_on_" + finalStatus, transfer_state: "not_broadcast" },
    }).eq("id", row.id);
    return false;
  }
  await db.from("quidax_transactions").update({
    status: finalStatus, updated_at: new Date().toISOString(),
    quidax_data: { ...(row.quidax_data || {}), nc_refunded: true, transfer_state: "not_broadcast" },
  }).eq("id", row.id);
  return true;
}

async function expireStaleWidgetCashouts(userId: string) {
  const cutoff = new Date(Date.now() - WIDGET_WINDOW_MS).toISOString();
  const { data: stale } = await db.from("quidax_transactions").select("id,reference,quidax_data")
    .eq("user_id", userId).eq("transaction_type", "off_ramp").eq("status", "awaiting_wallet")
    .contains("quidax_data", { provider: WIDGET_PROVIDER }).lt("created_at", cutoff);
  for (const row of stale || []) await releaseUnsentWidgetCashout(row, "expired");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  let action = "";
  let userId = "";
  let localRef = "";
  let reservationRef = "";
  let reserved = false;
  let ledgerCreated = false;
  let transferAttempted = false;
  let refundFailed = false;
  let transferHash = "";
  let widgetVerified = false;

  try {
    const user = await authUser(req);
    userId = user.id;
    const body = await req.json();
    action = String(body?.action || "");

    if (action === "get_pin_status") {
      const { data, error } = await db.from("user_secrets").select("transaction_pin_hash")
        .eq("user_id", user.id).maybeSingle();
      if (error) throw new Error("Unable to check your transaction PIN setup. Please try again.");
      return reply({ has_transaction_pin: Boolean(data?.transaction_pin_hash) });
    }

    if (action === "get_banks") {
      const data = await provider("/custodial/banks?country=NG");
      const banks = normalizeNigerianBanks(data);
      if (!banks.length) throw new Error("Quidax returned no Nigerian banks. Please try again later.");
      return reply({ banks });
    }

    if (action === "get_limits") {
      const limits = await fetchQuidaxSellLimits(base, privateKey);
      const minimumQuote = await fetchQuidaxSellQuote(base, privateKey, limits.min, "celo");
      return reply({ minimum_ngn: Math.max(minNc, minimumQuote.payout),
        minimum_token_amount: limits.min, maximum_token_amount: limits.max,
        interval: limits.interval, network: "celo" });
    }

    if (action === "quote") {
      if (body?.targetNgn !== undefined) {
        const targetNgn = Number(body.targetNgn);
        const result = await quoteQuidaxSellForNgn(base, privateKey, targetNgn, "celo");
        if (result.quote.payout < minNc) throw new Error("This amount is below the NaijaLancers minimum cash-out of NC 3,200.");
        return reply({
          requested_ngn: targetNgn, usdt_amount: result.tokenAmount,
          estimated_ngn: result.quote.payout, fee_ngn: result.quote.fee,
          minimum_ngn: Math.max(minNc, result.minimumNgn),
          minimum_token_amount: result.limits.min, maximum_token_amount: result.limits.max,
          interval: result.limits.interval, network: "celo", quote_is_estimate: true,
          fee_already_included: true,
        });
      }
      const amount = usdt(body?.usdtAmount);
      const q = await quote(amount);
      const limits = await fetchQuidaxSellLimits(base, privateKey);
      const minimumQuote = await fetchQuidaxSellQuote(base, privateKey, limits.min, "celo");
      return reply({ usdt_amount: amount, estimated_ngn: q.payout, fee_ngn: q.fee,
        minimum_token_amount: limits.min, maximum_token_amount: limits.max,
        minimum_ngn: Math.max(minNc, minimumQuote.payout), interval: limits.interval, network: "celo",
        quote_is_estimate: true, fee_already_included: true });
    }

    if (action === "prepare") {
      await assertWithdrawalEligible(db, user.id, user.created_at);
      const p = await profile(user.id);
      const amount = usdt(body?.usdtAmount);
      const bankCode = typeof body?.bankCode === "string" ? body.bankCode.trim() : "";
      const account = typeof body?.accountNumber === "string" ? body.accountNumber.replace(/\s/g, "") : "";
      if (!/^\d{2,8}$/.test(bankCode)) throw new Error("Select a valid Nigerian bank.");
      if (!/^\d{10}$/.test(account)) throw new Error("Enter a valid 10-digit bank account number.");
      if (!user.email) throw new Error("A verified email address is required.");

      const { data: activeRows, error: activeError } = await db.from("quidax_transactions")
        .select("reference,status,quidax_data,created_at")
        .eq("user_id", user.id).eq("transaction_type", "off_ramp")
        .contains("quidax_data", { provider: "quidax_custodial" })
        .in("status", ["preparing", "awaiting_confirmation", "processing", "needs_attention"])
        .order("created_at", { ascending: false }).limit(1);
      if (activeError) throw new Error("Could not check your previous cash-out requests.");
      const active = activeRows?.[0];
      if (active) {
        const preparedAt = Date.parse(active.quidax_data?.prepared_at || active.created_at);
        if (active.status === "awaiting_confirmation" && Number.isFinite(preparedAt) &&
            Date.now() - preparedAt > 15 * 60 * 1000) {
          await db.from("quidax_transactions").update({ status: "expired" })
            .eq("reference", active.reference).eq("status", "awaiting_confirmation");
        } else {
          throw new Error("You already have a Quidax cash-out pending or under review. Please wait for it to finish or contact support.");
        }
      }

      const estimate = await quote(amount);
      const ref = "NLQ_" + user.id.slice(0, 8) + "_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
      localRef = ref;
      const initial = {
        provider: "quidax_custodial", merchant_reference: ref, network: "celo",
        preparation_stage: "created", bank_code: bankCode, bank_account_last4: account.slice(-4),
        payout_source: "naijalancers_master_wallet", created_at: new Date().toISOString(),
      };
      const { error: ins } = await db.from("quidax_transactions").insert({
        user_id: user.id, transaction_type: "off_ramp", reference: ref,
        fiat_amount: estimate.payout, fiat_currency: "NGN", token: "USDT",
        token_amount: Number(amount), status: "preparing", quidax_data: initial,
      });
      if (ins) throw new Error("Could not create the withdrawal record.");

      try {
        const names = p.full_name.trim().split(/\s+/);
        const initiated = await provider("/custodial/off_ramp_transactions/initiate", {
          method: "POST",
          body: JSON.stringify({
            from_currency: "usdt", to_currency: "ngn", from_amount: amount, network: "celo",
            merchant_reference: ref,
            customer: { email: user.email, first_name: names[0], last_name: names.slice(1).join(" ") || names[0] },
          }),
        });
        const t = initiated?.data;
        const payout = Number(t?.to_amount);
        const sentAmount = Number(t?.from_amount);
        if (t?.merchant_reference !== ref || !Number.isFinite(payout) || payout < minNc ||
            !Number.isFinite(sentAmount) || sentAmount <= 0) throw new Error("Quidax returned an invalid cash-out transaction.");
        const qd = {
          ...initial, provider_reference: t.reference ?? null, from_amount: t.from_amount,
          to_amount: t.to_amount, stamp_charge: t.stamp_charge ?? null,
          provider_status: t.status ?? "pending", preparation_stage: "initiated",
        };
        const { error: upd } = await db.from("quidax_transactions").update({
          fiat_amount: payout, token_amount: sentAmount, quidax_data: qd, updated_at: new Date().toISOString(),
        }).eq("reference", ref).eq("user_id", user.id);
        if (upd) throw new Error("Could not save the Quidax transaction reference.");

        const bank = await provider(`/custodial/off_ramp_transactions/${encodeURIComponent(ref)}/bank_account`, {
          method: "POST", body: JSON.stringify({ currency_code: "ngn", bank_code: bankCode, account_number: account }),
        });
        const resolved = validateQuidaxBankAccount(bank, p.full_name);

        const confirmed = await provider(`/custodial/off_ramp_transactions/${encodeURIComponent(ref)}/confirm`, { method: "POST" });
        const address = typeof confirmed?.data?.address === "string" ? confirmed.data.address.trim() : "";
        const network = String(confirmed?.data?.network || "").toLowerCase();
        if (!ethers.isAddress(address) || network !== "celo") throw new Error("Quidax did not return a valid Celo USDT deposit address.");

        const finalData = { ...qd, deposit_address: ethers.getAddress(address),
          preparation_stage: "awaiting_user_confirmation", prepared_at: new Date().toISOString() };
        const { error: save } = await db.from("quidax_transactions").update({
          fiat_amount: payout, token_amount: sentAmount, wallet_address: ethers.getAddress(address),
          status: "awaiting_confirmation", quidax_data: finalData, updated_at: new Date().toISOString(),
        }).eq("reference", ref).eq("user_id", user.id);
        if (save) throw new Error("Could not safely save the Quidax deposit details. Contact support.");
        return reply({ success: true, reference: ref, usdt_amount: sentAmount, payout_ngn: payout,
          network: "celo", bank_account_last4: account.slice(-4), bank_account_name: resolved,
          nc_to_reserve: ngnToNc(payout),
          nc_deducted: false, funds_moved: false, requires_final_confirmation: true });
      } catch (e) {
        const { data: row } = await db.from("quidax_transactions").select("quidax_data").eq("reference", ref).maybeSingle();
        await db.from("quidax_transactions").update({
          // Preparation has not reserved NC or returned a deposit address to the customer.
          // Mark this attempt failed so the customer can correct bank details and retry.
          status: "failed",
          quidax_data: { ...(row?.quidax_data || initial), preparation_stage: "provider_preparation_failed",
            safe_to_retry: true, safe_error: (e instanceof Error ? e.message : "Provider error").slice(0, 240) },
          updated_at: new Date().toISOString(),
        }).eq("reference", ref);
        throw e;
      }
    }

    if (action === "execute") {
      await assertWithdrawalEligible(db, user.id, user.created_at);
      const ref = typeof body?.reference === "string" ? body.reference.trim() : "";
      const pin = typeof body?.transactionPin === "string" ? body.transactionPin : "";
      if (!ref || ref.length > 200) throw new Error("Invalid withdrawal reference.");
      localRef = ref;
      const { data: row, error: rowErr } = await db.from("quidax_transactions")
        .select("id,user_id,reference,transaction_type,status,fiat_amount,token_amount,quidax_data")
        .eq("reference", ref).eq("user_id", user.id).eq("transaction_type", "off_ramp").maybeSingle();
      if (rowErr || !row) throw new Error("Withdrawal request not found.");
      if (row.status === "processing" || row.status === "completed") {
        return reply({
          success: false,
          already_processing: true,
          reconciliation_required: true,
          status: row.status,
          tx_hash: row.quidax_data?.tx_hash ?? null,
        }, 202);
      }
      if (row.status !== "awaiting_confirmation") throw new Error("This withdrawal is not ready for confirmation.");
      const qd = row.quidax_data || {};
      const preparedAt = Date.parse(qd.prepared_at || "");
      if (!Number.isFinite(preparedAt) || Date.now() - preparedAt > 15 * 60 * 1000) {
        await db.from("quidax_transactions").update({ status: "expired" }).eq("id", row.id);
        throw new Error("This Quidax quote expired. Start again to get a fresh quote.");
      }
      const address = String(qd.deposit_address || "");
      const amount = usdt(qd.from_amount);
      const payout = Number(qd.to_amount ?? row.fiat_amount);
      if (qd.merchant_reference !== ref || qd.network !== "celo" ||
          qd.payout_source !== "naijalancers_master_wallet" || !ethers.isAddress(address) ||
          !Number.isFinite(payout) || payout < minNc) throw new Error("Stored Quidax payout details failed verification.");

      const { data: claimed } = await db.from("quidax_transactions").update({
        status: "processing", updated_at: new Date().toISOString(),
        quidax_data: { ...qd, preparation_stage: "execution_claimed" },
      }).eq("id", row.id).eq("status", "awaiting_confirmation").select("id").maybeSingle();
      if (!claimed) throw new Error("This withdrawal is already being processed.");

      try {
        const check = await provider(`/off_ramp_transaction/${encodeURIComponent(ref)}`);
        const t = check?.data;
        const providerAddress = t?.crypto_deposit?.address;
        const providerFromAmount = Number(t?.from_amount);
        const providerNetwork = String(t?.network || t?.crypto_deposit?.network || "celo").toLowerCase();
        if (t?.merchant_reference !== ref || t?.status !== "pending" ||
            (Number.isFinite(providerFromAmount) && Math.abs(providerFromAmount - Number(amount)) > 0.000001) ||
            (providerNetwork && providerNetwork !== "celo") ||
            (typeof providerAddress === "string" && ethers.isAddress(providerAddress) &&
              ethers.getAddress(providerAddress) !== ethers.getAddress(address)) ||
            t?.crypto_deposit?.tx_hash || t?.crypto_deposit?.transaction_hash) {
          throw new Error("Quidax transaction state or deposit address requires manual review. No transfer was sent.");
        }
      } catch (e) {
        await db.from("quidax_transactions").update({ status: "awaiting_confirmation" })
          .eq("id", row.id).eq("status", "processing");
        throw e;
      }

      const nc = ngnToNc(payout);
      reservationRef = "QXNC_" + ref + "_" + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      await reserveWithdrawal(db, user.id, nc, pin, reservationRef);
      reserved = true;

      const metadata = { provider: "quidax", merchant_reference: ref, usdt_amount: amount,
        ngn_payout: payout, nc_reserved: nc, wallet_source: "master_wallet", network: "celo",
        reservation_reference: reservationRef };
      const { data: oldLedger, error: lookupErr } = await db.from("wallet_transactions")
        .select("id,status").eq("user_id", user.id).eq("reference", ref)
        .eq("kind", "quidax_sell_pending").maybeSingle();
      if (lookupErr) throw new Error("Could not verify the withdrawal ledger.");
      if (oldLedger) {
        if (oldLedger.status !== "failed") throw new Error("A ledger entry already exists. Contact support.");
        const { error } = await db.from("wallet_transactions").update({
          amount: -nc, currency: "NC", status: "processing", metadata,
        }).eq("id", oldLedger.id).eq("status", "failed");
        if (error) throw new Error("Could not retry the withdrawal ledger.");
      } else {
        const { error } = await db.from("wallet_transactions").insert({
          user_id: user.id, amount: -nc, currency: "NC", kind: "quidax_sell_pending",
          status: "processing", reference: ref, metadata,
        });
        if (error) throw new Error("Could not create the withdrawal ledger.");
      }
      ledgerCreated = true;

      const wallet = await masterWallet();
      const token = new ethers.Contract(usdtAddress, [
        "function transfer(address,uint256) returns (bool)",
        "function balanceOf(address) view returns (uint256)",
        "function decimals() view returns (uint8)",
      ], wallet);
      const decimals = Number(await token.decimals());
      if (decimals !== 6) throw new Error("Unexpected Celo USDT decimals.");
      const wei = ethers.parseUnits(amount, decimals);
      if (await token.balanceOf(wallet.address) < wei) throw new Error("The NaijaLancers master wallet has insufficient Celo USDT.");
      const gasEstimate = await token.transfer.estimateGas(ethers.getAddress(address), wei);
      const feeData = await wallet.provider!.getFeeData();
      const maxFee = feeData.maxFeePerGas ?? feeData.gasPrice;
      const nativeBalance = await wallet.provider!.getBalance(wallet.address);
      if (!maxFee || nativeBalance < (gasEstimate * maxFee * 120n) / 100n) {
        throw new Error("The master wallet needs more CELO for network fees before this withdrawal can proceed.");
      }

      // Persist the reservation reference and amount before the broadcast attempt.
      // If the RPC times out after accepting the transaction, support can reconcile
      // the exact reservation even when no hash was returned to this function.
      const submittingData = {
        ...qd,
        reservation_reference: reservationRef,
        nc_reserved: nc,
        transfer_state: "submitting",
        transfer_attempted_at: new Date().toISOString(),
        payout_source: "naijalancers_master_wallet",
      };
      const { error: submittingSaveError } = await db.from("quidax_transactions").update({
        quidax_data: submittingData,
        updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      if (submittingSaveError) throw new Error("Could not safely persist the withdrawal reservation before sending.");

      // A broadcast timeout can be ambiguous. Once attempted, never auto-refund.
      transferAttempted = true;
      const tx = await token.transfer(ethers.getAddress(address), wei);
      transferHash = tx.hash;

      const sentData = { ...submittingData,
        tx_hash: transferHash, transfer_state: "broadcast", payout_source: "naijalancers_master_wallet" };
      const { error: hashError } = await db.from("quidax_transactions").update({
        tx_hash: transferHash, quidax_data: sentData, updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      await db.from("wallet_transactions").update({
        metadata: { ...metadata, tx_hash: transferHash, transfer_state: "broadcast" },
      }).eq("user_id", user.id).eq("reference", ref).eq("kind", "quidax_sell_pending");
      if (hashError) return reply({ reconciliation_required: true, tx_hash: transferHash }, 202);

      let receipt: any;
      try { receipt = await tx.wait(); }
      catch { return reply({ reconciliation_required: true, tx_hash: transferHash }, 202); }
      if (!receipt || receipt.status !== 1) {
        await refundWithdrawal(db, reservationRef); reserved = false;
        await db.from("wallet_transactions").update({
          status: "failed", metadata: { ...metadata, tx_hash: transferHash, transfer_state: "reverted", nc_refunded: true },
        }).eq("user_id", user.id).eq("reference", ref).eq("kind", "quidax_sell_pending");
        ledgerCreated = false;
        await db.from("quidax_transactions").update({
          status: "failed", quidax_data: { ...sentData, transfer_state: "reverted", nc_refunded: true },
        }).eq("id", row.id);
        throw new Error("Celo transfer reverted. Your reserved NC has been restored.");
      }

      // Keep NC reserved while Quidax completes the bank payout. The signed
      // Quidax success webhook commits this reservation only after payout success.
      // A provider failure after broadcast must remain held for manual reconciliation.
      const confirmed = { ...sentData, transfer_state: "confirmed", transfer_confirmed: true,
        transfer_confirmed_at: new Date().toISOString() };
      const [txUpdate, ledgerUpdate] = await Promise.all([
        db.from("quidax_transactions").update({ status: "processing", quidax_data: confirmed,
          tx_hash: transferHash, updated_at: new Date().toISOString() })
          .eq("id", row.id).eq("status", "processing"),
        db.from("wallet_transactions").update({ status: "pending",
          metadata: { ...metadata, tx_hash: transferHash, transfer_state: "confirmed", transfer_confirmed: true },
        }).eq("user_id", user.id).eq("reference", ref).eq("kind", "quidax_sell_pending")
          .eq("status", "processing"),
      ]);
      if (txUpdate.error || ledgerUpdate.error) return reply({ reconciliation_required: true, tx_hash: transferHash }, 202);
      return reply({ success: true, tx_hash: transferHash, usdt_sent: amount,
        nc_reserved: nc, payout_ngn: payout,
        message: "Your cash-out transfer is confirmed. Your NC remains reserved until Quidax confirms the bank payout." });
    }

    if (action === "status") {
      const ref = typeof body?.reference === "string" ? body.reference.trim() : "";
      const { data, error } = await db.from("quidax_transactions")
        .select("reference,status,fiat_amount,token_amount,tx_hash,quidax_data,updated_at")
        .eq("reference", ref).eq("user_id", user.id).eq("transaction_type", "off_ramp").maybeSingle();
      if (error || !data) throw new Error("Withdrawal request not found.");
      return reply({ reference: data.reference, status: data.status, payout_ngn: data.fiat_amount,
        usdt_amount: data.token_amount, tx_hash: data.tx_hash,
        transfer_confirmed: data.quidax_data?.transfer_confirmed === true, updated_at: data.updated_at });
    }

    // ---- Quidax Ramp Widget cash-out (master wallet pays the USDT) ---------------------------
    // 1) widget_start: checks, quote and PIN, then reserves the NC. 2) The browser opens the Quidax
    // widget. 3) widget_wallet_details: the widget's address and amount are only a claim; USDT is sent
    // only if Quidax's own server-side record agrees. 4) The signed Quidax webhook commits the NC
    // after the bank payout succeeds.
    if (action === "widget_start") {
      await assertWithdrawalEligible(db, user.id, user.created_at);
      if (!widgetPublicKey || !privateKey) throw new Error("Quidax Ramp is not configured. Contact support.");
      const targetNgn = Number(body?.targetNgn);
      const pin = typeof body?.transactionPin === "string" ? body.transactionPin : "";
      if (!Number.isFinite(targetNgn) || targetNgn <= 0 || targetNgn > 100_000_000) throw new Error("Enter a valid naira amount.");
      if (!/^\d{4}$/.test(pin)) throw new Error("Enter your 4-digit transaction PIN.");

      await expireStaleWidgetCashouts(user.id);
      const { data: activeRows, error: activeError } = await db.from("quidax_transactions").select("reference")
        .eq("user_id", user.id).eq("transaction_type", "off_ramp")
        .contains("quidax_data", { provider: WIDGET_PROVIDER })
        .in("status", ["awaiting_wallet", "verifying", "processing", "needs_attention", "releasing"]).limit(1);
      if (activeError) throw new Error("Could not check your previous cash-out requests.");
      if (activeRows?.length) throw new Error("You already have a cash-out pending or under review. Please wait for it to finish or contact support.");

      const result = await quoteQuidaxSellForNgn(base, privateKey, targetNgn, "celo");
      const payout = result.quote.payout;
      if (payout < minNc) throw new Error("This amount is below the NaijaLancers minimum cash-out of NC 3,200.");
      const amount = usdt(result.tokenAmount);
      const nc = ngnToNc(payout);
      const ref = "NLQM_" + user.id.slice(0, 8) + "_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
      localRef = ref;
      reservationRef = "QXNC_" + ref + "_" + crypto.randomUUID().replace(/-/g, "").slice(0, 8);

      // The PIN and balance are checked here. Any failure after this point refunds the reservation.
      await reserveWithdrawal(db, user.id, nc, pin, reservationRef);
      reserved = true;
      const { error: ins } = await db.from("quidax_transactions").insert({
        user_id: user.id, transaction_type: "off_ramp", reference: ref,
        fiat_amount: payout, fiat_currency: "NGN", token: "USDT", token_amount: Number(amount),
        status: "awaiting_wallet",
        quidax_data: {
          provider: WIDGET_PROVIDER, merchant_reference: ref, network: "celo",
          payout_source: "naijalancers_master_wallet", from_amount: amount, to_amount: payout,
          reservation_reference: reservationRef, nc_reserved: nc, created_at: new Date().toISOString(),
        },
      });
      if (ins) throw new Error("Could not create the withdrawal record.");
      reserved = false; // the reservation is now tracked by the stored row
      return reply({ success: true, reference: ref, public_key: widgetPublicKey, usdt_amount: amount,
        payout_ngn: payout, nc_reserved: nc, network: "celo", expires_in_seconds: WIDGET_WINDOW_MS / 1000,
        nc_deducted: false, funds_moved: false });
    }

    if (action === "widget_cancel") {
      const ref = typeof body?.reference === "string" ? body.reference.trim() : "";
      const { data: row } = await db.from("quidax_transactions").select("id,status,quidax_data")
        .eq("reference", ref).eq("user_id", user.id).eq("transaction_type", "off_ramp").maybeSingle();
      if (!row || row.quidax_data?.provider !== WIDGET_PROVIDER) throw new Error("Withdrawal request not found.");
      const released = row.status === "awaiting_wallet" ? await releaseUnsentWidgetCashout(row, "cancelled") : false;
      return reply({ cancelled: released, status: released ? "cancelled" : row.status });
    }

    if (action === "widget_wallet_details") {
      await assertWithdrawalEligible(db, user.id, user.created_at);
      const ref = typeof body?.reference === "string" ? body.reference.trim() : "";
      if (!ref || ref.length > 200) throw new Error("Invalid withdrawal reference.");
      const { data: row, error: rowErr } = await db.from("quidax_transactions")
        .select("id,user_id,reference,status,fiat_amount,token_amount,created_at,quidax_data")
        .eq("reference", ref).eq("user_id", user.id).eq("transaction_type", "off_ramp").maybeSingle();
      if (rowErr || !row || row.quidax_data?.provider !== WIDGET_PROVIDER) throw new Error("Withdrawal request not found.");
      if (row.status === "processing" || row.status === "completed" || row.status === "verifying") {
        return reply({ success: false, already_processing: true, reconciliation_required: true,
          status: row.status, tx_hash: row.quidax_data?.tx_hash ?? null }, 202);
      }
      if (row.status !== "awaiting_wallet") throw new Error("This cash-out is not waiting for wallet details.");
      if (Date.now() - Date.parse(row.created_at) > WIDGET_WINDOW_MS) {
        await releaseUnsentWidgetCashout(row, "expired");
        throw new Error("This cash-out expired and your NC was restored. Start again.");
      }

      // One caller only: later or duplicate callbacks fall through to "already processing".
      const { data: claimedRow } = await db.from("quidax_transactions")
        .update({ status: "verifying", updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("status", "awaiting_wallet").select("id").maybeSingle();
      if (!claimedRow) return reply({ success: false, already_processing: true, reconciliation_required: true, status: "verifying" }, 202);
      localRef = ref;

      const qd = row.quidax_data || {};
      const amount = usdt(qd.from_amount);
      const payout = Number(qd.to_amount ?? row.fiat_amount);
      reservationRef = String(qd.reservation_reference || "");
      if (qd.merchant_reference !== ref || qd.network !== "celo" || qd.payout_source !== "naijalancers_master_wallet" ||
          !reservationRef.startsWith("QXNC_") || !Number.isFinite(payout) || payout < minNc) {
        throw new Error("Stored cash-out details failed verification.");
      }
      const claim = { walletAddress: body?.walletAddress, amount: body?.amount, network: body?.network };

      const hold = async (reason: string, detail: Record<string, unknown> = {}) => {
        await db.from("quidax_transactions").update({
          status: "needs_attention", updated_at: new Date().toISOString(),
          quidax_data: { ...qd, claimed_address: String(claim.walletAddress ?? "").slice(0, 80),
            claimed_amount: String(claim.amount ?? "").slice(0, 30), claimed_network: String(claim.network ?? "").slice(0, 20),
            reconciliation_required: true, reconciliation_reason: reason, ...detail, transfer_state: "not_broadcast" },
        }).eq("id", row.id).eq("status", "verifying");
        console.error("[QUIDAX WIDGET] Held for review:", reason, ref);
        return reply({ error: "Your cash-out is on hold for a security check. Your NC is safe. Contact support if it is not resolved soon.",
          reconciliation_required: true, status: "needs_attention" }, 202);
      };

      // Ask Quidax server-side. The record can take a moment to appear, so retry briefly.
      let providerRecord: any = null;
      let lookupFailure: unknown = null;
      for (let attempt = 0; attempt < 3 && !providerRecord; attempt++) {
        try {
          providerRecord = (await provider(`/off_ramp_transaction/${encodeURIComponent(ref)}`))?.data ?? null;
        } catch (e) {
          lookupFailure = e;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 2000));
        }
      }
      if (!providerRecord) {
        // Nothing was sent. Reopen the request so the browser can retry the same details.
        await db.from("quidax_transactions").update({ status: "awaiting_wallet", updated_at: new Date().toISOString() })
          .eq("id", row.id).eq("status", "verifying");
        console.error("[QUIDAX WIDGET] Provider lookup failed:", lookupFailure instanceof Error ? lookupFailure.message : "unknown");
        return reply({ error: "Quidax has not confirmed this cash-out yet. Please try again in a moment.", retryable: true }, 503);
      }

      let masterAddress = "";
      try { masterAddress = (await masterWallet()).address; } catch { /* checked again before sending */ }
      const verdict = verifyWidgetClaim({ reference: ref, usdtAmount: amount, network: "celo" }, claim, providerRecord,
        [masterAddress, usdtAddress].filter(Boolean));
      if (!verdict.ok) return await hold(verdict.reason, verdict.detail || {});
      const address = ethers.getAddress(verdict.address);
      widgetVerified = true;
      reserved = true; // nothing has been sent yet, so a pre-broadcast failure below restores the NC

      const nc = Number(qd.nc_reserved ?? ngnToNc(payout));
      await db.from("quidax_transactions").update({
        status: "processing", wallet_address: address, updated_at: new Date().toISOString(),
        quidax_data: { ...qd, deposit_address: address, address_verified_by: "quidax_server_record",
          verified_at: new Date().toISOString() },
      }).eq("id", row.id).eq("status", "verifying");

      const metadata = { provider: "quidax", merchant_reference: ref, usdt_amount: amount,
        ngn_payout: payout, nc_reserved: nc, wallet_source: "master_wallet", network: "celo",
        reservation_reference: reservationRef };
      const { error: ledgerError } = await db.from("wallet_transactions").insert({
        user_id: user.id, amount: -nc, currency: "NC", kind: "quidax_sell_pending",
        status: "processing", reference: ref, metadata,
      });
      if (ledgerError) throw new Error("Could not create the withdrawal ledger.");
      ledgerCreated = true;

      const wallet = await masterWallet();
      const token = new ethers.Contract(usdtAddress, [
        "function transfer(address,uint256) returns (bool)",
        "function balanceOf(address) view returns (uint256)",
        "function decimals() view returns (uint8)",
      ], wallet);
      if (Number(await token.decimals()) !== 6) throw new Error("Unexpected Celo USDT decimals.");
      const wei = ethers.parseUnits(amount, 6);
      if (await token.balanceOf(wallet.address) < wei) throw new Error("The NaijaLancers master wallet has insufficient Celo USDT.");
      const gasEstimate = await token.transfer.estimateGas(address, wei);
      const feeData = await wallet.provider!.getFeeData();
      const maxFee = feeData.maxFeePerGas ?? feeData.gasPrice;
      const nativeBalance = await wallet.provider!.getBalance(wallet.address);
      if (!maxFee || nativeBalance < (gasEstimate * maxFee * 120n) / 100n) {
        throw new Error("The master wallet needs more CELO for network fees before this withdrawal can proceed.");
      }

      const submittingData = { ...qd, deposit_address: address, address_verified_by: "quidax_server_record",
        reservation_reference: reservationRef, nc_reserved: nc, transfer_state: "submitting",
        transfer_attempted_at: new Date().toISOString(), payout_source: "naijalancers_master_wallet" };
      const { error: submittingError } = await db.from("quidax_transactions")
        .update({ quidax_data: submittingData, updated_at: new Date().toISOString() }).eq("id", row.id);
      if (submittingError) throw new Error("Could not safely persist the withdrawal reservation before sending.");

      // After this point a failure is ambiguous. Never auto-refund; the NC stays reserved.
      transferAttempted = true;
      const tx = await token.transfer(address, wei);
      transferHash = tx.hash;
      const sentData = { ...submittingData, tx_hash: transferHash, transfer_state: "broadcast" };
      const { error: hashError } = await db.from("quidax_transactions")
        .update({ tx_hash: transferHash, quidax_data: sentData, updated_at: new Date().toISOString() }).eq("id", row.id);
      await db.from("wallet_transactions").update({ metadata: { ...metadata, tx_hash: transferHash, transfer_state: "broadcast" } })
        .eq("user_id", user.id).eq("reference", ref).eq("kind", "quidax_sell_pending");
      if (hashError) return reply({ reconciliation_required: true, tx_hash: transferHash }, 202);

      let receipt: any;
      try { receipt = await tx.wait(); } catch { return reply({ reconciliation_required: true, tx_hash: transferHash }, 202); }
      if (!receipt || receipt.status !== 1) {
        await refundWithdrawal(db, reservationRef); reserved = false;
        await db.from("wallet_transactions").update({ status: "failed",
          metadata: { ...metadata, tx_hash: transferHash, transfer_state: "reverted", nc_refunded: true } })
          .eq("user_id", user.id).eq("reference", ref).eq("kind", "quidax_sell_pending");
        ledgerCreated = false;
        await db.from("quidax_transactions").update({ status: "failed",
          quidax_data: { ...sentData, transfer_state: "reverted", nc_refunded: true } }).eq("id", row.id);
        throw new Error("Celo transfer reverted. Your reserved NC has been restored.");
      }

      // Keep the NC reserved until the signed Quidax webhook confirms the bank payout.
      const confirmed = { ...sentData, transfer_state: "confirmed", transfer_confirmed: true,
        transfer_confirmed_at: new Date().toISOString() };
      const [txUpdate, ledgerUpdate] = await Promise.all([
        db.from("quidax_transactions").update({ status: "processing", quidax_data: confirmed,
          tx_hash: transferHash, updated_at: new Date().toISOString() }).eq("id", row.id).eq("status", "processing"),
        db.from("wallet_transactions").update({ status: "pending",
          metadata: { ...metadata, tx_hash: transferHash, transfer_state: "confirmed", transfer_confirmed: true } })
          .eq("user_id", user.id).eq("reference", ref).eq("kind", "quidax_sell_pending").eq("status", "processing"),
      ]);
      if (txUpdate.error || ledgerUpdate.error) return reply({ reconciliation_required: true, tx_hash: transferHash }, 202);
      reserved = false;
      return reply({ success: true, tx_hash: transferHash, usdt_sent: amount, nc_reserved: nc, payout_ngn: payout,
        message: "Your USDT was sent to Quidax. Your NC stays reserved until Quidax confirms the bank payout." });
    }

    throw new Error("Unknown Quidax sell action.");
  } catch (e) {
    const message = e instanceof Error ? e.message : "Quidax withdrawal failed.";
    console.error("[QUIDAX SELL]", message);
    if (transferAttempted && !transferHash) {
      console.error("[QUIDAX SELL] Transfer submission outcome is ambiguous; NC reservation retained.");
      return reply({ error: "Transfer submission needs reconciliation. Your NC is held safely.", reconciliation_required: true }, 202);
    }
    if (reserved && !transferHash && reservationRef) {
      try {
        await refund(reservationRef);
        reserved = false;
      } catch {
        // A failed refund must never make this withdrawal retryable.
        refundFailed = true;
      }
    }
    if (ledgerCreated && !transferHash && userId && localRef) {
      await db.from("wallet_transactions").update({
        status: refundFailed ? "needs_attention" : "failed",
        metadata: {
          provider: "quidax",
          stage: "pre_broadcast_failure",
          nc_refunded: !reserved,
          reconciliation_required: refundFailed,
          ...(refundFailed ? { reservation_reference: reservationRef } : {}),
        },
      }).eq("user_id", userId).eq("reference", localRef).eq("kind", "quidax_sell_pending");
    }
    if (action === "widget_wallet_details" && localRef && !transferHash && !transferAttempted) {
      // Before verification passed nothing is refunded automatically: the request is held for review.
      // After verification, a pre-broadcast failure restored the NC above and the request is failed.
      const { data: current } = await db.from("quidax_transactions").select("quidax_data")
        .eq("reference", localRef).eq("user_id", userId).maybeSingle();
      const hold = refundFailed || !widgetVerified;
      await db.from("quidax_transactions").update({
        status: hold ? "needs_attention" : "failed",
        quidax_data: { ...(current?.quidax_data || {}),
          reconciliation_required: hold,
          ...(hold ? { reconciliation_reason: refundFailed ? "nc_refund_failed_before_transfer" : "unexpected_error_before_transfer" } : {}),
          transfer_state: "not_broadcast" },
        updated_at: new Date().toISOString(),
      }).eq("reference", localRef).eq("user_id", userId).in("status", ["verifying", "processing"]);
    }
    if (action === "execute" && localRef && !transferHash && !transferAttempted) {
      const { data: current } = await db.from("quidax_transactions").select("quidax_data")
        .eq("reference", localRef).eq("user_id", userId).maybeSingle();
      const currentData = current?.quidax_data || {};
      await db.from("quidax_transactions").update({
        status: refundFailed ? "needs_attention" : "awaiting_confirmation",
        quidax_data: refundFailed ? {
          ...currentData,
          reservation_reference: reservationRef,
          nc_reserved: currentData.nc_reserved ?? null,
          reconciliation_required: true,
          reconciliation_reason: "nc_refund_failed_before_transfer",
          transfer_state: "not_broadcast",
        } : currentData,
        updated_at: new Date().toISOString(),
      }).eq("reference", localRef).eq("user_id", userId).eq("status", "processing");
    }
    if (refundFailed) {
      return reply({
        error: "Your withdrawal needs balance reconciliation. Do not retry it; contact support.",
        reconciliation_required: true,
        status: "needs_attention",
      }, 202);
    }
    const fallbackStatus = action === "get_banks" || action === "get_limits" ? 502
      : action === "get_pin_status" ? 500 : 400;
    const status = Number((e as any)?.providerStatus) || fallbackStatus;
    return reply({ error: message, code: "QUIDAX_SELL_ERROR" }, status >= 400 && status < 600 ? status : 400);
  }
});
