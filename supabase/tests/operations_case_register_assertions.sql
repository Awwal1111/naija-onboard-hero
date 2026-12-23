-- Manual SQL assertions for the operations register migration.
-- Run only in a disposable/test database after applying the migration.
-- Full cross-thread issue matching requires a real test auth.users fixture.
begin;

do $$
declare
  v_case_id uuid;
  v_same_case_id uuid;
  v_event_count integer;
begin
  v_case_id := public.operations_case_create_or_get(
    null, null, 'onboarding', null,
    'Test case for persistence', 'test', 'gmail-thread-test-001'
  );

  -- Reprocessing the same Gmail thread must resolve to the same case.
  v_same_case_id := public.operations_case_create_or_get(
    null, null, 'onboarding', null,
    'Repeated thread delivery', 'gmail', 'gmail-thread-test-001'
  );

  if v_case_id <> v_same_case_id then
    raise exception 'Repeated Gmail thread did not resolve to the same case';
  end if;

  -- A case can retain an additional Gmail conversation after a human or
  -- verified identity/issue match has associated it with this case.
  insert into private.operations_case_threads (gmail_thread_id, case_id)
  values ('gmail-thread-test-002', v_case_id);

  if (select count(*) from private.operations_case_threads where case_id = v_case_id) <> 2 then
    raise exception 'Both Gmail thread mappings were not persisted';
  end if;

  if public.operations_case_append_event(
    v_case_id, 'case_created', 'system', 'Created test case',
    'gmail-msg-test-001', 'test-event-001', '{}'::jsonb
  ) is not true then
    raise exception 'Initial event was not inserted';
  end if;

  if public.operations_case_update_status(
    v_case_id, 'awaiting_user', 'Wait for the user reply', null
  ) is not true then
    raise exception 'Status update was not applied';
  end if;

  if public.operations_case_append_event(
    v_case_id, 'user_message', 'user', 'Test user follow-up',
    'gmail-msg-test-002', 'test-event-002', '{}'::jsonb
  ) is not true then
    raise exception 'User follow-up event was not inserted';
  end if;

  if public.operations_case_append_event(
    v_case_id, 'user_message', 'user', 'Duplicate user follow-up',
    'gmail-msg-test-002', 'different-upstream-event-id', '{}'::jsonb
  ) is not false then
    raise exception 'Duplicate external event was not ignored';
  end if;

  select count(*) into v_event_count
  from private.operations_case_events e
  where e.case_id = v_case_id;

  if v_event_count <> 3 then
    raise exception 'Case event history assertion failed: expected 3 (created, status change, reply), got %', v_event_count;
  end if;

  if (select status from private.operations_cases where id = v_case_id) <> 'investigating' then
    raise exception 'New user reply did not reopen/advance the case';
  end if;
end $$;

rollback;
