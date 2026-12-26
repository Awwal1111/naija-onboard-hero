-- Regression assertions for expert-class and skill-verification grants.
-- Run after migration 20261226090000 in a disposable/test database.
-- These checks inspect effective PostgreSQL privileges, including inherited
-- table- and column-level grants; they do not modify application data.

DO $security_test$
DECLARE
  v_role text;
  v_column text;
BEGIN
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    FOREACH v_column IN ARRAY ARRAY['room_code', 'expert_pass', 'recording_url'] LOOP
      IF has_column_privilege(v_role, 'public.expert_classes', v_column, 'SELECT') THEN
        RAISE EXCEPTION '% can still SELECT expert_classes.%', v_role, v_column;
      END IF;
    END LOOP;
  END LOOP;

  -- The public listing allowlist must remain readable for both API roles.
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF NOT has_column_privilege(v_role, 'public.expert_classes', 'id', 'SELECT')
       OR NOT has_column_privilege(v_role, 'public.expert_classes', 'title', 'SELECT')
       OR NOT has_column_privilege(v_role, 'public.expert_classes', 'status', 'SELECT') THEN
      RAISE EXCEPTION '% lost required safe expert-class listing privileges', v_role;
    END IF;
  END LOOP;

  -- Anonymous class creation/update must be blocked, including old
  -- column-level grants. Authenticated class management is intentionally
  -- left to the existing RLS policies.
  IF has_table_privilege('anon', 'public.expert_classes', 'INSERT')
     OR has_table_privilege('anon', 'public.expert_classes', 'UPDATE')
     OR has_table_privilege('anon', 'public.expert_classes', 'DELETE') THEN
    RAISE EXCEPTION 'anon retains table-level expert_classes write privileges';
  END IF;

  FOREACH v_column IN ARRAY ARRAY[
    'id', 'expert_id', 'title', 'description', 'class_type', 'status',
    'scheduled_start', 'scheduled_end', 'actual_start', 'actual_end',
    'duration_minutes', 'max_participants', 'current_participants', 'is_free',
    'price', 'room_code', 'category', 'thumbnail_url', 'recording_url',
    'created_at', 'updated_at', 'expert_pass'
  ] LOOP
    IF has_column_privilege('anon', 'public.expert_classes', v_column, 'INSERT')
       OR has_column_privilege('anon', 'public.expert_classes', v_column, 'UPDATE') THEN
      RAISE EXCEPTION 'anon retains expert_classes write privilege on %', v_column;
    END IF;
  END LOOP;

  -- Neither browser role may directly issue or alter skill verification rows.
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF has_table_privilege(v_role, 'public.skill_verifications', 'INSERT')
       OR has_table_privilege(v_role, 'public.skill_verifications', 'UPDATE')
       OR has_table_privilege(v_role, 'public.skill_verifications', 'DELETE') THEN
      RAISE EXCEPTION '% retains table-level skill_verifications write privileges', v_role;
    END IF;

    FOREACH v_column IN ARRAY ARRAY[
      'id', 'user_id', 'skill_name', 'score', 'is_verified', 'verified_at',
      'attempts', 'created_at', 'updated_at'
    ] LOOP
      IF has_column_privilege(v_role, 'public.skill_verifications', v_column, 'INSERT')
         OR has_column_privilege(v_role, 'public.skill_verifications', v_column, 'UPDATE') THEN
        RAISE EXCEPTION '% retains skill_verifications write privilege on %', v_role, v_column;
      END IF;
    END LOOP;
  END LOOP;

  IF NOT has_function_privilege('authenticated',
      'public.get_expert_class_recording_url(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute the protected recording RPC';
  END IF;

  IF has_function_privilege('anon',
      'public.get_expert_class_recording_url(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute the protected recording RPC';
  END IF;
END
$security_test$;
