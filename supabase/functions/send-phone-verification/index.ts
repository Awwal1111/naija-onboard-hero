import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getAuthenticatedUserId } from "../_shared/caller-auth.ts";
import {
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MS,
  generateOtp,
  hashOtp,
  isValidPhone,
} from "../_shared/otp.ts";

const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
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
    // The caller must be a signed-in user, and the code is only ever issued for
    // that user. Any user_id in the request body is ignored.
    const userId = await getAuthenticatedUserId(supabase, req);
    if (!userId) {
      return json({ success: false, error: 'Authentication required' }, 401);
    }

    const { phone_number } = await req.json().catch(() => ({}));
    if (!isValidPhone(phone_number)) {
      return json({ success: false, error: 'Enter a valid phone number' }, 400);
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('telegram_user_id')
      .eq('user_id', userId)
      .single();

    if (profileError || !profile) {
      return json({ success: false, error: 'User profile not found' }, 404);
    }

    if (!profile.telegram_user_id) {
      return json(
        { success: false, error: 'Telegram account not linked. Please link your Telegram first.' },
        400,
      );
    }

    // Resend cooldown: stops code flooding of the user's Telegram.
    const { data: existing } = await supabase
      .from('phone_verification_codes')
      .select('created_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (existing?.created_at) {
      const ageSeconds = (Date.now() - new Date(existing.created_at).getTime()) / 1000;
      if (ageSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
        return json(
          { success: false, error: 'Please wait a minute before requesting another code.' },
          429,
        );
      }
    }

    const code = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    // Only a hash bound to this user and number is stored; attempts restart at 0.
    const { error: upsertError } = await supabase
      .from('phone_verification_codes')
      .upsert({
        user_id: userId,
        phone_number,
        code: await hashOtp(userId, phone_number, code),
        expires_at: expiresAt.toISOString(),
        verified: false,
        attempts: 0,
        created_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (upsertError) {
      console.error('[PHONE_VERIFY] Failed to store code:', upsertError.message);
      return json({ success: false, error: 'Failed to generate verification code' }, 500);
    }

    const telegramMessage =
      `🔐 *Phone Verification Code*\n\n` +
      `Your verification code is:\n\n` +
      `📱 \`${code}\`\n\n` +
      `This code expires in 5 minutes.\n\n` +
      `If you didn't request this, please ignore this message.`;

    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: profile.telegram_user_id,
          text: telegramMessage,
          parse_mode: 'Markdown',
        }),
      },
    );

    const telegramResult = await telegramResponse.json();

    if (!telegramResult.ok) {
      console.error('[PHONE_VERIFY] Telegram send failed:', telegramResult?.description);
      return json({ success: false, error: 'Failed to send code via Telegram' }, 500);
    }

    // Never log the code or the phone number.
    return json({ success: true, message: 'Verification code sent to your Telegram' });
  } catch (error) {
    console.error('[PHONE_VERIFY] Error:', error instanceof Error ? error.message : 'unknown');
    return json({ success: false, error: 'Something went wrong. Please try again.' }, 500);
  }
});
