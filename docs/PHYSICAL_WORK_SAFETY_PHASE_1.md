# Physical Work Safety — Phase 1 foundation

This migration adds backend primitives for a job-scoped safety flow. It deliberately does not change phone verification or the existing identity capture/review process.

## What is included

- `jobs_services.work_mode` distinguishes `remote` and `physical`. Existing gigs default to `remote` to avoid silently changing their behavior.
- Job posts already have `job_type`; only `onsite` and `hybrid` posts qualify.
- A safety session can be started only by a participant in an accepted/in-progress physical gig order, or a hired onsite/hybrid job application with its active hire contract.
- Both participants must have an `approved` row in the existing `identity_document_submissions` table. No new identity documents are requested.
- Participants can agree on a named meeting place or landmark and independently confirm it.
- Each participant independently enables/disables sharing. Only the latest coordinates are stored; there is no location history or background tracking.
- Trusted family contacts are private to the account owner and are not exposed to the other job participant.

## Important rollout notes

This is a backend foundation, not the complete user-facing feature. The frontend still needs to:
1. Add a simple remote/physical selector to gig create/edit flows.
2. Add a safety panel to physical order and hired-job screens.
3. Use browser/device geolocation only after an explicit user action and while sharing is enabled.
4. Display stale-location timestamps and a clear stop-sharing control.
5. Add user-facing trusted-contact management and an emergency contact-sharing workflow only after a separate privacy review.

Do not advertise live monitoring or emergency dispatch. This version stores only a participant's latest opted-in location; it does not guarantee that a family member or emergency service receives an alert.

## Security boundaries

- Session writes go through security-definer RPCs; clients cannot insert or directly update session rows.
- Session reads are restricted to the two job participants.
- Trusted contacts are owner-only under RLS.
- Phone verification is intentionally not part of the eligibility predicate.


Trusted contacts: users can privately save, view, and remove up to two trusted contacts. A database trigger enforces the limit. No emergency notification or third-party sharing is active in this phase.


Manual trusted-contact sharing: once the meeting point is confirmed, the safety panel can open a WhatsApp draft for either a normal safety-plan check-in or an urgent help message. If the participant has voluntarily shared a location in the safety session, the draft includes that latest coordinate and its timestamp. The user must review and send the message; this is not emergency dispatch and does not guarantee delivery. If a session is ended while the underlying gig order or hire contract is still active, either participant can restart the safety setup; the old meeting point and location data are cleared.
