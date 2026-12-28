DO $$
DECLARE
  v_count integer;
  v_course_id uuid := '10000000-0000-0000-0000-000000000001';
  v_owner uuid := '20000000-0000-0000-0000-000000000001';
  v_student uuid := '20000000-0000-0000-0000-000000000002';
  v_unenrolled uuid := '20000000-0000-0000-0000-000000000003';
  v_refunded uuid := '20000000-0000-0000-0000-000000000004';
  v_other uuid := '20000000-0000-0000-0000-000000000006';
  v_admin uuid := '20000000-0000-0000-0000-000000000005';
BEGIN
  -- Anonymous roles cannot read private tables or the legacy lesson URL column.
  IF has_table_privilege('anon', 'public.course_sections', 'SELECT')
    OR has_table_privilege('anon', 'public.course_enrollments', 'SELECT')
    OR has_table_privilege('anon', 'public.course_progress', 'SELECT')
    OR has_table_privilege('anon', 'public.class_participants', 'SELECT')
    OR has_table_privilege('anon', 'public.course_lesson_content', 'SELECT')
  THEN
    RAISE EXCEPTION 'Anonymous role still has SELECT access to a private course/class table';
  END IF;

  IF has_column_privilege('anon', 'public.courses', 'course_urls', 'SELECT')
    OR NOT has_column_privilege('anon', 'public.courses', 'title', 'SELECT')
  THEN
    RAISE EXCEPTION 'Public course metadata allowlist is incorrect';
  END IF;

  IF NOT has_column_privilege('anon', 'public.expert_classes', 'title', 'SELECT')
    OR has_column_privilege('anon', 'public.expert_classes', 'room_code', 'SELECT')
    OR has_column_privilege('anon', 'public.expert_classes', 'recording_url', 'SELECT')
    OR has_column_privilege('authenticated', 'public.expert_classes', 'room_code', 'SELECT')
    OR has_column_privilege('authenticated', 'public.expert_classes', 'expert_pass', 'SELECT')
    OR has_column_privilege('authenticated', 'public.expert_classes', 'recording_url', 'SELECT')
  THEN
    RAISE EXCEPTION 'Expert Class listing or secret-column grants are incorrect';
  END IF;

  IF has_table_privilege('authenticated', 'public.course_lesson_content', 'SELECT')
    OR has_function_privilege('anon', 'public.get_course_lesson_content(uuid)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.get_course_lesson_content(uuid)', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'Lesson content must be RPC-only for authenticated users';
  END IF;

  IF has_function_privilege('anon', 'public.is_enrolled_in_course(uuid, uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.is_course_enrolled(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.is_course_owner(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.moderate_course(uuid, text, text)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.is_enrolled_in_course(uuid, uuid)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.moderate_course(uuid, text, text)', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'Legacy course helper RPC permissions are too broad or block authenticated workflows';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('course_sections', 'course_enrollments', 'course_progress', 'class_participants', 'course_lesson_content')
      AND array_position(roles, 'public'::name) IS NOT NULL
      AND cmd IN ('SELECT', 'INSERT', 'UPDATE', 'ALL')
  ) THEN
    RAISE EXCEPTION 'A private course/class table still has a PUBLIC policy';
  END IF;

  INSERT INTO public.courses (id, user_id, title, course_urls, status, moderation_status)
  VALUES (v_course_id, v_owner, 'Security test course', '[{"url":"https://example.invalid/preview"}]'::jsonb, 'active', 'approved');
  INSERT INTO public.course_lesson_content (course_id, lesson_index, lesson_data, is_preview)
  VALUES (v_course_id, 0, '{"title":"Paid lesson","url":"https://example.invalid/lesson"}'::jsonb, false);
  INSERT INTO public.course_enrollments (course_id, student_id, escrow_status)
  VALUES (v_course_id, v_student, 'held'), (v_course_id, v_refunded, 'refunded'), (v_course_id, v_other, 'held');

  PERFORM set_config('app.test_admin', 'false', true);

  PERFORM set_config('request.jwt.claim.sub', v_unenrolled::text, true);
  SELECT count(*) INTO v_count FROM public.get_course_lesson_content(v_course_id);
  IF v_count <> 0 THEN RAISE EXCEPTION 'A non-enrolled user received course lessons'; END IF;

  PERFORM set_config('request.jwt.claim.sub', v_refunded::text, true);
  SELECT count(*) INTO v_count FROM public.get_course_lesson_content(v_course_id);
  IF v_count <> 0 THEN RAISE EXCEPTION 'A refunded learner received course lessons'; END IF;

  PERFORM set_config('request.jwt.claim.sub', v_student::text, true);
  SELECT count(*) INTO v_count FROM public.get_course_lesson_content(v_course_id);
  IF v_count <> 1 THEN RAISE EXCEPTION 'A non-refunded learner could not retrieve course lessons'; END IF;

  IF NOT public.is_course_enrolled(v_course_id)
    OR NOT public.is_enrolled_in_course(v_course_id, v_student)
    OR public.is_enrolled_in_course(v_course_id, v_refunded)
    OR public.is_enrolled_in_course(v_course_id, v_other)
  THEN
    RAISE EXCEPTION 'Enrollment helper RPCs did not enforce the current user and non-refunded state';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  IF NOT public.is_enrolled_in_course(v_course_id, v_other) THEN
    RAISE EXCEPTION 'The course owner could not verify an active learner';
  END IF;
  SELECT count(*) INTO v_count FROM public.get_course_lesson_content(v_course_id);
  IF v_count <> 1 THEN RAISE EXCEPTION 'The course owner could not retrieve course lessons'; END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  PERFORM set_config('app.test_admin', 'true', true);
  SELECT count(*) INTO v_count FROM public.get_course_lesson_content(v_course_id);
  IF v_count <> 1 THEN RAISE EXCEPTION 'An administrator could not retrieve course lessons'; END IF;
END;
$$;

SELECT 'course and Expert Class access assertions passed' AS result;
