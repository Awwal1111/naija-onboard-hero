-- Public course and Expert Class landing pages with private lesson and participant data.
-- This migration is intentionally review-only in this PR; do not apply to production
-- until the full migration chain and the frontend build have been verified.

-- Revoke table and column grants independently: old column grants survive table revokes.
DO $$
DECLARE
  t text;
  c record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'courses',
    'course_lesson_content',
    'course_sections',
    'course_enrollments',
    'course_progress',
    'class_participants',
    'expert_classes'
  ] LOOP
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon', t);

    FOR c IN
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t
    LOOP
      EXECUTE format('REVOKE SELECT (%I) ON TABLE public.%I FROM PUBLIC, anon', c.column_name, t);
      EXECUTE format('REVOKE INSERT (%I) ON TABLE public.%I FROM PUBLIC, anon', c.column_name, t);
      EXECUTE format('REVOKE UPDATE (%I) ON TABLE public.%I FROM PUBLIC, anon', c.column_name, t);
      EXECUTE format('REVOKE REFERENCES (%I) ON TABLE public.%I FROM PUBLIC, anon', c.column_name, t);
    END LOOP;
  END LOOP;
END;
$$;

-- Public course discovery gets only approved, non-sensitive course metadata.
-- In particular, course_urls and user_id are not granted to anon.
GRANT SELECT (
  id, title, description, price, thumbnail_url, enrollment_count, status,
  created_at, updated_at, average_rating, review_count, duration_hours, level,
  instructor_name, course_category, is_demo, moderation_status
) ON TABLE public.courses TO anon;

-- Keep the authenticated course workflows working. Existing RLS policies remain
-- responsible for owner/student/admin row access.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.courses TO authenticated;

-- Lesson JSON contains paid video URLs. No browser role can select it directly;
-- authenticated users receive lesson data only through the authorization RPC below.
REVOKE ALL PRIVILEGES ON TABLE public.course_lesson_content FROM PUBLIC, anon, authenticated;
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'course_lesson_content'
  LOOP
    EXECUTE format('REVOKE SELECT (%I) ON TABLE public.course_lesson_content FROM PUBLIC, anon, authenticated', c.column_name);
    EXECUTE format('REVOKE INSERT (%I) ON TABLE public.course_lesson_content FROM PUBLIC, anon, authenticated', c.column_name);
    EXECUTE format('REVOKE UPDATE (%I) ON TABLE public.course_lesson_content FROM PUBLIC, anon, authenticated', c.column_name);
    EXECUTE format('REVOKE REFERENCES (%I) ON TABLE public.course_lesson_content FROM PUBLIC, anon, authenticated', c.column_name);
  END LOOP;
END;
$$;

REVOKE SELECT (room_code, expert_pass, recording_url)
  ON TABLE public.expert_classes FROM PUBLIC, anon, authenticated;

-- Course section video URLs are available only to signed-in course owners,
-- enrolled non-refunded learners, and admins.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.course_sections TO authenticated;
DROP POLICY IF EXISTS "Authorized users can read course sections" ON public.course_sections;
DROP POLICY IF EXISTS "Course sections are viewable by all" ON public.course_sections;
CREATE POLICY "Authorized users can read course sections"
ON public.course_sections FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_sections.course_id
      AND (c.user_id = (SELECT auth.uid()) OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_sections.course_id
      AND e.student_id = (SELECT auth.uid())
      AND e.escrow_status <> 'refunded'
  )
);

