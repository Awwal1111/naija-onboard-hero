# Profile privacy remediation: access inventory and rollout plan

## Status

This is an audit/planning change only. It does not alter database permissions, RLS policies, application behavior, or production data.

The production audit found that `authenticated` has table-level SELECT on `public.profiles` and a permissive SELECT policy equivalent to `USING (true)`. The earlier column-level revokes for wallet/contact fields do not override a table-level SELECT grant. This is an access-control exposure, not evidence that the data has been accessed or abused.

## Why a one-line policy change is unsafe

The frontend uses profile rows for several distinct purposes:

| Access class | Observed use | Required treatment |
|---|---|---|
| Public professional identity | Search, expert directory, public profile pages, job/gig cards, feed authors, reviews, comments | Explicit allowlisted public projection only |
| Authenticated relationship context | Chat lists, chat threads, group messages, collaboration participants | Minimal identity fields; access tied to the underlying relationship where practical |
| Contact information | `phone_number`, `whatsapp_number`, `google_meet_link`, `facebook_url` in chat profile lookup | Dedicated RPC that verifies the caller is a participant in the relevant conversation before returning contact fields |
| Owner-only settings | timezone, currency, user mode, biometric preference, streak, onboarding and account settings | Owner-scoped read/write path |
| Financial/private profile data | wallet balances, withdrawable/non-withdrawable balances, wallet address, transaction PIN and other private fields | Never included in a public projection; owner-only trusted RPC or existing wallet-specific RPC |
| Verification/risk/admin data | risk score, identity/verification details, privileged flags and review metadata | Admin/trusted server path only; owner receives only explicitly safe status fields |

Representative callers found in the repository include:

- `src/hooks/useProfile.tsx` — broad owner profile select and update/returning flow
- `src/hooks/useUnifiedSearch.tsx` — public user search and premium metadata
- `src/hooks/useChat.tsx` — fetches another user's contact details
- `src/hooks/useConnections.tsx`, `src/hooks/usePersonalizedDiscovery.tsx` — member discovery
- `src/hooks/useFeed.tsx`, `src/hooks/useOptimizedFeed.tsx`, `src/hooks/usePersonalizedFeed.tsx` — feed author identity
- `src/hooks/useJobs.tsx`, `src/hooks/useGigOrders.tsx`, `src/hooks/useTasks.tsx`, `src/hooks/useGigReviews.tsx` — marketplace participant identity
- `src/pages/ChatList.tsx`, `src/hooks/useChatThreads.ts`, `src/components/MessagesTab.tsx` — chat identity
- `src/pages/ExpertProfile.tsx`, `src/pages/Experts.tsx`, `src/pages/Sitemap.tsx` — public expert pages and SEO
- `src/pages/Dashboard.tsx`, `src/pages/Analytics.tsx`, `src/hooks/useWallet.tsx` — owner account and financial data
- `src/hooks/useVerification.tsx`, `src/hooks/useBiometric.tsx`, `src/hooks/useTimezone.tsx`, `src/hooks/useCurrency.tsx` — owner settings and verification state
- Several PostgREST embedded joins also select related profile columns and must be included in the inventory before table access is revoked.

The repository search also surfaced `SELECT *` and embedded `profiles:user_id(*)` queries (including bookmarks). These must be removed or redirected to explicit projections before restricting table grants.

## Proposed phased implementation

### Phase 1 — Public projection and caller migration

1. Define an explicit public profile field allowlist. Start with fields required for public identity and marketplace cards, such as `user_id`, `full_name`, `profession`, `bio`, `profile_picture_url`, and only other fields proven necessary for public display.
2. Create a read-only public projection (prefer a security-invoker view where supported, or an invoker RPC) with explicit columns. Do not include contact, wallet, verification-review, risk, authentication, or account-security fields.
3. Move all public discovery, search, feed, marketplace, review, and SEO callers to that projection. Replace wildcard profile selects and profile embedded joins.
4. Keep owner profile reads on a dedicated owner-scoped path. Review every profile update that uses `.select()`/returning because PostgreSQL UPDATE requires a compatible SELECT policy/privilege.
5. Replace the chat contact lookup with a narrowly scoped RPC that verifies the caller belongs to the conversation before disclosing contact fields. Do not expose contact fields through the public projection.

### Phase 2 — Privilege reduction

After Phase 1 callers and tests are complete:

1. Revoke table-level SELECT on `public.profiles` from `PUBLIC`, `anon`, and `authenticated` as appropriate.
2. Grant only the minimum required access to the safe projection and owner-scoped functions.
3. Remove the permissive `authenticated USING (true)` table policy once no legitimate caller depends on it.
4. Review UPDATE/INSERT grants separately; SELECT hardening does not itself prevent users from modifying privileged columns.
5. Revoke default PUBLIC execution from any new SECURITY DEFINER function, grant only the intended role, check `auth.uid()` inside the function, and pin a safe `search_path`.

### Phase 3 — Verification

- SQL privilege tests: authenticated users cannot select private columns or other users' private profile data; anonymous users cannot read profiles; only explicitly public fields are available through the public projection.
- RPC tests: owner can read their own private profile; another user cannot; chat contacts are returned only to an actual conversation participant; non-participants receive no data.
- Frontend regression tests: profile page, expert directory, unified search, feed, jobs, gigs, comments/reviews, chat list, chat contacts, bookmarks, dashboard, settings, onboarding, and wallet.
- Check embedded joins and wildcard selects with repository-wide searches before removing base-table SELECT.
- Run Supabase security/performance advisors and inspect generated API types.
- Apply only through a reviewed migration after staging verification. No production change is part of this PR.

## Existing migration context

The July 2026 migration created the permissive authenticated profile SELECT policy and attempted column-level revokes for some sensitive fields. Because the role also retains table-level SELECT, those column revokes do not provide the intended protection. The December 2026 hardening migration removes anonymous write privileges but does not remove authenticated SELECT.

The existing staged file `supabase/pending/security_permission_hotfixes.sql` already notes that profile SELECT must be redesigned around a safe public projection/RPC before the broad policy is removed. This PR turns that warning into an explicit access inventory and rollout plan.

## Scope and safety

- No production SQL was executed.
- No production migration was created or applied.
- No existing RLS policy or grant was changed.
- No Edge Function or frontend behavior was changed.
- This document is not a substitute for the implementation and tests in Phases 1–3.
