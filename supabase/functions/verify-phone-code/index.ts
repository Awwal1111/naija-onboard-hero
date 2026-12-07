import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getAuthenticatedUserId } from "../_shared/caller-auth.ts";
import {
  OTP_MAX_ATTEMPTS,
  hashOtp,
  isValidOtpFormat,
  isValidPhone,
  timingSafeEqual,
} from "../_shared/otp.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Only the signed-in user can verify their own number; body user_id is ignored.
    const userId = await getAuthenticatedUserId(supabase, req);
    if (!userId) {
      return json({ success: false, error: 'Authentication required' }, 401);
    }

    const { phone_number, code } = await req.json().catch(() => ({}));
    if (!isValidPhone(phone_number) || !isValidOtpFormat(code)) {
      return json({ success: false, error: 'Missing or invalid fields' }, 400);
    }

    const { data: storedCode, error: fetchError } = await supabase
      .from('phone_verification_codes')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (fetchError || !storedCode) {
      return json({ success: false, error: 'No verification code found. Please request a new one.' }, 404);
    }

    if (storedCode.verified) {
      return json({ success: false, error: 'Code already used. Please request a new one.' }, 400);
    }

    if (new Date(storedCode.expires_at) < new Date()) {
      return json({ success: false, error: 'Verification code expired. Please request a new one.' }, 400);
    }

    const attempts = Number(storedCode.attempts ?? 0);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      return json({ success: false, error: 'Too many attempts. Please request a new code.' }, 429);
    }

    // Count the attempt before checking the code. The compare-and-swap on the
    // current count means concurrent guesses cannot exceed the limit: each guess
    // has to win the update first. If this fails (for example the attempts
    // column is missing) we refuse rather than allow unlimited guessing.
    const { data: counted, error: countError } = await supabase
      .from('phone_verification_codes')
      .update({ attempts: attempts + 1 })
      .eq('user_id', userId)
      .eq('attempts', attempts)
      .select('user_id');

    if (countError) {
      console.error('[VERIFY_CODE] Could not record attempt:', countError.message);
      return json({ success: false, error: 'Verification is temporarily unavailable.' }, 503);
    }
    if (!counted || counted.length === 0) {
      return json({ success: false, error: 'Please try again.' }, 409);
    }

    const submittedHash = await hashOtp(userId, phone_number, code);
    const numberMatches = timingSafeEqual(String(storedCode.phone_number), phone_number);
    const codeMatches = timingSafeEqual(String(storedCode.code), submittedHash);

    if (!numberMatches || !codeMatches) {
      return json({ success: false, error: 'Invalid verification code' }, 400);
    }

    // Single use: only the request that flips verified false -> true succeeds.
    const { data: consumed, error: consumeError } = await supabase
      .from('phone_verification_codes')
      .update({ verified: true })
      .eq('user_id', userId)
      .eq('verified', false)
      .select('user_id');

    if (consumeError || !consumed || consumed.length === 0) {
      return json({ success: false, error: 'Code already used. Please request a new one.' }, 400);
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        phone_verified: true,
        phone_number,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    if (updateError) {
      console.error('[VERIFY_CODE] Failed to update profile:', updateError.message);
      return json({ success: false, error: 'Failed to update profile' }, 500);
    }

    // Best-effort confirmation on Telegram.
    const { data: profile } = await supabase
      .from('profiles')
      .select('telegram_user_id')
      .eq('user_id', userId)
      .single();

    const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
    if (profile?.telegram_user_id && TELEGRAM_BOT_TOKEN) {
      await fetch(
        `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: profile.telegram_user_id,
            text: `✅ *Phone Verified Successfully!*\n\nYou've earned the phone verification badge! 🎉`,
            parse_mode: 'Markdown',
          }),
        },
      ).catch(() => undefined);
    }

    return json({ success: true, message: 'Phone number verified successfully' });
  } catch (error) {
    console.error('[VERIFY_CODE] Error:', error instanceof Error ? error.message : 'unknown');
    return json({ success: false, error: 'Something went wrong. Please try again.' }, 500);
  }
});
