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

-- Anonymous discovery is restricted to course metadata. Lesson URLs remain private.
GRANT SELECT (id,title,description,price,thumbnail_url,enrollment_count,status,created_at,average_rating,review_count,duration_hours,level,course_category,instructor_name,is_demo)
ON TABLE public.courses TO anon;

-- Public class cards may show descriptive and scheduling fields, never room codes,
-- expert passwords, recordings, or participant records.
GRANT SELECT (id,expert_id,title,description,class_type,status,scheduled_start,scheduled_end,actual_start,actual_end,duration_minutes,max_participants,current_participants,is_free,price,category,thumbnail_url,created_at,updated_at)
ON TABLE public.expert_classes TO anon;

-- No anonymous access is granted to course_sections, course_enrollments,
-- course_progress, or class_participants. Authenticated workflows keep their
-- pre-existing grants and remain governed by their RLS policies.
