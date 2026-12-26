# Profile access and sensitive-write inventory

This inventory is based on GitHub default-branch code search and targeted file inspection on 2026-12-26. GitHub code search is not a substitute for a complete AST scan; repeat it locally before removing policies or grants.

## Confirmed cross-user profile reads

These reads request other users' profile data and will fail if the broad authenticated SELECT policy is simply changed to owner-only. Migrate them to a curated public-profile RPC or a narrowly scoped server-side/admin endpoint first.

| Path | Observed read | Required replacement |
| --- | --- | --- |
| `src/hooks/useChatThreads.ts` | Other chat participants' user_id, full_name, avatar | Public profile RPC, restricted to IDs in caller's authorized chats |
| `src/hooks/useGigOrders.tsx` | Buyer/seller and sender names/avatars | Public profile RPC, restricted to order/thread participants |
| `src/hooks/useWorkThreads.ts` | Other thread participants' names/avatars | Public profile RPC, restricted to thread participants |
| `src/components/CommentsSection.tsx` | Comment authors' names/avatars | Public profile RPC |
| `src/components/GroupMessagesTab.tsx` | Group message senders' names | Public profile RPC, restricted to group members |
| `src/pages/HireContractDetail.tsx` | Client/expert name, avatar, Telegram ID | Public profile RPC; reconsider whether Telegram ID is public |
| `src/hooks/useContests.tsx` | Contest client name/avatar | Public profile RPC |
| `src/components/AdminBroadcastDialog.tsx` | Audience-wide profile list and expert filter | Admin-only server endpoint/RPC with explicit admin check |
| `src/components/AdminDisputeManagement.tsx` | Full profile row for a dispute user | Admin-only server endpoint/RPC; return only fields needed for dispute review |
| `supabase/functions/unified-agent/index.ts` | Other connection/message participants' names/profession/location | Service-side query with authorization based on accepted connection/thread |
| `supabase/functions/developer-api/index.ts` | Resolve payee by email or user ID | Server-side service role lookup; never expose email enumeration to browser clients |

## Confirmed owner-only profile reads that still need review

These are not cross-user reads based on the observed filters, but they currently use direct table SELECT and should be assessed for migration to a single owner-profile RPC or narrow column grants:

- `src/hooks/useProfile.tsx` — large profile selection includes account, contact, wallet and verification fields.
- `src/hooks/useWallet.tsx` — wallet balance columns from profiles; should use the existing owner-only financial RPC if it returns all required balances.
- `src/hooks/useDailySignin.tsx` — current streak and last sign-in date.
- `src/pages/ExpertVerification.tsx`, `src/components/ExpertVerificationSection.tsx`, `src/components/experts/ExpertVerificationHub.tsx` — verification status and wallet fields.
- `src/components/AccountTypeSettings.tsx` — account type and business registration/verification fields.
- `src/hooks/useGetStarted.ts` — own profile completeness fields.
- `src/pages/Analytics.tsx` — own connection/rating aggregates.
- `src/components/TelegramConnectCard.tsx` and `src/components/QuidaxRampWidget.tsx` — own Telegram/wallet address fields.

## Sensitive profile write callers found

### Browser/client code

- `src/hooks/useProfile.tsx` — generic `updateProfile(updates)`; must become a strict allowlist and must not accept privileged fields from callers.
- `src/pages/ExpertVerification.tsx` — writes verification submission fields directly.
- `src/components/ExpertVerificationSection.tsx` — writes verification submission fields directly.
- `src/components/experts/ExpertVerificationHub.tsx` — writes verification submission fields directly.
- `src/pages/Settings.tsx` — writes email notification and digest preferences directly.
- `src/hooks/useCurrency.tsx` — writes preferred currency directly.
- `src/components/TelegramConnectCard.tsx` / Telegram integration — writes Telegram linkage fields; verify ownership and linking-token proof.

### Edge Functions / trusted server code

Search also found profile wallet writes in:
- `supabase/functions/quidax-proxy/index.ts`
- `supabase/functions/reloadly-service/index.ts`
- `supabase/functions/fund-betting/index.ts`
- `supabase/functions/buy-vtu-data/index.ts`
- `supabase/functions/buy-vtu-airtime/index.ts`
- `supabase/functions/buy-vtu-cable-tv/index.ts`
- `supabase/functions/buy-vtu-electricity/index.ts`
- `supabase/functions/bitlabs-callbacks/index.ts`
- `supabase/functions/check-celo-deposits/index.ts`
- `supabase/functions/vtu-operations/index.ts`
- `supabase/functions/verify-identity/index.ts`

