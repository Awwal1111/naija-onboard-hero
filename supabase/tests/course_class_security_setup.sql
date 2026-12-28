-- Minimal Supabase-compatible schema for the public course / Expert Class
-- access migration. The production migration chain creates these tables earlier;
-- this fixture isolates the new access-control migration in disposable PostgreSQL.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.courses (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  price numeric,
  course_urls jsonb,
  thumbnail_url text,
  enrollment_count integer DEFAULT 0,
  status text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  average_rating numeric DEFAULT 0,
  review_count integer DEFAULT 0,
  duration_hours integer,
  level text,
  instructor_name text,
  course_category text,
  is_demo boolean DEFAULT false,
  moderation_status text
);

CREATE TABLE public.course_lesson_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  lesson_index integer NOT NULL,
  lesson_data jsonb NOT NULL,
  is_preview boolean NOT NULL DEFAULT false
);

CREATE TABLE public.course_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  title text,
  video_url text
);

CREATE TABLE public.course_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  student_id uuid NOT NULL,
  escrow_status text
);

CREATE TABLE public.course_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  student_id uuid NOT NULL,
  progress_percentage integer DEFAULT 0
);

CREATE TABLE public.expert_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expert_id uuid NOT NULL,
  title text,
  description text,
  class_type text,
  status text,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  actual_start timestamptz,
  actual_end timestamptz,
  duration_minutes integer,
  max_participants integer,
  current_participants integer,
  is_free boolean,
  price numeric,
  room_code text,
  expert_pass text,
  category text,
  thumbnail_url text,
  recording_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE public.class_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.expert_classes(id),
  user_id uuid NOT NULL,
  amount_paid numeric
);

CREATE OR REPLACE FUNCTION public.has_admin_access()
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT COALESCE(current_setting('app.test_admin', true), 'false') = 'true' $$;

CREATE OR REPLACE FUNCTION public.is_course_owner(p_course_id uuid)
RETURNS boolean LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = p_course_id AND c.user_id = auth.uid()
  )
$$;

CREATE OR REPLACE FUNCTION public.is_course_enrolled(p_course_id uuid)
RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT EXISTS (SELECT 1 FROM public.course_enrollments e WHERE e.course_id = p_course_id AND e.student_id = auth.uid()) $$;

CREATE OR REPLACE FUNCTION public.is_enrolled_in_course(p_course_id uuid, p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
AS $$ SELECT EXISTS (SELECT 1 FROM public.course_enrollments e WHERE e.course_id = p_course_id AND e.student_id = p_user_id) $$;

CREATE OR REPLACE FUNCTION public.moderate_course(p_course_id uuid, p_status text, p_note text)
RETURNS void LANGUAGE plpgsql
AS $$ BEGIN RETURN; END $$;

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_lesson_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expert_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_participants ENABLE ROW LEVEL SECURITY;

-- Seed the overly broad legacy browser grants that this migration must remove.
GRANT ALL PRIVILEGES ON TABLE
  public.courses, public.course_lesson_content, public.course_sections,
  public.course_enrollments, public.course_progress, public.class_participants
TO anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.expert_classes TO anon;
GRANT INSERT, UPDATE, DELETE ON TABLE public.expert_classes TO authenticated;
GRANT SELECT (room_code, expert_pass, recording_url) ON TABLE public.expert_classes TO authenticated;

-- Legacy permissive policies that must be narrowed by the migration.
CREATE POLICY "Course sections are viewable by all"
ON public.course_sections FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "Course owners can manage sections"
ON public.course_sections FOR ALL TO authenticated
USING (public.is_course_owner(course_id))
WITH CHECK (public.is_course_owner(course_id));

CREATE POLICY "Users can view their own enrollments"
ON public.course_enrollments FOR SELECT TO PUBLIC USING (auth.uid() = student_id);
CREATE POLICY "Course owners can view enrollments"
ON public.course_enrollments FOR SELECT TO authenticated
USING (public.is_course_owner(course_id));
CREATE POLICY "Users can enroll in courses"
ON public.course_enrollments FOR INSERT TO PUBLIC WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students can view their progress"
ON public.course_progress FOR SELECT TO PUBLIC USING (auth.uid() = student_id);
CREATE POLICY "Course creators can view student progress"
ON public.course_progress FOR SELECT TO authenticated
USING (public.is_course_owner(course_id));
CREATE POLICY "Students can update their progress"
ON public.course_progress FOR UPDATE TO PUBLIC
USING (auth.uid() = student_id);

CREATE POLICY "Users can view participants in classes they joined"
ON public.class_participants FOR SELECT TO PUBLIC USING (auth.uid() = user_id);
CREATE POLICY "Users can update their participation"
ON public.class_participants FOR UPDATE TO PUBLIC USING (auth.uid() = user_id);

CREATE POLICY "Anyone can view scheduled live or ended classes"
ON public.expert_classes FOR SELECT TO PUBLIC
USING (status = ANY (ARRAY['scheduled', 'live', 'ended']));
