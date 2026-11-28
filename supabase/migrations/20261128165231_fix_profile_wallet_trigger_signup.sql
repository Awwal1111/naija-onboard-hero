-- Keep the profile-created wallet fallback in sync with the auth-user wallet trigger.
-- This migration fixes the live database function applied as version 20261128165231.
CREATE OR REPLACE FUNCTION public.handle_profile_wallet_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.user_wallets (user_id, balance, escrow_hold)
  VALUES (NEW.user_id, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$function$;
