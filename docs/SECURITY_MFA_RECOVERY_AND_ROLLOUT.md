# NaijaLancers MFA Recovery and Withdrawal Rollout Design

Status: design proposal for review. This document does not activate MFA enforcement or change production.

## Security objective

Users must be able to recover from a lost authenticator without creating an easy account-takeover path or permanently locking themselves out of their wallet. Recovery must not silently bypass Supabase Auth's MFA assurance level.

## Critical distinction: recovery codes are not TOTP factors

A custom NaijaLancers recovery code is not a Supabase Auth TOTP factor and must never be presented to Supabase as a TOTP code or treated as proof that the current Auth session is AAL2. A recovery code may authenticate a recovery request only. The user must complete the separately approved recovery process before an authenticator factor is removed or replaced.

## Proposed recovery lifecycle

1. **Issue:** After a user has successfully enrolled and verified TOTP, require a fresh AAL2 session before issuing recovery codes. Generate a small set of high-entropy, one-time codes on the server using a cryptographically secure random generator.
2. **Display once:** Return plaintext codes only in the issuance response. Show them once with a clear save/print warning. Never log them, email them, send them to Telegram, place them in analytics, or store plaintext in the database.
3. **Store safely:** Persist only a keyed HMAC/hash of each code using a server-held secret, with user ID, creation time, used time, and a recovery-set version. Enforce uniqueness and atomic single-use consumption. Do not allow clients to insert, read, update, or delete recovery-code rows directly.
4. **Request recovery:** A lost-authenticator user submits one code through an authenticated, rate-limited Edge Function. The function validates the code in constant time and atomically marks it consumed. It creates a pending recovery request; it does not remove or replace MFA factors.
5. **Independent review:** Require independent verification using the account's established email plus an approved identity/account-ownership review. Do not rely only on a logged-in session, profile name, IP address, device fingerprint, or Telegram account. Admin actions require an authorized admin role and an audit record.
6. **Cooling-off:** After approval, notify the account through existing verified email and linked Telegram channels. Apply a configurable cooling-off period before any factor reset. A user must be able to cancel a suspicious request through a verified channel.
7. **Reset:** Only after all checks and the cooling-off period, a narrowly scoped server-side process may remove the lost factor. Require a fresh password re-authentication and approved admin action; revoke other sessions and notify the user. The user must enroll a new TOTP factor before withdrawal MFA can be satisfied.
8. **Reissue:** Once the new factor is verified, invalidate all previous recovery codes and issue a new set. Never re-enable consumed or superseded codes.

## Required abuse controls

- Rate-limit by account and network signal; use generic failure responses to avoid account enumeration.
- Limit attempts per code and recovery request; add escalating delays and alerting.
- Atomic one-time consumption to prevent replay and concurrent double use.
- No support-agent or admin ability to view plaintext codes.
- Dual-control review for exceptional/high-risk resets where feasible.
- Audit every issue, failed attempt, consumption, request, approval, cancellation, factor reset, session revocation, and re-enrollment.
- Notify on every recovery lifecycle transition.
- Preserve evidence without storing raw identity documents or secrets in logs.
- Recovery must not be used to approve a withdrawal or change wallet balances.

## Withdrawal MFA rollout gate

Mandatory withdrawal MFA must remain disabled until all of the following are independently verified:

- TOTP enrollment and challenge verification work for supported web and mobile clients.
- Recovery lifecycle above is implemented, security-reviewed, and tested.
- Every server-side withdrawal provider and alternative withdrawal entry point enforces a verified TOTP step-up at the server boundary.
- Enforcement checks current Supabase Auth assurance (aal2) and a fresh challenge, not a client-side flag or login_history.
- Existing transaction PIN checks, withdrawal reservations, idempotency, balance checks, and commit/refund behavior remain intact.
- Users without a verified factor receive clear setup guidance and are not unexpectedly locked out before the announced grace period.
- A feature flag and configurable grace-period timestamp are disabled by default and cannot be activated by merely merging code.
- Admin audit, support playbook, monitoring, and rollback procedure are ready.

## Rollout sequence

1. Release optional TOTP enrollment after non-production validation.
2. Release recovery and support/admin workflow; test account recovery and session revocation.
3. Announce the enrollment period. Keep enforcement flag off during the grace period.
4. Monitor enrollment and failed MFA challenges; communicate reminders.
5. Enable enforcement only after an explicit, separately approved release decision and a final production readiness review.
6. Keep an emergency rollback switch that disables only the new MFA gate without weakening existing PIN, balance, fraud, or reservation controls.

## Explicit non-goals

- No production migration or deployment is authorized by this design.
- No automatic TOTP removal based only on a recovery code.
- No recovery through Telegram alone.
- No custom recovery code accepted as a Supabase TOTP challenge.
- No withdrawal enforcement before the full readiness gate is met.
- No changes to wallet balances, existing transactions, or payment provider configuration.
