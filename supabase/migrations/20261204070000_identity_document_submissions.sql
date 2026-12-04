-- Identity document submissions (Trust Engine, step 1)
-- ID front/back + live photo holding the ID + 3 liveness frames, reviewed by a human admin.
-- Nothing here approves anyone automatically. Photos are small (client-side resize, 1 MB cap)
-- and are deleted by the purge-identity-documents edge function after the retention window.

BEGIN;

CREATE TABLE IF NOT EXISTS public.identity_document_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'resubmit')),
  doc_type text NOT NULL CHECK (doc_type IN ('national_id', 'drivers_license', 'voters_card', 'passport')),
  challenge_code text NOT NULL,
  challenge_order text[] NOT NULL,
  challenge_expires_at timestamptz NOT NULL,
  front_path text,
  back_path text,
  holding_path text,
  frame_paths text[],
  consent_at timestamptz,
  submitted_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  review_reason text,
  purge_after timestamptz,
  files_deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_identity_doc_sub_user ON public.identity_document_submissions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_identity_doc_sub_status ON public.identity_document_submissions (status, created_at);
CREATE INDEX IF NOT EXISTS idx_identity_doc_sub_purge ON public.identity_document_submissions (purge_after) WHERE files_deleted_at IS NULL;

ALTER TABLE public.identity_document_submissions ENABLE ROW LEVEL SECURITY;

-- Clients can only READ. All writes go through the SECURITY DEFINER functions below.
REVOKE ALL ON public.identity_document_submissions FROM anon, authenticated;
GRANT SELECT ON public.identity_document_submissions TO authenticated;

DROP POLICY IF EXISTS "Users read own identity submissions" ON public.identity_document_submissions;
CREATE POLICY "Users read own identity submissions" ON public.identity_document_submissions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins read identity submissions" ON public.identity_document_submissions;
CREATE POLICY "Admins read identity submissions" ON public.identity_document_submissions
  FOR SELECT TO authenticated USING (public.has_admin_access());

-- Private bucket, JPEG only, 1 MB per file (keeps storage and egress cheap).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('identity-documents', 'identity-documents', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 1048576, allowed_mime_types = ARRAY['image/jpeg'];

DROP POLICY IF EXISTS "identity docs owner insert" ON storage.objects;
CREATE POLICY "identity docs owner insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'identity-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "identity docs owner update" ON storage.objects;
CREATE POLICY "identity docs owner update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'identity-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "identity docs owner or admin read" ON storage.objects;
CREATE POLICY "identity docs owner or admin read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'identity-documents'
         AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR public.has_admin_access()));

