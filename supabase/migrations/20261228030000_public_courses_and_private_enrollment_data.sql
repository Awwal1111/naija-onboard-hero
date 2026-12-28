-- Public discovery for Courses and Expert Classes, without exposing paid learning data.
-- Authenticated grants and existing row-level policies are retained.
REVOKE ALL PRIVILEGES ON TABLE public.courses FROM PUBLIC, anon;
REVOKE ALL PRIVILEGES ON TABLE public.course_sections FROM PUBLIC, anon;
REVOKE ALL PRIVILEGES ON TABLE public.course_enrollments FROM PUBLIC, anon;
REVOKE ALL PRIVILEGES ON TABLE public.course_progress FROM PUBLIC, anon;
REVOKE ALL PRIVILEGES ON TABLE public.class_participants FROM PUBLIC, anon;
REVOKE ALL PRIVILEGES ON TABLE public.expert_classes FROM PUBLIC, anon;

-- Table-level REVOKE does not remove column-level grants. Remove any legacy
-- anonymous/PUBLIC column privileges from these six tables before re-granting.
DO $$
DECLARE r record; role_sql text;
BEGIN
  FOR r IN
    SELECT table_name, column_name, privilege_type, grantee
    FROM information_schema.column_privileges
    WHERE table_schema='public'
      AND table_name IN ('courses','course_sections','course_enrollments','course_progress','class_participants','expert_classes')
      AND grantee IN ('anon','PUBLIC')
  LOOP
    role_sql := CASE WHEN r.grantee='PUBLIC' THEN 'PUBLIC' ELSE quote_ident(r.grantee) END;
    EXECUTE format('REVOKE %s (%I) ON TABLE public.%I FROM %s', r.privilege_type, r.column_name, r.table_name, role_sql);
  END LOOP;
END $$;

-- Remove table-level SELECT from authenticated users as well: a table grant would
-- override the intended lesson-column boundary. Re-grant all non-secret course
-- columns individually so course URLs are available only through the checked RPC.
REVOKE SELECT ON TABLE public.courses FROM authenticated;

GRANT SELECT (
  id, user_id, title, description, price, thumbnail_url, enrollment_count,
  status, created_at, updated_at, average_rating, review_count, duration_hours,
  level, curriculum, prerequisites, learning_objectives, target_audience,
  certificate_included, language, subtitle_languages, materials_included,
  instructor_name, instructor_bio, instructor_credentials, course_category,
  lifetime_access, money_back_guarantee, is_demo, moderation_status, moderated_at, moderation_note
) ON TABLE public.courses TO authenticated;

-- Anonymous discovery is restricted to the fields used by the public product pages.
GRANT SELECT (id,title,description,price,thumbnail_url,enrollment_count,status,created_at,average_rating,review_count,duration_hours,level,course_category,instructor_name,is_demo,moderation_status)
ON TABLE public.courses TO anon;

-- Lesson URLs are returned only to the course owner, an enrolled learner, or an admin.
CREATE OR REPLACE FUNCTION public.get_course_lessons(p_course_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = 'off'
AS $function$
  SELECT c.course_urls
  FROM public.courses c
  WHERE c.id = p_course_id
    AND auth.uid() IS NOT NULL
    AND (
      c.user_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.course_enrollments e
        WHERE e.course_id = c.id
          AND e.student_id = auth.uid()
          AND e.escrow_status <> 'refunded'
      )
      OR public.is_admin_user()
    );
$function$;
REVOKE ALL ON FUNCTION public.get_course_lessons(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_course_lessons(uuid) TO authenticated;

-- Course section video URLs are also paid content: remove the public policy and
-- allow only authenticated owners and enrolled students to read them.
DROP POLICY IF EXISTS "Course sections are viewable by all" ON public.course_sections;
CREATE POLICY "Enrolled students and course owners can view sections"
ON public.course_sections FOR SELECT TO authenticated
USING (
  public.is_course_owner(course_id)
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_sections.course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
  OR public.is_admin_user()
);

-- Public class cards may show descriptive and scheduling fields, never room codes,
-- expert passwords, recordings, or participant records.
GRANT SELECT (id,expert_id,title,description,class_type,status,scheduled_start,scheduled_end,actual_start,actual_end,duration_minutes,max_participants,current_participants,is_free,price,category,thumbnail_url,created_at,updated_at)
ON TABLE public.expert_classes TO anon;

-- No anonymous access is granted to course_sections, course_enrollments,
-- course_progress, or class_participants. Authenticated workflows keep their
-- pre-existing grants and remain governed by their RLS policies.

-- Direct course_urls access is intentionally unavailable; use get_course_lessons().
REVOKE SELECT (course_urls) ON TABLE public.courses FROM PUBLIC, anon, authenticated;
