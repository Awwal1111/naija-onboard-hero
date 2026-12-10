-- Security containment for unauthorized Mini App approvals and recursive RLS.
-- Account restrictions are restored without replacing the hardened transfer_funds RPC.
-- Hunt10 App and Hunt10 Old App were quarantined separately in the affected production project.

-- Mini App developers may only create/update their own pending, unapproved external apps.
DROP POLICY IF EXISTS "Developers can submit mini apps" ON public.mini_apps;
DROP POLICY IF EXISTS "Developers can submit pending mini apps" ON public.mini_apps;
CREATE POLICY "Developers can submit pending mini apps"
ON public.mini_apps FOR INSERT TO authenticated
WITH CHECK (
  developer_id = (select auth.uid())
  AND status = 'pending'
  AND approved_at IS NULL
  AND approved_by IS NULL
  AND COALESCE(is_internal, false) = false
  AND COALESCE(is_featured, false) = false
  AND COALESCE(total_earnings, 0) = 0
  AND COALESCE(install_count, 0) = 0
  AND COALESCE(rating, 0) = 0
  AND COALESCE(review_count, 0) = 0
  AND COALESCE(commission_rate, 0.10) = 0.10
  AND webhook_url IS NULL
  AND webhook_secret IS NULL
  AND app_url LIKE 'https://%'
);

DROP POLICY IF EXISTS "Developers can update own apps" ON public.mini_apps;
DROP POLICY IF EXISTS "Developers can update own pending mini apps" ON public.mini_apps;
CREATE POLICY "Developers can update own pending mini apps"
ON public.mini_apps FOR UPDATE TO authenticated
USING (developer_id = (select auth.uid()) AND status = 'pending')
WITH CHECK (
  developer_id = (select auth.uid())
  AND status = 'pending'
  AND approved_at IS NULL
  AND approved_by IS NULL
  AND COALESCE(is_internal, false) = false
  AND COALESCE(is_featured, false) = false
  AND COALESCE(total_earnings, 0) = 0
  AND COALESCE(commission_rate, 0.10) = 0.10
  AND webhook_url IS NULL
  AND webhook_secret IS NULL
  AND app_url LIKE 'https://%'
);

