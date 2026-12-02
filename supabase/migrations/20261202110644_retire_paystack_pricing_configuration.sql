CREATE OR REPLACE FUNCTION public.calculate_nc_amount(
  amount_ngn numeric,
  payment_method character varying DEFAULT 'bank_transfer'::character varying
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
  spread_rate numeric;
BEGIN
  IF amount_ngn IS NULL OR amount_ngn < 0 THEN
    RAISE EXCEPTION 'Invalid deposit amount' USING ERRCODE = '22023';
  END IF;

  -- Paystack has been retired. Apply only the configured bank-transfer spread.
  spread_rate := COALESCE(
    public.get_system_setting('bank_transfer_spread_rate')::numeric,
    0.005
  );

  RETURN ROUND(amount_ngn * (1 - spread_rate), 2);
END;
$function$;

DELETE FROM public.system_settings WHERE key = 'paystack_spread_rate';