-- Enrollments and progress are never anonymous APIs. Retarget policies away
-- from PUBLIC so anonymous requests cannot reach these records.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.course_enrollments TO authenticated;
DROP POLICY IF EXISTS "Users can view their own enrollments" ON public.course_enrollments;
DROP POLICY IF EXISTS "Course owners can view enrollments" ON public.course_enrollments;
DROP POLICY IF EXISTS "Users can enroll in courses" ON public.course_enrollments;
CREATE POLICY "Users can view their own enrollments"
ON public.course_enrollments FOR SELECT TO authenticated
USING (student_id = (SELECT auth.uid()));
CREATE POLICY "Course owners can view enrollments"
ON public.course_enrollments FOR SELECT TO authenticated
USING (public.is_course_owner(course_id));
CREATE POLICY "Users can enroll in courses"
ON public.course_enrollments FOR INSERT TO authenticated
WITH CHECK (student_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.course_progress TO authenticated;
DROP POLICY IF EXISTS "Students can view their progress" ON public.course_progress;
DROP POLICY IF EXISTS "Course creators can view student progress" ON public.course_progress;
DROP POLICY IF EXISTS "Students can update their progress" ON public.course_progress;
CREATE POLICY "Students can view their progress"
ON public.course_progress FOR SELECT TO authenticated
USING (student_id = (SELECT auth.uid()));
CREATE POLICY "Course creators can view student progress"
ON public.course_progress FOR SELECT TO authenticated
USING (public.is_course_owner(course_id));
CREATE POLICY "Students can update their progress"
ON public.course_progress FOR UPDATE TO authenticated
USING (student_id = (SELECT auth.uid()))
WITH CHECK (student_id = (SELECT auth.uid()));

-- Class participant records contain attendance and payment information.
-- Keep host/self visibility and self leave/update behavior for authenticated users.
GRANT SELECT, UPDATE, DELETE ON TABLE public.class_participants TO authenticated;
DROP POLICY IF EXISTS "Users can view participants in classes they joined" ON public.class_participants;
DROP POLICY IF EXISTS "Users can update their participation" ON public.class_participants;
CREATE POLICY "Users can view participants in classes they joined"
ON public.class_participants FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.expert_classes c
    WHERE c.id = class_participants.class_id
      AND c.expert_id = (SELECT auth.uid())
  )
);
CREATE POLICY "Users can update their participation"
ON public.class_participants FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

-- Public Expert Class listing allowlist. Secret room credentials and recordings
-- remain unavailable to anon and are not part of this grant.
GRANT SELECT (
  id, title, description, class_type, status, scheduled_start,
  duration_minutes, max_participants, current_participants,
  is_free, price, category, thumbnail_url
) ON TABLE public.expert_classes TO anon;

GRANT SELECT (
  id, expert_id, title, description, class_type, status,
  scheduled_start, scheduled_end, actual_start, actual_end,
  duration_minutes, max_participants, current_participants,
  is_free, price, category, thumbnail_url, created_at, updated_at
) ON TABLE public.expert_classes TO authenticated;

-- Close legacy SECURITY DEFINER helper RPCs that were executable by PUBLIC.
-- is_enrolled_in_course accepts a user ID, so restrict it to self-checks,
-- course owners, and admins rather than allowing arbitrary enrollment probing.
CREATE OR REPLACE FUNCTION public.is_enrolled_in_course(
  p_course_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN p_user_id = auth.uid()
      OR public.is_course_owner(p_course_id)
      OR public.has_admin_access()
    THEN EXISTS (
      SELECT 1
      FROM public.course_enrollments e
      WHERE e.course_id = p_course_id
        AND e.student_id = p_user_id
        AND e.escrow_status <> 'refunded'
    )
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.is_enrolled_in_course(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_enrolled_in_course(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_course_enrolled(p_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.course_enrollments e
    WHERE e.course_id = p_course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  );
$$;

REVOKE ALL ON FUNCTION public.is_course_enrolled(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_course_enrolled(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_course_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_course_owner(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.moderate_course(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_course(uuid, text, text) TO authenticated, service_role;

-- Explicitly deny direct lesson-content reads and expose one authenticated RPC.
DROP POLICY IF EXISTS "Public can read course preview lessons" ON public.course_lesson_content;
DROP POLICY IF EXISTS "Authorized users can read course lesson content" ON public.course_lesson_content;
CREATE POLICY "Authorized users can read course lesson content"
ON public.course_lesson_content FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_lesson_content.course_id
      AND (c.user_id = (SELECT auth.uid()) OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_lesson_content.course_id
      AND e.student_id = (SELECT auth.uid())
      AND e.escrow_status <> 'refunded'
  )
);

CREATE OR REPLACE FUNCTION public.get_course_lesson_content(p_course_id uuid)
RETURNS TABLE (
  lesson_index integer,
  lesson_data jsonb,
  is_preview boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_allowed boolean := false;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = p_course_id
      AND (
        c.user_id = v_user_id
        OR public.has_admin_access()
        OR EXISTS (
          SELECT 1
          FROM public.course_enrollments e
          WHERE e.course_id = c.id
            AND e.student_id = v_user_id
            AND e.escrow_status <> 'refunded'
        )
      )
  ) INTO v_allowed;

  IF NOT v_allowed THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT l.lesson_index, l.lesson_data, l.is_preview
  FROM public.course_lesson_content l
  WHERE l.course_id = p_course_id
  ORDER BY l.lesson_index;
END;
$$;

REVOKE ALL ON FUNCTION public.get_course_lesson_content(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_course_lesson_content(uuid) TO authenticated;

COMMENT ON FUNCTION public.get_course_lesson_content(uuid) IS
  'Returns course lesson URLs only to the course owner, an enrolled non-refunded learner, or an administrator.';
