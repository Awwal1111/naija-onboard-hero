# NaijaLancers Security Upgrade Plan

**Status:** Planning baseline only. No security feature is enabled by this document.

## Approved policy

- Every user must enroll in authenticator-based TOTP MFA before withdrawing funds once the gradual rollout grace period ends.
- Rollout is gradual. Proposed initial grace period: 30 days from a separately approved public announcement. The deadline must be configurable and must not be activated by merging this plan.
- New-device login alerts use email and Telegram. Telegram is sent only when the user has linked Telegram and enabled Telegram notifications.
- Existing transaction PIN protection remains separate from TOTP MFA.
- No production deployment, production migration, production data change, balance mutation or payout action is authorized.

## Repository findings (read-only inspection)

- `supabase/functions/log-login/index.ts` authenticates the caller with `auth.getUser()`, then records login history using the service role.
- `src/hooks/useLoginLogger.tsx` currently obtains an IP address from a third-party browser-side IP endpoint and submits it to `log-login`. This value must not be treated as trusted evidence.
- `public.login_history` already has device type, browser, OS, user-agent, IP, login method and timestamp fields.
- `src/components/LoginHistoryCard.tsx` already displays recent login history.
- `send-notification` supports authenticated/service-role/internal requests and can send email through the existing Resend integration.
- `send-telegram-notification` requires service-role authorization and checks both Telegram linkage and `notification_preferences.telegram_enabled`.
- Celo, Quidax and Pretium withdrawal implementations call the shared `reserveWithdrawal` helper in `supabase/functions/_shared/withdrawal-security.ts`. Each entry point still needs explicit defense-in-depth checks before any reservation or external payout.
- `supabase/config.toml` currently enables JWT verification for `log-login` and the Telegram notification function.
- Repository search did not establish an existing application TOTP enrollment/recovery implementation. Implement against the installed Supabase Auth JS API and verify the exact SDK behavior with tests before relying on it.

These are source-code observations, not proof that production configuration or every live schema detail is identical. Recheck migrations and schema in an isolated test environment before implementation.

## PR sequence

1. **PR 1 — New-device detection and alerts** (issue #186)
   - Establish a privacy-conscious device recognition signal; treat it only as a risk signal, never as an authentication factor.
   - Derive IP only from trusted server/edge metadata after verifying Supabase Edge Function header semantics. Never trust the browser-supplied IP.
   - Avoid alert spam; persist/deduplicate event state safely.
   - Create an in-app security notification and send email via existing Resend-backed notification path.
   - Send Telegram through the existing service-role-only function; respect linkage and user preferences.
   - Notification delivery failures must not block login.

2. **PR 2 — Active sessions** (issue #187)
   - Use supported Supabase Auth APIs; do not expose `auth.sessions` directly to the client.
   - Verify session listing and revocation semantics for the installed SDK.
   - Enforce user ownership and test actual token invalidation.

3. **PR 3 — TOTP and recovery** (issue #188)
   - Use native Supabase Auth TOTP enrollment, QR display, verification and challenge.
   - Generate cryptographically random recovery codes; store only strong hashes; single-use, rate-limited and never logged.
   - Require recent authentication to remove or replace factors.
   - Do not mark enrollment complete until the factor is verified.

4. **PR 4 — Withdrawal enforcement** (issue #189)
   - Protect all withdrawal paths, including Celo, Quidax and Pretium, with server-side identity and AAL2 checks.
   - Add a configurable grace-period deadline; merging code must not activate enforcement.
   - Before deadline, prompt enrollment but do not unexpectedly block withdrawals.
   - After deadline, block withdrawal initiation without verified TOTP/AAL2.
   - Preserve transaction PIN as an independent control.
   - Review dry-run, retry, fallback, admin and alternate paths to ensure no payout bypass.

5. **PR 5 — Admin Security Centre** (issue #190)
   - Server-side admin authorization, least-privilege data, recovery review, session revocation where supported and append-only audit events.

6. **PR 6 — Audit and rollout readiness** (issue #191)
   - Review SECURITY DEFINER functions and grants individually; no blanket permission changes.
   - Run end-to-end, abuse, replay, rate-limit, failure-mode and rollback tests.
   - Publish a rollout runbook and unresolved-risk list. No enforcement activation.

## Required engineering rules

- Dedicated feature branches; no direct commits to the production branch.
- No Supabase/Vercel production deploys, production migrations, secrets edits or production data writes.
- Use isolated local/test Supabase project and synthetic users/wallets.
- Never alter real wallet balances, transactions, payout records or user accounts during development.
- Never expose service-role credentials, TOTP secrets, recovery codes/hashes or private session tokens.
- Do not add paid providers without separate approval.
- Do not weaken existing PIN, verification, authorization or withdrawal protections.
- Each PR must include files changed, migrations, tests and results, risks, rollback instructions and confirmation that production was untouched.
- Stop and report uncertainty about live schema or SDK behavior rather than guessing.

## Definition of done

- New-device alerts work without blocking login.
- Users can safely inspect/revoke supported sessions.
- TOTP enrollment and recovery are secure and tested.
- Every withdrawal path requires AAL2 after the configured deadline.
- Transaction PIN remains required.
- Admin access is server-authorized and audited.
- Relevant database grants are reviewed individually.
- Tests and rollback documentation pass review.
- No production deployment or production data modification has occurred.

## Issue tracking

- #186 New-device alerts
- #187 Active sessions
- #188 TOTP and recovery
- #189 Withdrawal MFA and gradual rollout
- #190 Admin Security Centre
- #191 Security audit and rollout readiness
