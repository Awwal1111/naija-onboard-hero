# Wallet hardening rollout plan

Status: inventory only; no additional wallet permissions are revoked by this document.

## Why the remaining lockdown is staged

The donation flow has been moved to the atomic `donate_to_platform` RPC in this branch. The remaining wallet writers are not yet migrated. Applying the staged profile guard or revoking authenticated execution of `increment_wallet_balance` now would break existing features and may strand legitimate payouts.

## Confirmed browser callers of increment_wallet_balance

- `src/pages/GuessNumberGame.tsx` — charges 10 NC and awards 50 NC using separate client calls; the client currently chooses the game outcome.
- `src/components/NigerianTrivia.tsx` — charges entry and awards winnings from the browser.
- `src/components/NaijaPredictor.tsx` — debits a stake separately from inserting the prediction bet; failure between the calls can leave inconsistent state.
- `src/pages/ProductDetail.tsx` — listed in the existing pending migration notes; re-check current branch before removing from the inventory.
- `supabase/functions/validate-referral/index.ts` — server-side service-role caller; this is not a browser caller and should be migrated to a dedicated referral reward RPC before the legacy function is disabled.

Do not solve this by merely checking `auth.uid() = target_user_id`: that would still let a user credit their own balance with arbitrary positive amounts.

## Additional browser-side balance / ledger writers found

These require dedicated trusted RPCs or Edge Function actions, with authorization and idempotency appropriate to each workflow:

- `src/pages/ExpertVerification.tsx` and `src/components/experts/ExpertVerificationHub.tsx` — verification fee debit and payment/status updates.
- `src/components/AdminWalletManagement.tsx` — admin wallet adjustment; must verify admin role on the server and record the reason atomically.
- `src/components/AdminManualDepositsSection.tsx` — manual deposit credit; must verify admin role and approved deposit state server-side.
- `src/components/ActionableAdminAI.tsx` and `src/components/admin/AdminAIDrawer.tsx` — automated social-task rewards currently update profiles and insert ledger rows from the browser.
- `src/components/AdminReferralTasksSection.tsx` and `src/hooks/useReferralTasks.tsx` — referral-task approval/reward paths.
- `src/hooks/useTasks.tsx`, `src/hooks/useDailySignin.tsx`, and `src/hooks/useWorkDiary.tsx` — listed in the existing staged profile-guard notes; inspect all balance and ledger writes before tightening profile permissions.
- `src/hooks/useWallet.tsx` — contains a browser wallet adjustment path and must be inspected in context before any profile guard is enabled.

The initial code search also surfaced direct balance changes in server-side Edge Functions (including payment, payout, VTU, Quidax, staking and Telegram flows). These are not equivalent to browser writes: review each function's authentication, service-role use, idempotency and atomicity separately. Do not blanket-revoke service-role writes.

## Ledger INSERT lockdown

Browser INSERT into `wallet_transactions` can forge transaction history even where it cannot change a balance. Remaining client writers include game flows, task/referral rewards, admin adjustment flows and verification payment. Migrate each to a trusted transaction boundary first. Server-side payment webhooks and service-role functions must remain able to record verified transactions.

## Safe rollout order

1. Implement and test dedicated server-side operations for each legitimate browser workflow. Each operation must validate caller/role, amount, target, workflow state and idempotency, and write balance plus ledger in one database transaction.
2. Move all browser callers to those operations; remove client-computed balance writes and client-selected reward amounts/outcomes.
3. Verify no browser references remain to `increment_wallet_balance`, direct sensitive profile updates, or direct wallet ledger INSERT.
4. Reconcile existing records and test deposits, withdrawals, refunds, admin credits, verification fees, referral rewards, games, tasks, purchases and escrow in staging.
5. Only then enable the profile sensitive-field guard and revoke authenticated/anon execution of the legacy wallet RPC and direct client ledger INSERT.
6. Run CI and staging verification before production rollout. Do not apply pending SQL to production as part of this inventory-only change.

## Current safety status

- The donation flow is migrated to an atomic RPC in this branch.
- This plan does not change production data, apply SQL, change RLS/grants, or disable any wallet feature.
- The remaining issues are still open until their callers are migrated and tested.