These service-side callers must be checked for correct use of service-role credentials, input validation, idempotency, and transaction atomicity. Do not replace them with client-callable generic balance-update RPCs.

## Security-sensitive issues to resolve before migration

1. The generic `useProfile.updateProfile(updates: Partial<Profile>)` accepts a broad TypeScript shape. TypeScript is not an authorization boundary. Replace it with a runtime-validated allowlist of user-editable fields, and ensure protected columns are rejected server-side.
2. Public display reads must not include private contact details, Telegram identifiers, verification documents/status metadata, financial data, risk scores, or account secrets unless there is a separately reviewed explicit product requirement.
3. Admin audience/dispute workflows need an explicit database-side admin authorization check; do not rely on hidden UI controls.
4. Wallet writes are distributed across numerous Edge Functions. Preserve each existing transaction flow and test failure/retry/idempotency before tightening triggers or grants.
5. Verification submission is not verification approval. A user may submit their own application through a dedicated endpoint, but only a trusted reviewer/admin flow may set verified/expert privilege fields.

## Exit criteria for the next code implementation

- Add a typed, runtime-validated `update_my_profile` RPC limited to user-editable fields.
- Add or reuse a private `get_my_profile` RPC with `auth.uid()` ownership enforcement.
- Add a public-profile batch RPC that returns only approved public columns and enforces caller relationship/context where the feature requires it.
- Migrate all cross-user readers listed above and admin readers to their respective endpoints.
- Migrate verification submission to an owner-checked submission RPC; keep approval admin-only.
- Audit every Edge Function listed above and run wallet regression tests before installing a final profile guard.
- Only then remove the broad authenticated SELECT policy and narrow column grants in a reviewed migration.


## Focused frontend audit — current PR branch (2026-12-26)

The following findings were confirmed by fetching the exact files from `security/profile-hardening-rollout`. This is a targeted audit, not a complete repository-wide AST scan.

### `src/hooks/useProfile.tsx` — private profile access and writes

- `fetchProfile()` reads the signed-in user's row directly with `PROFILE_SELECT`. This is owner-filtered by `user.id`, but it still depends on the broad table SELECT grant/policy.
- `PROFILE_SELECT` includes private owner data such as phone number, Telegram identifiers, WhatsApp number, wallet balances, verification flags, referral code, and account metadata. Keep this projection private; do not reuse it for public profile views.
- If the profile row is missing, the hook inserts a row using Auth user metadata. The insert is currently browser-side and should be replaced with a narrowly scoped, idempotent provisioning path after the signup-trigger failure behavior is resolved.
- `updateProfile(updates: Partial<Profile>)` accepts a broad profile shape. TypeScript types do not prevent a malicious browser from sending arbitrary columns. Replace it with a dedicated user-editable type and runtime allowlist; reject unknown/protected keys.
- The update, insert, and duplicate-key retry paths use unqualified `.select()`, which can return every column the browser role is allowed to read. Change these to an explicit safe projection (or the private profile RPC) so a write response does not fetch unrelated sensitive columns.
- `Profile` includes `transaction_pin` and `encrypted_wallet` as optional interface properties even though the current `PROFILE_SELECT` does not request them. Remove secret fields from the browser-facing profile type unless a separately reviewed feature genuinely requires them.

### Confirmed callers of `useProfile.updateProfile`

- `src/pages/Onboarding.tsx`: writes `full_name`, `profession`, `country_code`, `state_name`, `lga_name`, `area`, `onboarding_completed`, and `user_mode`.
- `src/pages/AIHire.tsx`: writes `user_mode` and `onboarding_completed`.
- `src/pages/Profile.tsx`: writes `full_name`, `bio`, `profession`, `phone_number`, `whatsapp_number`, `facebook_url`, `google_meet_link`, `sms_job_alerts`, and `profile_picture_url`.
- The allowlist must support the legitimate fields above, but should not include wallet, verification approval, premium/boost, partner, risk, rating, computed, or secret fields.

### Additional direct reads/writes confirmed

