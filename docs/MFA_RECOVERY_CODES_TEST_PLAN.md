# MFA recovery-code rollout and acceptance tests

## User entry points

1. **Create or replace codes:** App Settings → Security → Security Features → Authenticator App (TOTP) → Authenticator recovery codes. The user must first complete an authenticator challenge (AAL2). Ten codes are displayed once; replacing them invalidates the previous set.
2. **Use a code after losing the authenticator:** Sign in with the user's normal email/password or Google provider. On the full-screen **Verify it's you** MFA step, select **Lost your authenticator? Use a recovery code**, enter one saved code, and select **Recover account**.
3. Recovery removes every verified TOTP factor for that account. Supabase invalidates active sessions when a verified factor is deleted. The user must sign in again and enroll a replacement authenticator. All remaining recovery codes are invalidated at the moment one is consumed.

## Security properties

- Ten random 12-character codes are generated in the browser using Web Crypto.
- Only SHA-256 hashes are sent to the database; plaintext codes are shown once and never stored.
- Recovery-code rows and attempt counters have RLS enabled and no anon/authenticated table grants.
- Code consumption is an atomic, service-role-only database function. A successful use consumes the code and invalidates the remaining set.
- Failed attempts are limited to five per user per 15-minute window.
- Recovery endpoint requires a valid signed-in JWT, checks the user's own assurance level is AAL1, and deletes only verified TOTP factors for that authenticated user.
- Creating/replacing codes requires an AAL2 JWT.
- No email-only or admin bypass is introduced.

## Required test matrix before merge/deployment

- [ ] A user without TOTP can still sign in normally; no recovery UI is shown.
- [ ] An enrolled user sees the MFA challenge after email/password sign-in.
- [ ] The same challenge appears after Google OAuth and after a restored AAL1 session.
- [ ] Security settings show the recovery-code panel for an enrolled user.
- [ ] AAL1 cannot create or replace recovery codes; AAL2 can.
- [ ] Exactly ten unique codes are shown once; database contains hashes only.
- [ ] Replacing codes invalidates every code from the previous set.
- [ ] A valid code entered in the sign-in challenge is accepted once, removes verified TOTP factors, invalidates all remaining codes, and returns the user to sign-in.
- [ ] The user can sign in again and enroll a replacement authenticator.
- [ ] A wrong, malformed, expired/reused code is rejected without revealing whether the account has recovery codes.
- [ ] The sixth failed attempt within a 15-minute window is blocked.
- [ ] A user cannot recover another user's account by changing a request field or user ID.
- [ ] Expired JWT, missing service secrets, database errors, and Auth Admin API errors fail closed.
- [ ] Password reset followed by MFA recovery works; password reset alone does not bypass MFA.
- [ ] Test on Android webview and mobile browser, including copy/save of codes.

## Deployment boundary

This PR does not apply its migration, deploy the Edge Function, change Supabase Auth settings, or deploy the application. Those are separate steps after code review and successful staging tests.