-- Remove circular RLS lookups between courses and enrollments.
CREATE OR REPLACE FUNCTION public.is_course_owner(p_course_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public SET row_security = off
AS $$
  SELECT EXISTS (SELECT 1 FROM public.courses c
    WHERE c.id = p_course_id AND c.user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_course_enrolled(p_course_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public SET row_security = off
AS $$
  SELECT EXISTS (SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = p_course_id AND e.student_id = auth.uid());
$$;

GRANT EXECUTE ON FUNCTION public.is_course_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_course_enrolled(uuid) TO authenticated;

DROP POLICY IF EXISTS "Course owners can view enrollments" ON public.course_enrollments;
CREATE POLICY "Course owners can view enrollments"
ON public.course_enrollments FOR SELECT TO authenticated
USING (public.is_course_owner(course_id));

DROP POLICY IF EXISTS "Enrolled students can view their course" ON public.courses;
CREATE POLICY "Enrolled students can view their course"
ON public.courses FOR SELECT TO authenticated
USING (public.is_course_enrolled(id));

DROP POLICY IF EXISTS "Course creators can view student progress" ON public.course_progress;
CREATE POLICY "Course creators can view student progress"
ON public.course_progress FOR SELECT TO authenticated
USING (public.is_course_owner(course_id));

DROP POLICY IF EXISTS "Course owners can manage final exams" ON public.course_final_exams;
CREATE POLICY "Course owners can manage final exams"
ON public.course_final_exams FOR ALL TO authenticated
USING (public.is_course_owner(course_id))
WITH CHECK (public.is_course_owner(course_id));

DROP POLICY IF EXISTS "Course owners can manage practical tasks" ON public.course_practical_tasks;
CREATE POLICY "Course owners can manage practical tasks"
ON public.course_practical_tasks FOR ALL TO authenticated
USING (public.is_course_owner(course_id))
WITH CHECK (public.is_course_owner(course_id));

DROP POLICY IF EXISTS "Course owners can manage sections" ON public.course_sections;
CREATE POLICY "Course owners can manage sections"
ON public.course_sections FOR ALL TO authenticated
USING (public.is_course_owner(course_id))
WITH CHECK (public.is_course_owner(course_id));

DROP POLICY IF EXISTS "Enrolled students can create reviews" ON public.course_reviews;
CREATE POLICY "Enrolled students can create reviews"
ON public.course_reviews FOR INSERT TO authenticated
WITH CHECK (auth.uid() = student_id AND public.is_course_enrolled(course_id));

-- Avoid recursive membership checks in workroom policies.
CREATE OR REPLACE FUNCTION public.is_workroom_member(p_workroom_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public SET row_security = off
AS $$
  SELECT EXISTS (SELECT 1 FROM public.workroom_members wm
    WHERE wm.workroom_id = p_workroom_id AND wm.user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_workroom_owner(p_workroom_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public SET row_security = off
AS $$
  SELECT EXISTS (SELECT 1 FROM public.workrooms w
    WHERE w.id = p_workroom_id AND w.owner_id = auth.uid());
$$;

GRANT EXECUTE ON FUNCTION public.is_workroom_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workroom_owner(uuid) TO authenticated;

DROP POLICY IF EXISTS "Members view membership rows of their workrooms" ON public.workroom_members;
CREATE POLICY "Members view membership rows of their workrooms"
ON public.workroom_members FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_workroom_owner(workroom_id)
  OR public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Owners manage workroom members" ON public.workroom_members;
CREATE POLICY "Owners manage workroom members"
ON public.workroom_members FOR ALL TO authenticated
USING (public.is_workroom_owner(workroom_id))
WITH CHECK (public.is_workroom_owner(workroom_id));

DROP POLICY IF EXISTS "Members view their workrooms" ON public.workrooms;
CREATE POLICY "Members view their workrooms"
ON public.workrooms FOR SELECT TO authenticated
USING (public.is_workroom_member(id));

DROP POLICY IF EXISTS "Workroom members can create activities" ON public.workroom_activities;
CREATE POLICY "Workroom members can create activities"
ON public.workroom_activities FOR INSERT TO authenticated
WITH CHECK (public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Workroom members can view activities" ON public.workroom_activities;
CREATE POLICY "Workroom members can view activities"
ON public.workroom_activities FOR SELECT TO authenticated
USING (public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Members view comments" ON public.workroom_comments;
CREATE POLICY "Members view comments"
ON public.workroom_comments FOR SELECT TO authenticated
USING (public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Members view files" ON public.workroom_files;
CREATE POLICY "Members view files"
ON public.workroom_files FOR SELECT TO authenticated
USING (public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Members create tasks" ON public.workroom_tasks;
CREATE POLICY "Members create tasks"
ON public.workroom_tasks FOR INSERT TO authenticated
WITH CHECK (public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Members update tasks" ON public.workroom_tasks;
CREATE POLICY "Members update tasks"
ON public.workroom_tasks FOR UPDATE TO authenticated
USING (public.is_workroom_member(workroom_id))
WITH CHECK (public.is_workroom_member(workroom_id));

DROP POLICY IF EXISTS "Members view tasks" ON public.workroom_tasks;
CREATE POLICY "Members view tasks"
ON public.workroom_tasks FOR SELECT TO authenticated
USING (public.is_workroom_member(workroom_id));

-- Restore the reversible account restriction data/API expected by the admin UI.
CREATE TABLE IF NOT EXISTS public.account_restrictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 1000),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  lifted_by uuid REFERENCES auth.users(id),
  lifted_at timestamptz,
  lift_reason text
);
CREATE INDEX IF NOT EXISTS account_restrictions_user_active_idx
  ON public.account_restrictions(user_id, expires_at) WHERE lifted_at IS NULL;
ALTER TABLE public.account_restrictions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view account restrictions" ON public.account_restrictions;
CREATE POLICY "Admins can view account restrictions"
ON public.account_restrictions FOR SELECT TO authenticated
USING (public.get_user_admin_role() IN ('admin','super_admin'));

CREATE OR REPLACE FUNCTION public.is_account_restricted(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.account_restrictions r
    WHERE r.user_id = p_user_id AND r.lifted_at IS NULL
      AND (r.expires_at IS NULL OR r.expires_at > now()));
$$;
REVOKE ALL ON FUNCTION public.is_account_restricted(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_account_restricted(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_account_restriction(
  p_user_id uuid, p_reason text, p_lift boolean DEFAULT false, p_lift_reason text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.get_user_admin_role() NOT IN ('admin','super_admin') THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_user_id = auth.uid()
     OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'A valid target account is required';
  END IF;
  IF p_lift THEN
    UPDATE public.account_restrictions
    SET lifted_by = auth.uid(), lifted_at = now(),
        lift_reason = NULLIF(trim(p_lift_reason), '')
    WHERE user_id = p_user_id AND lifted_at IS NULL
      AND (expires_at IS NULL OR expires_at > now());
    RETURN jsonb_build_object('success', true, 'action', 'unbanned');
  END IF;
  IF NULLIF(trim(p_reason), '') IS NULL OR length(trim(p_reason)) < 3
     OR length(trim(p_reason)) > 1000 THEN
    RAISE EXCEPTION 'A ban reason between 3 and 1000 characters is required';
  END IF;
  IF public.is_account_restricted(p_user_id) THEN
    RETURN jsonb_build_object('success', true, 'action', 'already_banned');
  END IF;
  INSERT INTO public.account_restrictions(user_id, reason, created_by)
  VALUES (p_user_id, trim(p_reason), auth.uid());
  RETURN jsonb_build_object('success', true, 'action', 'banned');
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_account_restriction(uuid,text,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_account_restriction(uuid,text,boolean,text) TO authenticated;