-- 1) Start: server issues the one-time code and the random frame order.
CREATE OR REPLACE FUNCTION public.start_identity_submission(p_doc_type text)
RETURNS TABLE (id uuid, challenge_code text, challenge_order text[], challenge_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
  v_order text[];
  v_row public.identity_document_submissions;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF p_doc_type NOT IN ('national_id', 'drivers_license', 'voters_card', 'passport') THEN
    RAISE EXCEPTION 'Unsupported document type';
  END IF;
  IF EXISTS (SELECT 1 FROM public.identity_document_submissions s WHERE s.user_id = v_uid AND s.status = 'pending') THEN
    RAISE EXCEPTION 'You already have a submission waiting for review';
  END IF;
  IF (SELECT count(*) FROM public.identity_document_submissions s
       WHERE s.user_id = v_uid AND s.created_at > now() - interval '24 hours') >= 5 THEN
    RAISE EXCEPTION 'Too many attempts today. Please try again tomorrow';
  END IF;

  v_code := lpad(((get_byte(extensions.gen_random_bytes(2), 0) * 256 + get_byte(extensions.gen_random_bytes(2), 1)) % 9000 + 1000)::text, 4, '0');
  SELECT array_agg(x ORDER BY extensions.gen_random_bytes(1)) INTO v_order FROM unnest(ARRAY['front', 'left', 'right']) AS x;

  INSERT INTO public.identity_document_submissions (user_id, doc_type, challenge_code, challenge_order, challenge_expires_at)
  VALUES (v_uid, p_doc_type, v_code, v_order, now() + interval '15 minutes')
  RETURNING * INTO v_row;

  RETURN QUERY SELECT v_row.id, v_row.challenge_code, v_row.challenge_order, v_row.challenge_expires_at;
END;
$$;

-- 2) Submit: checks the files really exist in the user's own folder and the code has not expired.
CREATE OR REPLACE FUNCTION public.submit_identity_submission(
  p_id uuid, p_front text, p_back text, p_holding text, p_frames text[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub public.identity_document_submissions;
  v_prefix text;
  v_paths text[];
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO v_sub FROM public.identity_document_submissions WHERE id = p_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found'; END IF;
  IF v_sub.status <> 'draft' THEN RAISE EXCEPTION 'This submission was already sent'; END IF;
  IF now() > v_sub.challenge_expires_at THEN RAISE EXCEPTION 'Your code expired. Please start again'; END IF;
  IF p_front IS NULL OR p_holding IS NULL OR coalesce(array_length(p_frames, 1), 0) <> 3 THEN
    RAISE EXCEPTION 'All photos are required';
  END IF;
  IF v_sub.doc_type <> 'passport' AND p_back IS NULL THEN RAISE EXCEPTION 'The back of the ID is required'; END IF;

  v_prefix := v_uid::text || '/' || p_id::text || '/';
  v_paths := ARRAY[p_front, p_holding] || p_frames || CASE WHEN p_back IS NULL THEN ARRAY[]::text[] ELSE ARRAY[p_back] END;
  IF EXISTS (SELECT 1 FROM unnest(v_paths) x WHERE left(x, length(v_prefix)) <> v_prefix) THEN
    RAISE EXCEPTION 'Invalid file path';
  END IF;
  IF (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = 'identity-documents' AND o.name = ANY (v_paths)) <> array_length(v_paths, 1) THEN
    RAISE EXCEPTION 'Some photos did not upload. Please try again';
  END IF;

  UPDATE public.identity_document_submissions
     SET status = 'pending', front_path = p_front, back_path = p_back, holding_path = p_holding,
         frame_paths = p_frames, consent_at = now(), submitted_at = now()
   WHERE id = p_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- 3) Admin decision. Human only; no automatic approvals.
CREATE OR REPLACE FUNCTION public.admin_review_identity_submission(p_id uuid, p_decision text, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_sub public.identity_document_submissions;
BEGIN
  IF NOT public.has_admin_access() THEN RAISE EXCEPTION 'Admin access required'; END IF;
  IF p_decision NOT IN ('approved', 'rejected', 'resubmit') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  IF p_decision <> 'approved' AND coalesce(btrim(p_reason), '') = '' THEN RAISE EXCEPTION 'A reason is required'; END IF;

  SELECT * INTO v_sub FROM public.identity_document_submissions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found'; END IF;
  IF v_sub.status <> 'pending' THEN RAISE EXCEPTION 'Only pending submissions can be reviewed'; END IF;

  UPDATE public.identity_document_submissions
     SET status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(),
         review_reason = CASE WHEN p_decision = 'approved' THEN NULL ELSE btrim(p_reason) END,
         purge_after = now() + CASE WHEN p_decision = 'approved' THEN interval '30 days' ELSE interval '7 days' END
   WHERE id = p_id;

  IF p_decision = 'approved' THEN
    UPDATE public.profiles SET identity_verified = true, identity_verified_at = now() WHERE user_id = v_sub.user_id;
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.start_identity_submission(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_identity_submission(uuid, text, text, text, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_review_identity_submission(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_identity_submission(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_identity_submission(uuid, text, text, text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_identity_submission(uuid, text, text) TO authenticated;

COMMIT;
