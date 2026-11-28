-- Make daily sign-in rewards authoritative and atomic on the database.
-- A user cannot choose the reward, streak, date, or target wallet from the browser.

CREATE OR REPLACE FUNCTION public.claim_daily_signin()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_last_date date;
  v_streak integer;
  v_reward numeric;
  v_existing public.daily_signins%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success',false,'error','Authentication required');
  END IF;

  -- Serialize all claims for this account. The profile row is the lock.
  SELECT current_streak,last_signin_date
    INTO v_streak,v_last_date
  FROM public.profiles
  WHERE user_id=v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success',false,'error','Profile not found');
  END IF;

  SELECT * INTO v_existing
  FROM public.daily_signins
  WHERE user_id=v_user AND signin_date=v_today;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success',true,'already_claimed',true,
      'streak',COALESCE(v_existing.streak_count,1),
      'reward',v_existing.reward_amount
    );
  END IF;

  IF v_last_date=v_today-1 THEN
    v_streak:=COALESCE(v_streak,0)+1;
    IF v_streak>7 THEN v_streak:=1; END IF;
  ELSE
    v_streak:=1;
  END IF;

  v_reward:=v_streak*5;

  INSERT INTO public.daily_signins(
    user_id,signin_date,reward_amount,streak_count,streak_bonus
  ) VALUES (
    v_user,v_today,v_reward,v_streak,GREATEST(v_reward-5,0)
  );

  UPDATE public.profiles
  SET wallet_balance=COALESCE(wallet_balance,0)+v_reward,
      balance_non_withdrawable=COALESCE(balance_non_withdrawable,0)+v_reward,
      current_streak=v_streak,
      last_signin_date=v_today,
      updated_at=now()
  WHERE user_id=v_user;

  INSERT INTO public.wallet_transactions(
    user_id,currency,kind,amount,status,reference,metadata
  ) VALUES (
    v_user,'NC','daily_signin_reward',v_reward,'completed',
    'daily_signin:'||v_user::text||':'||v_today::text,
    jsonb_build_object('signin_date',v_today,'streak_count',v_streak)
  );

  RETURN jsonb_build_object(
    'success',true,'already_claimed',false,
    'streak',v_streak,'reward',v_reward
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_daily_signin() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_signin() TO authenticated;

-- The browser may read its own sign-in history, but it cannot manufacture
-- reward rows. Only the SECURITY DEFINER claim function inserts them.
DROP POLICY IF EXISTS "Users can create their own daily signins"
  ON public.daily_signins;
REVOKE INSERT,UPDATE,DELETE ON public.daily_signins FROM anon,authenticated;
