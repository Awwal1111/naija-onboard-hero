# Promotion targeting and feed delivery — implementation plan

## Scope

This change is intended to make NaijaLancers promotions target the right people and to make delivery measurable. It must preserve the existing Home, Work, Inbox, Wallet and Me navigation.

## Current production behaviour (inspected read-only)

- Post boosts call `boost_post(p_post_id, p_amount)`.
- Gig boosts call `boost_gig(p_gig_id, p_amount)`.
- Both existing database functions validate authentication, ownership, wallet balance, deduct the wallet and record a wallet transaction. Do not bypass or duplicate this accounting.
- The post feed ranks only the newest 500 eligible posts. Its score includes `boost_amount`, but no campaign audience is checked.
- Gig discovery ranks active gigs by premium status, boost amount, relevance and recency. It currently has no promotion audience filter.
- The profile table has `account_type`, `user_mode`, `state_name`, `lga_name` and `area` fields that can support audience matching.
- Existing post impression records are in `post_views`; audit their semantics and uniqueness before adding another counter.

## Required user experience

1. Every internal promotion form (post, gig, and later job/expert/business) should ask who the advertiser wants to reach:
   - Smart audience (default when no custom targeting is selected)
   - Clients
   - Freelancers / professionals
   - Both / everyone
   - Optional state and LGA
2. Placement choices should be explicit and supported by real inventory, initially Home feed for posts and relevant Work/gig discovery for gigs.
3. Show a clear preview and estimated targeting summary before payment.
4. Keep Google/Meta external advertising separate from internal NaijaLancers promotion. Saving an external draft must never imply that an external campaign is live.
5. Preserve the current app navigation and wallet accounting.

## Backend design to implement and validate

- Add a normalized promotion campaign/targeting record linked to the promoted content and its owner. Store audience mode, target account types, optional state/LGA, placements, status and timestamps.
- Keep the existing wallet RPCs as the only source of truth for deductions. Extend them transactionally so a failed targeting write rolls back the wallet debit and boost update. Do not call a debit RPC and then save targeting in a separate client request.
- Validate campaign ownership and content ownership server-side. Apply RLS to all exposed tables; never allow a viewer to read private campaign settings.
- Update feed/discovery RPCs to enforce targeting and eligible placement. Ensure recently boosted older content can re-enter candidate selection without making private, inactive or own content visible to the wrong viewer.
- Avoid hard ranking guarantees. Use a bounded relevance boost and per-author/per-advertiser frequency caps so one payer cannot flood feeds.
- Use a deduplicated impression event for reach reporting. Separate impressions, unique viewers, clicks and downstream enquiries/orders/applications. Do not label raw event totals as unique reach.

## Acceptance tests

- Owner can configure smart targeting or custom audience before payment.
- Empty targeting always resolves to smart audience, not an empty/no-delivery campaign.
- A client account sees eligible freelancer promotions; a freelancer account sees eligible client promotions only when the campaign requests that audience.
- State/LGA filters work and do not expose campaigns outside their selected geography.
- A boosted post older than the newest 500 posts can still enter the eligible Home feed candidate set.
- Inactive/private content and the owner's own content are excluded from other users' feeds.
- Insufficient funds, ownership failures and invalid targeting leave wallet balance, boost totals and wallet transactions unchanged.
- Failed campaign persistence rolls back the wallet debit.
- Impression deduplication and owner-only analytics are verified with two distinct test accounts.
- Navigation remains Home, Work, Inbox, Wallet and Me.
- Existing Google Ads draft/connection flow remains separate and is not presented as live publishing.

## Safety / rollout

This repository-only planning change does not modify the production database or charge the Supabase account. Before enabling the feature, implement the database migration and feed RPC changes in an isolated test environment, run the acceptance tests, then deploy through the normal reviewed migration process. Do not ship audience controls that are merely visual or imply targeting is active before the backend is ready.
