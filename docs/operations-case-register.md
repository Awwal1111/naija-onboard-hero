# NaijaLancers Operations Case Register

## Purpose

Persist support and platform-health cases across the scheduled morning, afternoon and evening operations checks. This is internal-only support infrastructure; it is not a replacement for the existing user-facing `public.support_tickets` workflow.

## Data model

- `private.operations_cases`: one record per distinct issue.
- `private.operations_case_events`: append-only timeline of investigation, user replies, email actions, fixes, verification and escalation. Gmail message IDs and upstream event IDs are independently unique to make retries idempotent.
- `private.operations_case_threads`: maps multiple Gmail conversations to one confirmed issue without merging unrelated issues.
- Existing `public.support_tickets` rows can be linked through `support_ticket_id`; do not duplicate their full descriptions into the internal register.

## Returning users and follow-up messages

1. Replies in the same Gmail conversation are matched by the exact `gmail_thread_id` and appended as `user_message` events to the existing case. The `private.operations_case_threads` mapping supports multiple Gmail conversations attached to one issue.
2. Record each Gmail message ID as an event-level deduplication key (or a deterministic external event ID) so the same reply is not processed twice. The same case can retain several Gmail thread IDs when a user starts a new email conversation about the same active issue.
3. A case remains open while the user is asking questions or while work/verification remains outstanding. A sent email is not a resolution.
4. If a user sends a new Gmail thread, match it to a known support ticket/user only when the identity and issue relationship are clear. If ambiguous, create a new unlinked case or flag for owner review; never merge cases based only on a display name.
5. If a closed case receives a new message about the same unresolved issue, reopen it and add an event. If it is a different issue, create a separate case and optionally link it in event metadata.
6. A user message that describes a different feature/problem must not be forced into an existing case merely because the sender is the same.

## Status rules

- `new`: discovered, not yet investigated.
- `investigating`: evidence is being gathered.
- `awaiting_user`: a specific answer or action is required from the user.
- `in_progress`: an approved action/fix is underway.
- `fixed_pending_verification`: change made, but not yet proven.
- `fixed_verified`: evidence confirms the issue is fixed; a `verification` event is required before this status is accepted.
- `escalated_owner`: owner decision/approval required.
- `closed`: no further action currently required; reopen on relevant new contact.

## Privacy and authorization

- Keep all operations register tables in the non-exposed `private` schema.
- No grants to `anon` or `authenticated`; service-role access is for a trusted server-side operations interface only. The event log is insert/read-only to the service role; case and thread records receive only the write privileges their RPCs need.
- Never place service-role keys or internal tokens in browser code, repository files, email, or logs.
- Store concise summaries, case IDs and Gmail message/thread IDs, not full mailbox contents or unrelated private messages.
- Do not store passwords, secrets, payment credentials, full identity documents, or unnecessary financial details.
- Financial, account deletion, security/permission, identity-verification and other high-impact cases are metadata-only escalations requiring owner approval.

## Connector API

The proposed `operations-cases` Edge Function accepts only POST requests authenticated with the existing Vault-backed `x-internal-function-token`. Supported actions are `list_open_cases`, `create_or_get_case`, `append_event` and `update_status`. The SQL RPCs are SECURITY INVOKER and EXECUTE is restricted to `service_role`; the Edge Function validates the internal token before using its service-role client. Message bodies are not persisted. Duplicate upstream event IDs and Gmail message IDs are ignored. Status changes are written into the event history, and a case cannot be marked `fixed_verified` without a verification event. The endpoint caps request bodies and list limits. A user reply event reopens a closed/verified/awaiting-user case for investigation.

## Deployment and integration

This PR is a schema-and-contract proposal only. Do not apply the migration to production or deploy an Edge Function until the owner reviews the integration and its authentication model. The next implementation step is a server-side operations endpoint that validates the existing Vault-backed internal token, reads/writes only these private tables, and exposes narrowly scoped actions (find/create case, append event, list open cases, update status). The scheduled checks must call that endpoint and persist Gmail thread/message IDs. The schedules are not considered integrated until a test case survives separate invocations and a duplicate Gmail message is ignored.
