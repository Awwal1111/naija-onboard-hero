-- Manual SQL assertions for the operations register migration.
-- Run only in a disposable/test database after applying the migration.
begin;

do $$
declare
  v_case_id uuid;
  v_event_count integer;
begin
  insert into private.operations_cases
    (feature_key, issue_fingerprint, summary, source, gmail_thread_id)
  values
    ('onboarding', 'test-user-onboarding-stuck', 'Test case for persistence', 'test', 'gmail-thread-test-001')
  returning id into v_case_id;

  insert into private.operations_case_events
    (case_id, event_type, actor_type, summary, gmail_message_id, external_event_id)
  values
    (v_case_id, 'case_created', 'system', 'Created test case', 'gmail-msg-test-001', 'test-event-001');

  if not exists (
    select 1 from private.operations_cases c
    where c.id = v_case_id and c.gmail_thread_id = 'gmail-thread-test-001'
  ) then
    raise exception 'Case persistence assertion failed';
  end if;

  update private.operations_cases
  set status = 'awaiting_user', last_activity_at = now()
  where id = v_case_id;

  insert into private.operations_case_events
    (case_id, event_type, actor_type, summary, gmail_message_id, external_event_id)
  values
    (v_case_id, 'user_message', 'user', 'Test user follow-up', 'gmail-msg-test-002', 'test-event-002');

  select count(*) into v_event_count
  from private.operations_case_events e
  where e.case_id = v_case_id;

  if v_event_count <> 2 then
    raise exception 'Case event history assertion failed: expected 2, got %', v_event_count;
  end if;
end $$;

rollback;
