-- Secure course lesson delivery with a 30% public preview.
-- Full lesson URLs are moved out of the broadly readable courses.course_urls array.
CREATE TABLE IF NOT EXISTS public.course_lesson_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  lesson_index integer NOT NULL CHECK (lesson_index >= 0),
  lesson_data jsonb NOT NULL,
  is_preview boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, lesson_index)
);

CREATE INDEX IF NOT EXISTS course_lesson_content_course_idx
  ON public.course_lesson_content(course_id, lesson_index);

ALTER TABLE public.course_lesson_content ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read course preview lessons" ON public.course_lesson_content;
CREATE POLICY "Public can read course preview lessons"
ON public.course_lesson_content FOR SELECT TO anon, authenticated
USING (
  (is_preview AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_id
      AND c.status = 'active'::public.course_status
      AND c.moderation_status = 'approved'
  ))
  OR EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_id AND c.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_lesson_content.course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
  OR public.has_admin_access()
);

DROP POLICY IF EXISTS "Course owners can add lesson content" ON public.course_lesson_content;
CREATE POLICY "Course owners can add lesson content"
ON public.course_lesson_content FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = course_id AND c.user_id = auth.uid()
));

DROP POLICY IF EXISTS "Course owners can update lesson content" ON public.course_lesson_content;
CREATE POLICY "Course owners can update lesson content"
ON public.course_lesson_content FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = course_id AND c.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = course_id AND c.user_id = auth.uid()
));

DROP POLICY IF EXISTS "Course owners can delete lesson content" ON public.course_lesson_content;
CREATE POLICY "Course owners can delete lesson content"
ON public.course_lesson_content FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = course_id AND c.user_id = auth.uid()
));

-- Backfill existing lessons before replacing the public array with its preview.
WITH expanded AS (
  SELECT
    c.id AS course_id,
    item.lesson_data,
    item.lesson_index,
    count(*) OVER (PARTITION BY c.id) AS total_lessons
  FROM public.courses c
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(c.course_urls) = 'array'
      THEN c.course_urls ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS item(lesson_data, lesson_index)
)
INSERT INTO public.course_lesson_content(course_id, lesson_index, lesson_data, is_preview)
SELECT
  course_id,
  lesson_index::integer - 1,
  lesson_data,
  total_lessons > 1
    AND lesson_index <= GREATEST(1, CEIL(total_lessons * 0.30)::integer)
FROM expanded
ON CONFLICT (course_id, lesson_index) DO NOTHING;

UPDATE public.courses c
SET course_urls = COALESCE((
  SELECT jsonb_agg(l.lesson_data ORDER BY l.lesson_index)
  FROM public.course_lesson_content l
  WHERE l.course_id = c.id AND l.is_preview
), '[{"title":"Preview available after enrollment","preview_unavailable":true}]'::jsonb)
WHERE EXISTS (
  SELECT 1 FROM public.course_lesson_content l WHERE l.course_id = c.id
);


-- Newly created tables receive explicit API grants; RLS remains the authority.
GRANT SELECT ON public.course_lesson_content TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.course_lesson_content TO authenticated;

