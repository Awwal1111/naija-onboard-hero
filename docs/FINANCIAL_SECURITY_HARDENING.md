# Financial Security Hardening

## Required Quidax configuration before deploying

1. In the Quidax merchant dashboard, open API Management → Webhook Configuration.
2. Select **HMAC Signed** and configure a strong signing secret.
3. Add that exact secret to the active Supabase project as the Edge Function secret:
   `QUIDAX_WEBHOOK_SECRET`.
4. Do not put the secret in frontend environment variables, source code, or GitHub.
5. Send a signed test webhook from Quidax and confirm the Edge Function accepts it. Unsigned, invalid, stale, or unconfigured requests are rejected.

The handler verifies the `quidax-signature` header against the exact raw request body using HMAC-SHA256 over `timestamp.rawBody`. It rejects timestamps outside the allowed freshness window and claims a transaction with a conditional status update before processing terminal events.

## Database migration

Apply `supabase/migrations/20261202090000_atomic_financial_security_fixes.sql` to the **active** Supabase project before deploying the updated Edge Functions. The migration:

- Adds service-role-only atomic RPCs for escrow settlement and NC savings.
- Rejects escrow self-dealing and enforces client-only release authorization.
- Locks escrow and savings rows while applying balance, position, and ledger changes.
- Adds a unique escrow commission record per escrow.
- Adds a unique Quidax refund claim per off-ramp reference to prevent duplicate credits.

The migration is intentionally not applied automatically by this pull request.

## Deployment order

1. Configure `QUIDAX_WEBHOOK_SECRET` in Supabase Edge Function secrets.
2. Review and apply the migration to the correct project.
3. Deploy `quidax-webhook`, `refund-escrow`, `release-escrow`, and `moola-staking`.
4. Test a valid and invalid Quidax signature, duplicate failed off-ramp event, escrow refund/release, self-escrow rejection, and concurrent staking withdrawals.
5. Reconcile affected historical transactions separately. This change does not alter or delete historical wallet, escrow, or transaction records.

## Operational notes

- Quidax webhook signature verification is fail-closed. If the secret is missing, webhook delivery receives HTTP 503; configure the secret before deploying.
- Existing on-ramp crediting remains handled by the Celo deposit flow, not by this webhook.
- The migration uses the existing `credit_user_balances(uuid,numeric,numeric)` database function.
- Financial history must be reconciled against provider records; do not infer external loss from internal ledger rows alone.
