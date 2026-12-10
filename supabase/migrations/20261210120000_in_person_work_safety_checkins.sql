-- Low-cost in-person work safety layer for signed hire contracts.
-- No background location tracking, phone collection, or emergency-service claim.

ALTER TABLE public.hire_contracts
  ADD COLUMN IF NOT EXISTS in_person_client_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS in_person_expert_confirmed_at timestamptz;

CREATE OR REPLACE FUNCTION public.confirm_contract_in_person(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_contract public.hire_contracts%rowtype;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_contract
  FROM public.hire_contracts
  WHERE id = p_contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Contract not found');
  END IF;
  IF v_contract.status <> 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Both parties must sign and activate the contract first');
  END IF;
  IF v_actor NOT IN (v_contract.client_id, v_contract.expert_id) THEN
    RAISE EXCEPTION 'Only contract parties can confirm in-person work' USING ERRCODE = '42501';
  END IF;

  IF v_actor = v_contract.client_id AND v_contract.in_person_client_confirmed_at IS NULL THEN
    UPDATE public.hire_contracts SET in_person_client_confirmed_at = now(), updated_at = now()
    WHERE id = p_contract_id;
  ELSIF v_actor = v_contract.expert_id AND v_contract.in_person_expert_confirmed_at IS NULL THEN
    UPDATE public.hire_contracts SET in_person_expert_confirmed_at = now(), updated_at = now()
    WHERE id = p_contract_id;
  ELSE
    RETURN jsonb_build_object('success', true, 'already_confirmed', true);
  END IF;

  INSERT INTO public.hire_contract_events(contract_id, actor_id, event_type, payload)
  VALUES (p_contract_id, v_actor, 'in_person_confirmed', jsonb_build_object('confirmed_at', now()));

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_contract_safety_checkin(
  p_contract_id uuid,
  p_checkin_type text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_contract public.hire_contracts%rowtype;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_checkin_type NOT IN ('start', 'safe', 'finished') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid check-in type');
  END IF;

  SELECT * INTO v_contract
  FROM public.hire_contracts
  WHERE id = p_contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Contract not found');
  END IF;
  IF v_contract.status <> 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only active contracts can use work check-ins');
  END IF;
  IF v_actor NOT IN (v_contract.client_id, v_contract.expert_id) THEN
    RAISE EXCEPTION 'Only contract parties can record check-ins' USING ERRCODE = '42501';
  END IF;
  IF v_contract.in_person_client_confirmed_at IS NULL
     OR v_contract.in_person_expert_confirmed_at IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Both parties must confirm this is in-person work first');
  END IF;

  INSERT INTO public.hire_contract_events(contract_id, actor_id, event_type, payload)
  VALUES (
    p_contract_id,
    v_actor,
    CASE p_checkin_type
      WHEN 'start' THEN 'safety_started'
      WHEN 'safe' THEN 'safety_checkin'
      ELSE 'safety_finished'
    END,
    jsonb_build_object('checkin_type', p_checkin_type, 'recorded_at', now())
  );

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_contract_in_person(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_contract_safety_checkin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_contract_in_person(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_contract_safety_checkin(uuid, text) TO authenticated;
