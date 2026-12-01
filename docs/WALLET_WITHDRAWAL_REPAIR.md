# Wallet withdrawal repair

This change is intentionally separate from PR #101. It does not alter existing wallet balances, historical transaction rows, or provider settlement records.

## What changed

- Celo withdrawals debit the NaijaLancers internal wallet and now pay from the configured platform master treasury only. They no longer fall back to a user's personal Celo wallet, which could otherwise send user-owned crypto while also debiting the platform's internal NC balance.
- Celo withdrawal ledger rows use the generated withdrawal reference as their stable key. Completion updates target that exact reference instead of the latest processing withdrawal for the user.
- Celo transaction hashes are persisted immediately after broadcast, before waiting for chain confirmation. A timeout after broadcast therefore leaves a traceable transaction rather than losing the hash.
- Pretium off-ramp records are inserted before the provider payout request, preventing a fast callback from arriving before its transaction row exists.
- Pretium settlement and payout failures after an on-chain transfer are marked for reconciliation. The internal debit is not automatically refunded after USDT has already left the treasury.
- Pretium webhook authentication now fails closed. A missing or weak `PRETIUM_WEBHOOK_SECRET` returns HTTP 503; invalid callback credentials return HTTP 401. Both on-ramp and off-ramp callback URLs include the configured secret.
- Callback logs no longer print the full provider payload, which can contain personal bank information.

## Required configuration

Before deploying the Pretium changes, configure `PRETIUM_WEBHOOK_SECRET` in the active Supabase project's Edge Function secrets. Use a randomly generated secret of at least 32 characters. Never put it in frontend environment variables or source control.

Because this credential is placed in Pretium's callback URL as a query parameter, treat callback URLs as secrets and do not copy them into tickets, chat, or logs. Confirm with Pretium that callback URLs preserve query parameters. If Pretium supports signed callback headers, prefer provider HMAC verification in a future integration.

Both Celo and Pretium withdrawals require `WALLET_ENCRYPTION_SECRET` to be configured and to match the secret used to encrypt `system_settings.master_wallet_encrypted`. Both functions now fail closed rather than using the insecure hard-coded fallback. Pretium may use the separately configured `CELO_MASTER_WALLET_PRIVATE_KEY` environment secret if the encrypted setting is unavailable.

## Database prerequisite — do not skip

The repository already contains:

`supabase/migrations/20261119020900_secure_withdrawal_authorization_and_balances.sql`

The connected production project's migration history did not include version `20261119020900`, and a read-only schema check found that `public.withdrawal_balance_reservations` and the three reservation RPCs were absent. The Celo and Pretium withdrawal functions call those RPCs.

Review and apply that existing migration to the correct active Supabase project before deploying these functions. It includes transaction-PIN hash setup and the reservation/refund/commit RPCs. Do not manually edit balances to work around the missing objects. Confirm the migration's objects exist after applying it.

## Safe deployment order

1. Confirm the active Supabase project reference in the dashboard.
2. Back up the database and review the existing migration above.
3. Configure `WALLET_ENCRYPTION_SECRET` and `PRETIUM_WEBHOOK_SECRET` in Edge Function secrets.
4. Apply the existing withdrawal migration and verify the table and RPCs.
5. Deploy `celo-withdrawal`, `pretium-ramp`, and `pretium-webhook`.
6. Test using a controlled test account and small amounts. Confirm the provider payout and chain transaction before marking any historical item complete.
7. Reconcile outstanding records (including the previously observed ₦4,000 Pretium entry) against Pretium's transaction dashboard and Celo explorer. Do not automatically refund a transaction if settlement USDT has already been sent.

## Not included

- No production migration or Edge Function deployment.
- No automatic refund or balance edits for historical transactions.
- No deletion of IvoryPay code or records.
- No claim that the historical ₦4,000 payout reached the beneficiary; provider-side confirmation is still required.
- No change to Quidax, escrow, or staking logic in PR #101.

## Validation still required

Run Deno checks and the repository CI on the PR branch, then exercise the failure cases in a non-production environment: missing secrets, invalid callback credential, duplicate callback, provider payout timeout, RPC failure, and Celo broadcast followed by a confirmation timeout.