- `src/pages/Profile.tsx` loads another user's profile directly and selects `phone_number` alongside public display fields. This is a confirmed privacy concern: phone number should not be returned by the public-profile endpoint by default. The component should use a curated public-profile RPC and only show contact information through a separate explicit consent/visibility rule.
- `src/pages/Profile.tsx` repeats the direct profile SELECT after connection actions. Both paths need the same public projection.
- `src/hooks/useGetStarted.ts` reads the caller's `profile_picture_url`, `bio`, and `identity_verified`; identity verification status should be reviewed as private and not exposed through a public projection.
- `src/hooks/useHomeSummary.ts` reads the caller's name/avatar directly and separately calls `get_my_financial_profile` for the wallet. The financial RPC separation is good; the private name/avatar read can move to the private profile RPC.
- `src/pages/Analytics.tsx` reads the caller's `connections_count` and `average_rating` directly; these can be included in the private profile RPC or a narrow owner-only aggregate endpoint.
- `src/components/TelegramConnectCard.tsx` reads the caller's own Telegram user ID directly after refresh. This should use the private profile RPC; Telegram IDs must not be part of public profile data.
- `src/components/QuidaxRampWidget.tsx` reads the caller's own Celo wallet address. Keep it private and migrate to an owner-only endpoint if table column access is narrowed.
- `src/components/AccountTypeSettings.tsx` reads business registration and verification fields directly. Business registration numbers and verification state should be private; use a narrow owner/admin endpoint. The component also writes `account_type`, `business_name`, and `business_registration_number` directly; these writes need explicit validation and ownership checks, and business verification must remain admin-controlled.

### Recommended implementation order

1. First harden `useProfile.updateProfile` with a typed allowlist and explicit response projection; update the three confirmed callers and add unit tests for allowed and rejected keys.
2. Remove `phone_number` from public profile reads immediately in the frontend query path, replacing it with the curated public-profile RPC only after verifying that RPC's returned fields and grants. Do not display private phone/Telegram data on public profile pages by default.
3. Migrate owner-only reads to `get_my_profile()` only after its SQL is deployed and authenticated integration-tested in an isolated environment. Until then, retain the existing direct owner-filtered reads; the staged RPC does not exist in production.
4. Migrate every cross-user lookup (chat, orders, comments, groups, contracts, contests) to a curated public-profile batch RPC with appropriate relationship/context checks.
5. Only after the above is complete should the broad authenticated SELECT policy and column grants be narrowed.

No frontend code or production database permissions were changed as part of this audit update.


## First frontend hardening change staged in this PR (2026-12-26)

The audit's first implementation step has now been added to this branch:

- Added `src/lib/profileUpdateValidation.ts` with an explicit user-editable field allowlist and runtime rejection of empty or mixed safe/blocked updates.
- Added `src/lib/profileUpdateValidation.test.ts` covering legitimate onboarding/profile-edit fields, protected wallet/verification/privilege/secret fields, empty payloads, and mixed payloads.
- Updated `src/hooks/useProfile.tsx` so `updateProfile` accepts a narrow `UserEditableProfileUpdates` type, runs runtime validation before writing, and uses the explicit `PROFILE_SELECT` projection for update/insert/retry responses instead of unqualified `.select()`.
- Removed `transaction_pin` and `encrypted_wallet` from the browser-facing `Profile` interface.
- Updated `Onboarding.tsx` and `AIHire.tsx` to use the typed update payload without `as any`.

**Important limitation:** this is frontend defense in depth, not a database security boundary. A malicious client can bypass browser code and call Supabase directly. The live RLS policy, column grants, and database trigger protections must still independently reject unauthorized updates. The tests have been added but have not been executed in this environment; CI/local execution is still required.

### Public profile contact visibility needs a separate decision

The existing `get_public_profile_by_id(uuid)` RPC returns a curated public projection and does not include `phone_number`. However, `src/pages/Profile.tsx` currently bypasses that RPC for profile pages and directly selects phone number plus public display fields from another user's row. The UI conditionally displays contact details for certain connection/premium states, but UI gating is not an access-control boundary. Do not simply remove the field without replacing the intended product behavior: introduce a dedicated endpoint that enforces the actual connection/premium/consent rule server-side, and use the public RPC for all other profile data. Until that endpoint is designed and tested, the broad authenticated SELECT policy must not be narrowed.
