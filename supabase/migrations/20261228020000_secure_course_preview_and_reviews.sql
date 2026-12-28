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