-- Legacy classroom tables also contained public read policies for paid lesson
-- URLs and assessment material. Restrict them to the instructor, enrolled
-- students with non-refunded access, and administrators.
DROP POLICY IF EXISTS "Course sections are viewable by all" ON public.course_sections;
CREATE POLICY "Authorized users can read course sections"
ON public.course_sections FOR SELECT TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_sections.course_id
      AND (c.user_id = auth.uid() OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_sections.course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

DROP POLICY IF EXISTS "Section quizzes are viewable by all" ON public.section_quizzes;
CREATE POLICY "Authorized users can read section quizzes"
ON public.section_quizzes FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.course_sections s
    JOIN public.courses c ON c.id = s.course_id
    WHERE s.id = section_quizzes.section_id
      AND (c.user_id = auth.uid() OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1
    FROM public.course_sections s
    JOIN public.course_enrollments e ON e.course_id = s.course_id
    WHERE s.id = section_quizzes.section_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

DROP POLICY IF EXISTS "Quiz questions viewable by enrolled users" ON public.quiz_questions;
CREATE POLICY "Authorized users can read quiz questions"
ON public.quiz_questions FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.section_quizzes q
    JOIN public.course_sections s ON s.id = q.section_id
    JOIN public.courses c ON c.id = s.course_id
    WHERE q.id = quiz_questions.quiz_id
      AND (c.user_id = auth.uid() OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1
    FROM public.section_quizzes q
    JOIN public.course_sections s ON s.id = q.section_id
    JOIN public.course_enrollments e ON e.course_id = s.course_id
    WHERE q.id = quiz_questions.quiz_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

DROP POLICY IF EXISTS "Final exams viewable by all" ON public.course_final_exams;
CREATE POLICY "Authorized users can read course final exams"
ON public.course_final_exams FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_final_exams.course_id
      AND (c.user_id = auth.uid() OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_final_exams.course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

DROP POLICY IF EXISTS "Exam questions viewable by enrolled users" ON public.final_exam_questions;
CREATE POLICY "Authorized users can read final exam questions"
ON public.final_exam_questions FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.course_final_exams x
    JOIN public.courses c ON c.id = x.course_id
    WHERE x.id = final_exam_questions.exam_id
      AND (c.user_id = auth.uid() OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1
    FROM public.course_final_exams x
    JOIN public.course_enrollments e ON e.course_id = x.course_id
    WHERE x.id = final_exam_questions.exam_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

DROP POLICY IF EXISTS "Practical tasks viewable by all" ON public.course_practical_tasks;
CREATE POLICY "Authorized users can read course practical tasks"
ON public.course_practical_tasks FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_practical_tasks.course_id
      AND (c.user_id = auth.uid() OR public.has_admin_access())
  )
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_practical_tasks.course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

-- Keep review eligibility tied to a non-refunded enrollment.
DROP POLICY IF EXISTS "Enrolled students can create reviews" ON public.course_reviews;
CREATE POLICY "Enrolled students can create reviews"
ON public.course_reviews FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = student_id
  AND EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = course_reviews.course_id
      AND e.student_id = auth.uid()
      AND e.escrow_status <> 'refunded'
  )
);

-- Reconcile legacy display totals with actual review rows; the existing trigger
-- continues to maintain these values for future review changes.
UPDATE public.courses c
SET
  average_rating = COALESCE((
    SELECT round(avg(r.rating)::numeric, 2)
    FROM public.course_reviews r WHERE r.course_id = c.id
  ), 0),
  review_count = (
    SELECT count(*)::integer
    FROM public.course_reviews r WHERE r.course_id = c.id
  );


-- The preview percentage must be calculated on the server, not trusted from
-- the browser. Remove direct seller writes and expose one validated RPC.
DROP POLICY IF EXISTS "Course owners can add lesson content" ON public.course_lesson_content;
DROP POLICY IF EXISTS "Course owners can update lesson content" ON public.course_lesson_content;
DROP POLICY IF EXISTS "Course owners can delete lesson content" ON public.course_lesson_content;
REVOKE INSERT, UPDATE, DELETE ON public.course_lesson_content FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_course_lessons(
  p_course_id uuid,
  p_lessons jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner uuid;
  v_total integer;
  v_preview_count integer;
  v_public_preview jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_lessons IS NULL OR jsonb_typeof(p_lessons) <> 'array' THEN
    RAISE EXCEPTION 'Lessons must be supplied as an array';
  END IF;

  v_total := jsonb_array_length(p_lessons);
  IF v_total < 1 OR v_total > 100 THEN
    RAISE EXCEPTION 'A course must contain between 1 and 100 lessons';
  END IF;

  SELECT c.user_id INTO v_owner
  FROM public.courses c
  WHERE c.id = p_course_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found';
  END IF;

  IF v_owner <> auth.uid() AND NOT public.has_admin_access() THEN
    RAISE EXCEPTION 'Only the course owner can add lessons';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.course_lesson_content l
    WHERE l.course_id = p_course_id
  ) THEN
    RAISE EXCEPTION 'Course lessons have already been saved';
  END IF;

  -- One lesson cannot be split into a meaningful 30% preview, so it stays locked.
  v_preview_count := CASE
    WHEN v_total > 1 THEN GREATEST(1, CEIL(v_total * 0.30)::integer)
    ELSE 0
  END;

  INSERT INTO public.course_lesson_content(
    course_id, lesson_index, lesson_data, is_preview
  )
  SELECT
    p_course_id,
    item.ordinality::integer - 1,
    item.lesson_data,
    item.ordinality <= v_preview_count
  FROM jsonb_array_elements(p_lessons) WITH ORDINALITY AS item(lesson_data, ordinality);

  IF v_preview_count > 0 THEN
    SELECT jsonb_agg(l.lesson_data ORDER BY l.lesson_index)
    INTO v_public_preview
    FROM public.course_lesson_content l
    WHERE l.course_id = p_course_id AND l.is_preview;
  ELSE
    v_public_preview := '[{"title":"Preview available after enrollment","preview_unavailable":true}]'::jsonb;
  END IF;

  UPDATE public.courses
  SET
    course_urls = COALESCE(v_public_preview, '[]'::jsonb),
    status = 'active'::public.course_status
  WHERE id = p_course_id;

  RETURN jsonb_build_object(
    'course_id', p_course_id,
    'lesson_count', v_total,
    'preview_count', v_preview_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_course_lessons(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_course_lessons(uuid, jsonb) TO authenticated;

-- Prevent direct course-row writes from putting the full paid lesson list back
-- into the publicly readable course_urls column.
CREATE OR REPLACE FUNCTION public.guard_course_public_preview()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expected jsonb;
  v_has_lessons boolean;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.user_id = auth.uid()
     AND NOT public.has_admin_access() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.course_urls := '[]'::jsonb;
    ELSIF NEW.course_urls IS DISTINCT FROM OLD.course_urls THEN
      SELECT EXISTS (
        SELECT 1 FROM public.course_lesson_content l
        WHERE l.course_id = NEW.id
      ) INTO v_has_lessons;

      SELECT COALESCE(jsonb_agg(l.lesson_data ORDER BY l.lesson_index), '[]'::jsonb)
      INTO v_expected
      FROM public.course_lesson_content l
      WHERE l.course_id = NEW.id AND l.is_preview;

      IF v_has_lessons AND v_expected = '[]'::jsonb THEN
        v_expected := '[{"title":"Preview available after enrollment","preview_unavailable":true}]'::jsonb;
      END IF;

      IF NEW.course_urls IS DISTINCT FROM COALESCE(v_expected, '[]'::jsonb) THEN
        RAISE EXCEPTION 'Course lesson URLs must be saved through the secure lesson workflow';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_course_public_preview_trigger ON public.courses;
CREATE TRIGGER guard_course_public_preview_trigger
BEFORE INSERT OR UPDATE OF course_urls ON public.courses
FOR EACH ROW EXECUTE FUNCTION public.guard_course_public_preview();
