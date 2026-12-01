# NaijaLancers master-wallet security hardening

## Scope of this pull request

This change set is intentionally not deployed. It adds server-side verification to the Celo deposit webhook and removes unsafe encryption-key fallback behavior from master-wallet initialization and the deposit sweep path.

## Required Supabase function secrets before deployment

Configure these in Supabase Edge Function secrets:

- `WALLET_ENCRYPTION_SECRET`: a high-entropy secret of at least 32 characters. Keep the existing value if it is the key that encrypted current wallet records. Do not rotate it until all existing encrypted user and master-wallet keys have been safely re-encrypted and verified.
- `ALCHEMY_WEBHOOK_SIGNING_KEY`: the per-webhook signing key shown in the Alchemy Dashboard for the exact Celo webhook configured to call this endpoint. This is not the Alchemy API key or Notify auth token.

The webhook now fails closed with HTTP 503 when its signing key is absent and HTTP 401 when the HMAC signature is invalid. Configure the secret before deploying this function, or Alchemy webhook deliveries will be rejected.

## Changes

- Master-wallet initialization refuses to create a wallet when the encryption secret is missing or shorter than 32 characters.
- Master-wallet initialization accepts both `admin` and `super_admin` roles.
- Deposit sweeping no longer uses a predictable fallback encryption key. If the secret is unavailable, sweeping is skipped and logged; the deposit credit flow is not silently switched to a guessed key.
- Alchemy webhook requests are verified using HMAC-SHA256 over the exact raw request body and the `X-Alchemy-Signature` header.
- Webhook transaction data is checked against Celo mainnet (chain ID 42220). Token recipient and amount are derived from the on-chain ERC-20 Transfer log for the supported cUSD and USDT contracts; native CELO recipient and amount are derived from the transaction itself.

## Important items still requiring separate review

This PR is not a complete financial-system audit and must not be treated as approval to deploy without review.

1. The withdrawal Edge Function still contains a hardcoded encryption-secret fallback. It must be changed to fail closed before the next production deployment. Do not rotate the current encryption secret until legacy encrypted keys have been tested.
2. The deposit polling function credits from wallet balance deltas rather than individually verified transaction hashes. Its credit + transaction-ledger writes should be moved into one idempotent database transaction/RPC with a unique on-chain transaction reference.
3. The deposit polling lock currently uses a read-then-upsert pattern. Replace it with an atomic lock/claim operation before relying on it for concurrency protection.
4. Audit every `SECURITY DEFINER` function and revoke default `PUBLIC`/anonymous execution unless explicitly required. Review caller identity, fixed `search_path`, and role checks individually; do not mass-revoke without checking callers.
5. Review whether admins need plaintext access to encrypted `user_secrets`, and consider moving master-wallet signing to a dedicated signer/KMS or isolated signing service. Keep private keys out of frontend code and logs.
6. Review the ability for users to insert their own `wallet_transactions` and `crypto_transactions` rows. These rows must never be treated as authoritative ledger entries for balances or withdrawals.

## Verification checklist

- [ ] Confirm the configured `WALLET_ENCRYPTION_SECRET` is the existing production encryption key and is at least 32 characters.
- [ ] Add the exact Alchemy per-webhook signing key as `ALCHEMY_WEBHOOK_SIGNING_KEY`.
- [ ] Run webhook tests for valid signature, invalid signature, missing signature, unsupported token, wrong chain, failed receipt, wrong recipient, and duplicate transaction.
- [ ] Test a cUSD, USDT, and native CELO transfer on Celo testnet or a controlled staging wallet.
- [ ] Test master-wallet initialization with admin, super_admin, ordinary user, missing secret, and existing wallet.
- [ ] Test withdrawal failure/refund paths and verify no funds are debited twice.
- [ ] Review the PR diff and CI results before merging.
- [ ] Deploy Edge Functions only after the required secrets and staging checks are complete.

## Operational safety

No production database rows, balances, private keys, wallet funds, Edge Function deployments, or Supabase secrets are changed by this branch.
