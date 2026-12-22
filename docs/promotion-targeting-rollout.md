# Promotion targeting and feed delivery — implementation plan

## Scope

Make NaijaLancers internal promotions reach the intended audience and make delivery measurable. Preserve the existing Home, Work, Inbox, Wallet and Me navigation.

## Verified live implementation (read-only audit, 2026-12-22)

- Post boost UI: `src/components/PostBoostDialog.tsx`; calls `boost_post(p_post_id, p_amount)`.
- Gig boost UI: `src/components/GigBoostDialog.tsx`; calls `boost_gig(p_gig_id, p_amount)`.
- Both live boost RPCs validate the owner and wallet, deduct withdrawable balance first and non-withdrawable balance second, update the boosted content, and insert a wallet transaction. These RPCs are the accounting source of truth and must not be bypassed.
- The post feed RPC is `get_personalized_feed(p_user_id, p_limit, p_offset)`. It checks that the caller requests their own feed, but its candidate CTE is limited to the newest 500 posts. It scores `boost_amount`; it does not filter by campaign audience or placement.
- Gig discovery RPC is `get_personalized_gigs(p_user_id, p_limit, p_offset, p_state, p_community)`. It filters active gigs and excludes the viewer's own gigs; it ranks by premium, boost amount, relevance and recency. It does not filter by promotion audience or placement.
- Audience roles must be based on `profiles.user_mode`, not `profiles.account_type`. Live values observed: `user_mode` = `client`, `freelancer`, `both`; `account_type` is mostly `personal` and also includes `developer` and `business`. Do not treat account_type as the client/freelancer audience.
- `profiles` contains `state_name` and `lga_name` for geography matching.
- `post_views` exists with indexes on `post_id` and `(post_id,user_id)`, but no unique constraint on that pair. It cannot be assumed to provide deduplicated unique reach.
- The active Supabase project is healthy. No database writes or deployments were performed during this audit.

## Required user experience

1. Internal post and gig promotion forms should ask who the advertiser wants to reach:
   - Smart audience (default; empty settings must never mean zero delivery)
   - Clients
   - Freelancers / professionals
   - Both / everyone
   - Optional state and LGA
2. Placement choices must match actual inventory: Home feed for posts and Work/gig discovery for gigs. Do not show unsupported placements as selectable.
3. Show a preview and a plain-language targeting summary before payment.
4. The audience UI must remain disabled/hidden until the server RPCs persist and enforce the settings. Do not ship visual-only controls.
5. Keep Google/Meta external campaigns separate from internal NaijaLancers promotion. Saving an external draft must never imply external publishing or delivery.
6. Preserve current navigation and wallet behaviour.

## Backend design to implement and validate

- Add a normalized targeting record linked to content and owner, with audience mode, selected user modes, optional state/LGA, supported placements, and timestamps. Enforce one targeting record per content item.
- Treat `user_mode='both'` as eligible for either a client-targeted or freelancer-targeted campaign; a campaign targeting everyone can reach all eligible account modes. Smart audience must resolve deterministically from the promoted content and viewer mode.
- Extend `boost_post` and `boost_gig` so validation, existing wallet deduction, content boost update, wallet transaction and targeting upsert occur in one database transaction. A targeting validation/write failure must roll back all payment effects.
- Keep campaign settings owner-private. Validate both content ownership and targeting ownership inside the RPC; RLS is defense in depth, not a substitute for server-side checks.
- Update `get_personalized_feed` and `get_personalized_gigs` to enforce audience, geography and placement. For posts, candidate selection must allow eligible older boosted posts to re-enter; do not simply apply the old newest-500 cap before promotion selection. Preserve public/active visibility and exclude the viewer's own content.
- Use bounded promotion ranking and frequency caps; a large wallet spend must not guarantee first position or flood the feed.
- Audit existing `post_views` semantics before reporting. Add a deduplicated impression event/constraint only after confirming the intended counting window. Report impressions, unique viewers, clicks and downstream outcomes separately; never label raw event totals as unique reach.
- Add equivalent audience handling for jobs, expert profiles and business promotions only after their own inventory and boost RPCs are audited. Do not claim those surfaces are supported merely because the targeting schema has content-type values for them.

## Acceptance tests

- Owner can choose smart audience or a valid custom audience before paying.
- Empty targeting resolves to smart audience and never creates a no-delivery campaign.
- Client, freelancer and both-mode viewers receive only eligible promotions; both-mode viewers qualify for either role-specific audience.
- State/LGA filters work, including normalized case/spacing, without leaking campaigns outside the selected geography.
- A boosted post older than the newest 500 posts can enter an eligible Home feed candidate set.
- Inactive/private content and the owner's own content remain excluded from other users' feeds.
- Insufficient funds, ownership failures and invalid targeting leave wallet balance, boost totals and wallet transactions unchanged.
- Failed targeting persistence rolls back the wallet debit and boost update.
- RLS prevents another user from reading or changing targeting settings.
- Impression deduplication and owner-only analytics are verified with two distinct test accounts.
- Navigation remains Home, Work, Inbox, Wallet and Me.
- Google Ads draft/connection flow remains separate and is not presented as live publishing.

## Safety / rollout

This PR is repository-only. The targeting SQL remains staged under `supabase/pending`; it has not been applied to Supabase. No paid Supabase branch has been created. Do not deploy a standalone targeting table or enable audience controls until the boost RPCs, feed/discovery RPCs, security policies, and two-account acceptance tests are implemented and reviewed together.


## Implementation staged in this PR (not deployed)

- Added `supabase/pending/20261222_promotion_targeting_atomic_delivery.sql`, the authoritative staged SQL implementation. It creates an owner-readable targeting table with no direct client write grants; extends the post/gig boost RPCs so wallet debit, boost update, wallet transaction and targeting upsert run in one PostgreSQL transaction; and keeps the legacy two-argument RPC signatures as smart-audience wrappers.
- Updated `PostBoostDialog.tsx` and `GigBoostDialog.tsx` with Smart, Clients, Freelancers and Everyone choices plus optional state/LGA. The dialogs now pass the audience arguments to the extended RPCs.
- Updated feed and gig-discovery SQL to filter custom campaigns against the viewer's `profiles.user_mode` and viewer geography. A viewer with `user_mode='both'` qualifies for either role-specific audience. Older boosted public posts are unioned into the feed candidate set rather than being excluded by the newest-500 candidate limit.
- Promotion ranking is bounded so increasing the boost amount cannot increase the boost component without limit.
- The earlier `promotion_targeting_schema.sql` has been marked superseded to avoid applying two incompatible definitions.


- Added disposable PostgreSQL fixtures and assertions under `supabase/tests/`. The existing CI workflow now starts a temporary PostgreSQL 16 service and applies the staged SQL there; it does not connect to the production Supabase project. Coverage includes atomic wallet/targeting writes, insufficient-funds handling, client/freelancer/both delivery, viewer geography, and owner-only RLS.

## Verification still required

- The SQL is staged only. It has not been run against production or an isolated PostgreSQL test database. Do not deploy this PR yet.
- Validate that dropping/recreating the existing RPC signatures has no database dependencies in the target environment and that all return types/grants match the deployed schema.
- Run SQL lint/compile and test wallet rollback, invalid targeting, insufficient funds, ownership checks, RLS, client/freelancer/both audience matrix, state/LGA matching, and older boosted-post delivery using two test accounts.
- Add deduplicated impression/click reporting only after the existing `post_views` event semantics are fully audited; analytics are not included in this staged implementation.
- Run the repository CI build and review any failures before merging. No production schema change, wallet charge, or Supabase branch has been created by this PR work.
