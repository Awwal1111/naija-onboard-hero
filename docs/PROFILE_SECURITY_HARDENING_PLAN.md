# Profile security hardening rollout

## Status

This is a rollout plan, not a production-ready security migration. Do not apply the staged profile guard or change the live `profiles` policies until the prerequisites below are complete and tested.

The live database audit for project `jxybqmquymxkvxxpiuhv` found that the authenticated SELECT policy on `public.profiles` uses `USING (true)`. This allows any signed-in user to select every profile row and every column granted to that role. The policy name says "non-sensitive", but RLS policies filter rows, not columns.

The repository also has a staged `supabase/pending/guard_profile_sensitive_fields.sql`, but the pending README correctly warns that it is not ready to apply. Existing browser-side wallet and verification writers still depend on profile updates that the guard would reject.

## Confirmed constraints

- Keep `profiles.user_id` ownership checks on user-owned writes.
- Preserve curated public-profile RPCs (`get_public_profile_by_id`, `get_public_profile_by_username`, and `get_safe_public_profile`). Do not replace them with unrestricted full-row reads.
- Do not trust frontend field hiding or TypeScript types as a security boundary.
- Do not apply a trigger that blocks wallet writes until every legitimate browser-side wallet writer has moved to validated server-side operations.
- Do not block verification submission/payment fields until the verification UI uses authenticated, ownership-checked RPCs.
- Do not narrow profile SELECT to owner-only until all cross-user UI lookups have been migrated to curated public-profile reads and admin lookups to admin-only server-side operations.

## Required implementation sequence

### 1. Inventory and migrate profile writers

Migrate all remaining browser-side writes to sensitive profile fields to dedicated RPCs or Edge Functions with explicit authentication, ownership, validation, and admin authorization. The pending README identifies these known wallet/verification callers:

- `src/hooks/useWallet.tsx`
- `src/hooks/useTasks.tsx`
- `src/hooks/useWorkDiary.tsx`
- `src/hooks/useReferralTasks.tsx`
- `src/pages/ExpertVerification.tsx`
- `src/components/ExpertVerificationSection.tsx`
- `src/components/experts/ExpertVerificationHub.tsx`
- `src/components/ActionableAdminAI.tsx`
- `src/components/admin/AdminAIDrawer.tsx`
- `src/components/AdminReferralTasksSection.tsx`

Re-run repository-wide searches for direct writes to `profiles` after these changes. Do not assume this list is exhaustive.

### 2. Split private and public profile reads

- **Staged in this PR:** `supabase/pending/get_my_profile_rpc.sql` adds an owner-only `get_my_profile()` RPC. It checks `auth.uid()`, fixes `search_path`, grants execution only to `authenticated`, and returns an explicit JSON projection rather than the full profile row. It intentionally excludes `transaction_pin`, encrypted wallet material, and other fields not present in the current `useProfile` select list.
- This SQL is in `supabase/pending/`, not `supabase/migrations/`; it is not applied by normal migration pushes. Before applying it, validate every referenced column against the active schema in a disposable database and add an integration test proving user A cannot obtain user B's profile.
- Next: migrate `useProfile` and other owner-only readers to this RPC after the staged function is tested and deployed in the intended release.
- Migrate `useProfile` and other owner-only readers to that RPC.
- Migrate cross-user display reads (name, avatar, profession, public location, etc.) to curated public-profile RPCs.
- Replace admin full-profile reads with an admin-only path that checks the authoritative database role.
- Inventory every `.from('profiles').select(...)`, including embedded relation selects, before removing the broad authenticated SELECT policy.
- Revoke browser access to private columns; grant only the minimum public columns needed by the remaining direct queries, if any. Prefer RPCs for public profile presentation.

### 3. Harden profile writes

- Refine the existing staged trigger against the live schema and the final set of trusted writers.
- Ensure ordinary profile editing remains available for an explicit allowlist of user-editable fields.
- Ensure wallet balances, verification approvals, premium/boost privileges, partner attribution, risk scores, and computed aggregates can only be changed by trusted server-side operations.
- Review INSERT behavior separately so client-created profiles cannot set privileged fields.
- Keep service-role and database-owner operations working without exposing those privileges to browser clients.

### 4. Repair signup/profile consistency

- Investigate the three Auth users without matching profile rows before backfilling anything.
- Change the signup trigger's error handling so profile creation failures are observable and do not silently look like successful profile provisioning.
- Add a safe, idempotent repair path for missing profile rows. It must not overwrite existing profile data or grant privileges from user-editable Auth metadata.
- Test concurrent signup/profile creation and duplicate-key retry behavior.


### Read-only schema validation (2026-12-26)

- Confirmed the active project is healthy and PostgreSQL 17.4.1.
- Confirmed no existing `public.get_my_profile()` function exists, so the staged SQL will not overwrite an existing RPC.
- Compared every column referenced by the staged JSON projection against the live `public.profiles` schema; all referenced columns exist.
- Executed the projection expression as a read-only query with `WHERE false`; PostgreSQL accepted the expression and returned no rows as intended.
- Confirmed the live profiles table currently has 2,384 rows and no null `user_id` values.
- This validates the column names and projection expression only. It does **not** prove the CREATE FUNCTION DDL, grants, SECURITY DEFINER ownership, JWT claim behavior, or cross-user denial. Those require deployment to a disposable Supabase branch/test database and authenticated integration tests.
- No production DDL, grants, policy changes, or data writes were performed during this validation.

## Verification required before merge/deploy

- Anonymous caller cannot read profile rows.
- Authenticated user A cannot read user B's private profile fields.
- Authenticated user A can still read the curated public fields intended for display.
- A user can still load and edit their own allowed profile fields.
- User-supplied updates to wallet, verification, premium, boost, partner, risk, and computed fields are rejected.
- Trusted wallet and verification workflows continue to work through their server-side paths.
- Admin-only profile operations reject non-admin callers.
- Public profile pages, search, comments, connections, messaging, contest pages, and contract pages still resolve names/avatars correctly.
- Signup creates exactly one profile; missing-profile repair is idempotent.
- Run database tests in disposable PostgreSQL/Supabase test environments and frontend type/build checks.

## Current deployment decision

**Blocked pending steps 1 and 2.** The existing staged trigger must remain unapplied until the direct writers are migrated and tested. This PR intentionally does not change production database permissions or apply SQL to the connected Supabase project.
