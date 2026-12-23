-- Manual SQL assertions for the operations register migration.
-- Run only in a disposable/test database after applying the migration.
begin;

do $$
declare
  case_id uuid;
begin
  insert into private.operations_cases
    (feature_key, issue_fingerprint, summary, source, gmail_thread_id)
  values
    ('onboarding', 'test-user-onboarding-stuck', 'Test case for persistence', 'test', 'gmail-thread-test-001')
  returning id into case_id;

  insert into private.operations_case_events
    (case_id, event_type, actor_type, summary, gmail_message_id, external_event_id)
  values
    (case_id, 'case_created', 'system', 'Created test case', 'gmail-msg-test-001', 'test-event-001');

  if not exists (
    select 1 from private.operations_cases
    where id = case_id and gmail_thread_id = 'gmail-thread-test-001'
  ) then
    raise exception 'Case persistence assertion failed';
  end if;

  update private.operations_cases
  set status = 'awaiting_user', last_activity_at = now()
  where id = case_id;

  insert into private.operations_case_events
    (case_id, event_type, actor_type, summary, gmail_message_id, external_event_id)
  values
    (case_id, 'user_message', 'user', 'Test user follow-up', 'gmail-msg-test-002', 'test-event-002');

  if (select count(*) from private.operations_case_events where case_id = case_id) < 2 then
    raise exception 'Case event history assertion failed';
  end if;
end $$;

rollback;
