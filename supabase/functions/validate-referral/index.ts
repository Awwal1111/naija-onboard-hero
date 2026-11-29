import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Unauthorized' }, 401)

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    )
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !user) return json({ error: 'Invalid token' }, 401)

    const body = await req.json().catch(() => ({}))
    const referralCode = typeof body.referral_code === 'string'
      ? body.referral_code.trim().toUpperCase()
      : ''
    if (!referralCode || referralCode.length > 20) return json({ error: 'Invalid referral code' }, 400)

    const { data: referrer, error: referrerError } = await supabaseAdmin
      .from('profiles')
      .select('user_id')
      .eq('referral_code', referralCode)
      .maybeSingle()

    if (referrerError || !referrer) return json({ error: 'Invalid referral code' }, 400)
    if (referrer.user_id === user.id) return json({ error: 'You cannot refer yourself' }, 400)

    // The database function locks the referee profile before checking/inserting,
    // so concurrent requests cannot attach two referrers to one account.
    const { data: created, error: createError } = await supabaseAdmin.rpc('create_pending_referral', {
      p_referrer_id: referrer.user_id,
      p_referee_id: user.id,
    })

    if (createError) {
      const message = createError.message || ''
      if (/duplicate key/i.test(message)) {
        console.warn('[validate-referral] Existing referral detected during concurrent apply:', message)
      } else {
        if (/cannot refer yourself/i.test(message)) return json({ error: 'You cannot refer yourself' }, 400)
        console.error('[validate-referral] Could not create referral:', message)
        return json({ error: 'Could not apply this referral right now. Please try again.' }, 500)
      }
    }

    // Retry reward completion even if this account already has an attribution.
    // This recovers safely from a transient reward-processing failure.
    const { data: rewarded, error: rewardError } = await supabaseAdmin.rpc('complete_pending_referral_reward', {
      p_referee_id: user.id,
    })
    if (rewardError) {
      console.error('[validate-referral] Reward processing failed:', rewardError.message)
      return json({ error: 'Referral saved, but reward processing needs a retry. Please contact support if this persists.' }, 500)
    }

    if (rewarded === true) {
      return json({ success: true, rewarded: true, message: 'Referral applied! ₦50 NC has been credited to both accounts.' })
    }
    if (created === false) return json({ error: 'You have already been referred' }, 409)

    return json({
      success: true,
      rewarded: false,
      message: 'Referral applied! Complete your profile to unlock ₦50 NC for both accounts.',
    })
  } catch (error) {
    console.error('[validate-referral] Unexpected error:', error)
    return json({ error: 'Internal server error' }, 500)
  }
})
