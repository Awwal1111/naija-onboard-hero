-- Additive identity review workflow. Existing verification rows and flags are preserved.
CREATE TABLE IF NOT EXISTS public.identity_verification_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id uuid NOT NULL REFERENCES public.identity_verifications(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  reviewer_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.identity_verification_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view identity review audit" ON public.identity_verification_reviews;
CREATE POLICY "Admins can view identity review audit"
  ON public.identity_verification_reviews FOR SELECT
  USING (public.is_admin_user());

REVOKE ALL ON public.identity_verification_reviews FROM anon, authenticated;
GRANT SELECT ON public.identity_verification_reviews TO authenticated;

CREATE INDEX IF NOT EXISTS idx_identity_reviews_verification_created
  ON public.identity_verification_reviews (verification_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.admin_review_identity_verification(
  p_verification_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_status text;
  v_reviewer uuid := auth.uid();
BEGIN
  IF v_reviewer IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  IF p_verification_id IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid review decision');
  END IF;

  SELECT user_id, status INTO v_user_id, v_status
  FROM public.identity_verifications
  WHERE id = p_verification_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Verification submission not found');
  END IF;
  IF v_status <> 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This submission is no longer awaiting review');
  END IF;
  IF p_decision = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'A rejection reason is required');
  END IF;

  UPDATE public.identity_verifications
  SET status = CASE WHEN p_decision = 'approved' THEN 'verified' ELSE 'rejected' END,
      rejection_reason = CASE WHEN p_decision = 'rejected' THEN left(btrim(p_reason), 1000) ELSE NULL END,
      verified_at = CASE WHEN p_decision = 'approved' THEN now() ELSE NULL END,
      updated_at = now()
  WHERE id = p_verification_id;

  -- Identity document approval is deliberately separate from face/liveness verification.
  UPDATE public.profiles
  SET identity_verified = (p_decision = 'approved'),
      identity_verified_at = CASE WHEN p_decision = 'approved' THEN now() ELSE NULL END,
      verification_reviewed_at = now(),
      verification_reviewed_by = v_reviewer,
      verification_status = CASE WHEN p_decision = 'approved' THEN 'verified' ELSE 'unverified' END,
      updated_at = now()
  WHERE user_id = v_user_id;

  INSERT INTO public.identity_verification_reviews
    (verification_id, user_id, reviewer_id, decision, reason)
  VALUES
    (p_verification_id, v_user_id, v_reviewer, p_decision,
     CASE WHEN p_decision = 'rejected' THEN left(btrim(p_reason), 1000) ELSE NULL END);

  RETURN jsonb_build_object('success', true, 'user_id', v_user_id, 'decision', p_decision);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_identity_verification(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_identity_verification(uuid, text, text) TO authenticated;
