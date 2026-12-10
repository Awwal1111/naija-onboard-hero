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

The first user-facing flow is included:
1. Gig create/edit screens offer a simple remote/physical selector.
2. Eligible physical orders and active onsite/hybrid hire contracts show the safety panel.
3. Device location is requested only after the user taps Share, and only one location fix is stored per tap.
4. The panel shows the timestamp of the other participant's latest shared location and provides a stop-sharing control.
5. Users can manage up to two private trusted contacts. The panel opens user-reviewed WhatsApp drafts for a safety plan, safe-arrival check-in, or urgent help. Messages are never sent automatically.

Do not advertise live monitoring or emergency dispatch. This version stores only a participant's latest opted-in location; it does not guarantee that a family member or emergency service receives an alert.

## Security boundaries

- Session writes go through security-definer RPCs; clients cannot insert or directly update session rows.
- Session reads are restricted to the two job participants.
- Trusted contacts are owner-only under RLS.
- Phone verification is intentionally not part of the eligibility predicate.


Trusted contacts: users can privately save, view, and remove up to two trusted contacts. A database trigger enforces the limit. No emergency notification or third-party sharing is active in this phase.


Manual trusted-contact sharing: once the meeting point is confirmed, the safety panel can open WhatsApp drafts for a safety plan, a safe-arrival check-in, or an urgent help message. If the participant has voluntarily shared a location in the safety session, the draft includes that latest coordinate and its timestamp. The user must review and send the message; opening a safe-arrival draft does not record arrival in NaijaLancers, this is not emergency dispatch, and delivery is not guaranteed. If a session is ended while the underlying gig order or hire contract is still active, either participant can restart the safety setup; the old meeting point and location data are cleared.


## Participant check-in lifecycle

The follow-up migration `20261210120000_physical_work_checkin_lifecycle.sql` adds an optional next-check-in time, a last-check-in timestamp, and an individual work-completion timestamp for each participant.

- Either participant can record "I'm safe" and optionally choose a next check-in time between 5 minutes and 24 hours ahead.
- When the deadline has passed, the panel shows an overdue warning when that participant opens or refreshes the screen.
- An overdue deadline does not trigger a push, SMS, WhatsApp message, admin alert, or emergency dispatch. No scheduled worker is installed in this phase.
- Either participant can mark their own part of the work safely completed. Their own location sharing stops and their coordinates are cleared.
- The safety session closes and clears both participants' location data only after both participants have marked their work complete, or if either participant explicitly ends the safety session.
- Restarting a completed/cancelled session clears prior check-in deadlines and completion markers.

This is a recorded, user-initiated check-in flow with a visible overdue state, not a guaranteed welfare-monitoring service. A future automatic escalation feature would require a separately reviewed scheduler, notification delivery, consent, retry/failure handling, and an explicit emergency-contact workflow.
