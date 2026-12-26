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
