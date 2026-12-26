# Profile contact visibility

## Product behavior preserved

- Public profile pages continue to show the member's name, username, profession, biography, avatar, public location, expert status, ratings, connection count, and public Premium badge.
- A member viewing their own profile continues to see their own contact details.
- Another member can see contact details only when the viewer has an active Premium subscription and an existing connection row with the profile owner.
- Free members see a Premium upgrade explanation. Premium members who are not connected are prompted to connect first.
- Contact fields are not included in public profile RPC responses. Email addresses are not exposed by this contact RPC.

The contact visibility rule matches the existing Profile page's intended Premium + connection behavior. A member controls which contact channels are available by choosing which contact fields to add to their own profile.

## Database enforcement

`get_public_profile_by_id(uuid)` remains the curated public profile endpoint and adds only public presentation fields needed by the Profile page: connection count, account creation date, and an active Premium boolean. It does not return phone, WhatsApp, Google Meet, Facebook, email, wallet, or verification documents.

`get_profile_contact_details(uuid)` returns contact fields only after PostgreSQL independently verifies:
1. The caller is authenticated.
2. The caller's profile has Premium enabled and the subscription has not expired (a null expiry follows the existing application rule and is treated as active).
3. A connection row exists between the caller and the target.
4. The target is not the caller.

The caller ID is derived from `auth.uid()`; no caller-supplied viewer ID or frontend Premium flag is trusted. Execution is revoked from PUBLIC and anon and granted only to authenticated.

## Deployment and rollout

This migration is proposed in PR #283 and is not applied to production by the PR itself. Deploy only after reviewing the migration and running authenticated integration tests for:
- anonymous caller denied;
- free caller denied;
- expired Premium caller denied;
- active Premium but unconnected caller denied;
- active Premium connected caller receives only the four contact fields;
- a member can still load their own private profile through the existing owner path.

No live profile data, RLS policies, table grants, or wallet/verification flows are changed by this PR.
