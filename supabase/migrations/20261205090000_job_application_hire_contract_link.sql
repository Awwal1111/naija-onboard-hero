-- Safely link job applications to the existing signed hire-contract escrow flow.
-- This migration does not alter wallet balances, NC debit logic, refunds, or settlement.

ALTER TABLE public.hire_contracts
  ADD COLUMN IF NOT EXISTS job_post_id uuid REFERENCES public.job_posts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS job_application_id uuid REFERENCES public.job_post_applications(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_hire_contracts_job_post_id
  ON public.hire_contracts(job_post_id) WHERE job_post_id IS NOT NULL;

-- Permit a fresh offer after an earlier offer was cancelled, while preventing
-- concurrent or repeated offers while one is awaiting signature or active.
DROP INDEX IF EXISTS public.idx_hire_contracts_job_application_unique;
CREATE UNIQUE INDEX idx_hire_contracts_job_application_unique
  ON public.hire_contracts(job_application_id)
  WHERE job_application_id IS NOT NULL
    AND status IN ('pending_expert_signature', 'pending_client_signature', 'active');

CREATE OR REPLACE FUNCTION private.validate_job_linked_hire_contract()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_job_owner uuid;
  v_applicant uuid;
  v_app_job uuid;
BEGIN
  IF NEW.job_post_id IS NULL AND NEW.job_application_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL OR auth.uid() <> NEW.client_id THEN
    RAISE EXCEPTION 'Only the authenticated job owner can create a hire offer';
  END IF;

  IF NEW.job_post_id IS NULL OR NEW.job_application_id IS NULL THEN
    RAISE EXCEPTION 'Both job post and application are required for a job-linked hire';
  END IF;

  SELECT jp.user_id INTO v_job_owner
  FROM public.job_posts jp
  WHERE jp.id = NEW.job_post_id;

  IF v_job_owner IS NULL OR v_job_owner <> NEW.client_id THEN
    RAISE EXCEPTION 'Only the job owner can create a hire offer for this job';
  END IF;

  SELECT ja.applicant_id, ja.job_post_id
  INTO v_applicant, v_app_job
  FROM public.job_post_applications ja
  WHERE ja.id = NEW.job_application_id;

  IF v_applicant IS NULL OR v_app_job <> NEW.job_post_id OR v_applicant <> NEW.expert_id THEN
    RAISE EXCEPTION 'The selected application does not belong to this job and expert';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.sync_hired_job_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'active'
     AND OLD.status IS DISTINCT FROM NEW.status
     AND NEW.job_application_id IS NOT NULL
     AND COALESCE(NEW.escrow_held, 0) > 0 THEN
    IF auth.uid() IS NULL OR auth.uid() NOT IN (NEW.client_id, NEW.expert_id) THEN
      RAISE EXCEPTION 'Authenticated contract party required to activate linked hire';
    END IF;

    UPDATE public.job_post_applications
    SET status = 'hired'
    WHERE id = NEW.job_application_id
      AND job_post_id = NEW.job_post_id
      AND applicant_id = NEW.expert_id
      AND status IN ('pending', 'accepted', 'offer_sent');
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.mark_job_application_offer_sent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.job_application_id IS NOT NULL THEN
    IF auth.uid() IS NULL OR auth.uid() <> NEW.client_id THEN
      RAISE EXCEPTION 'Only the authenticated job owner can send a hire offer';
    END IF;

    UPDATE public.job_post_applications
    SET status = 'offer_sent'
    WHERE id = NEW.job_application_id
      AND job_post_id = NEW.job_post_id
      AND applicant_id = NEW.expert_id
      AND status IN ('pending', 'accepted');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_job_linked_hire_contract ON public.hire_contracts;
CREATE TRIGGER trg_validate_job_linked_hire_contract
BEFORE INSERT OR UPDATE OF job_post_id, job_application_id, client_id, expert_id
ON public.hire_contracts
FOR EACH ROW EXECUTE FUNCTION private.validate_job_linked_hire_contract();

DROP TRIGGER IF EXISTS trg_sync_hired_job_application ON public.hire_contracts;
CREATE TRIGGER trg_sync_hired_job_application
AFTER UPDATE OF status, escrow_held ON public.hire_contracts
FOR EACH ROW EXECUTE FUNCTION private.sync_hired_job_application();

DROP TRIGGER IF EXISTS trg_mark_job_application_offer_sent ON public.hire_contracts;
CREATE TRIGGER trg_mark_job_application_offer_sent
AFTER INSERT ON public.hire_contracts
FOR EACH ROW EXECUTE FUNCTION private.mark_job_application_offer_sent();

REVOKE ALL ON FUNCTION private.validate_job_linked_hire_contract() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.sync_hired_job_application() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.mark_job_application_offer_sent() FROM PUBLIC, anon, authenticated;
