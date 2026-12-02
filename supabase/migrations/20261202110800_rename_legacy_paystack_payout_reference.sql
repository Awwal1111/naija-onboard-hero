ALTER TABLE public.payouts
  RENAME COLUMN paystack_transfer_ref TO provider_reference;

ALTER TABLE public.payouts
  RENAME CONSTRAINT payouts_paystack_transfer_ref_key TO payouts_provider_reference_key;

DO $$
DECLARE v_definition text;
BEGIN
  v_definition := replace(
    pg_get_functiondef('public.admin_claim_payout_approval(uuid,uuid)'::regprocedure),
    'paystack_transfer_ref',
    'provider_reference'
  );
  EXECUTE v_definition;

  v_definition := replace(
    pg_get_functiondef('public.admin_finalize_payout_approval(uuid,uuid)'::regprocedure),
    'paystack_transfer_ref',
    'provider_reference'
  );
  EXECUTE v_definition;

  v_definition := replace(
    pg_get_functiondef('public.admin_reject_payout_atomic(uuid,uuid,text)'::regprocedure),
    'paystack_transfer_ref',
    'provider_reference'
  );
  EXECUTE v_definition;

  v_definition := replace(
    pg_get_functiondef('public.create_payout_request(numeric,text,jsonb,uuid)'::regprocedure),
    'paystack_transfer_ref',
    'provider_reference'
  );
  EXECUTE v_definition;
END;
$$;
