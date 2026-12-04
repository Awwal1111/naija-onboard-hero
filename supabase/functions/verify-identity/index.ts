import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const NINBVN_API_KEY = Deno.env.get('NINBVN_API_KEY');
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!NINBVN_API_KEY) {
      throw new Error('NINBVN_API_KEY is not configured');
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const anonClient = createClient(
      SUPABASE_URL,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userError } = await anonClient.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { type, id_number, consent, selfie_base64, country } = await req.json();
    const IDENTITY_HMAC_SECRET = Deno.env.get('IDENTITY_HMAC_SECRET');

    if (!consent) {
      return new Response(
        JSON.stringify({ success: false, error: 'Consent is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // International selfie submission: never treat a static selfie as identity or liveness verification.
    if (type === 'selfie_only' || country === 'INTL') {
      console.log(`[verify-identity] International selfie verification for user: ${user.id}`);

      if (!selfie_base64) {
        return new Response(
          JSON.stringify({ success: false, error: 'Selfie image is required for international verification' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Store selfie
      let selfieUrl = null;
      try {
        const selfieData = selfie_base64.replace(/^data:image\/\w+;base64,/, '');
        const binaryData = Uint8Array.from(atob(selfieData), c => c.charCodeAt(0));
        const blob = new Blob([binaryData], { type: 'image/jpeg' });
        const filePath = `${user.id}/selfie-intl-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('verification-photos')
          .upload(filePath, blob, { contentType: 'image/jpeg', upsert: true });
        if (!uploadError) selfieUrl = filePath;
      } catch (e) {
        console.error('[verify-identity] Selfie upload error:', e);
      }

      // Basic risk scoring for international
      let riskScore = 10; // baseline
      const riskFactors: string[] = [];
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, created_at')
        .eq('user_id', user.id)
        .single();

      if (profile?.created_at) {
        const ageDays = (Date.now() - new Date(profile.created_at).getTime()) / (1000 * 60 * 60 * 24);
        if (ageDays < 1) { riskFactors.push('very_new_account'); riskScore += 15; }
      }

      // Upsert verification record
      const { data: existing } = await supabase
        .from('identity_verifications')
        .select('id, status')
        .eq('user_id', user.id)
        .single();

      if (existing?.status === 'verified') {
        return new Response(
          JSON.stringify({ success: false, error: 'Already verified' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const record = {
        user_id: user.id,
        verification_type: 'selfie',
        status: 'pending',
        verified_first_name: null,
        verified_last_name: null,
        verification_photo_url: selfieUrl,
        ai_risk_score: riskScore,
        ai_risk_factors: riskFactors,
        verified_at: null,
        updated_at: new Date().toISOString(),
      };

      if (existing) {
        await supabase.from('identity_verifications').update(record).eq('user_id', user.id);
      } else {
        await supabase.from('identity_verifications').insert(record);
      }

      await supabase.from('profiles').update({
        verification_country: 'INTL',
        risk_score: riskScore,
        updated_at: new Date().toISOString(),
        ...(selfieUrl ? { face_selfie_url: selfieUrl } : {}),
      }).eq('user_id', user.id);

      return new Response(
        JSON.stringify({
          success: true,
          verified: false,
          status: 'pending',
          verification_type: 'selfie',
          verified_name: profile?.full_name || 'International User',
          risk_score: riskScore,
          message: 'Selfie received. Identity verification is pending administrator review; this selfie does not prove liveness.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Nigerian NIN/BVN verification flow
    // The paid NIN/BVN lookup is switched off to avoid per-check fees. Identity is now verified from
    // ID photos reviewed by an admin (see the /verify-identity page). Remove this block to re-enable.
    return new Response(
      JSON.stringify({ error: 'NIN/BVN checks are no longer available. Please verify with your ID photos instead.' }),
      { status: 410, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
    if (!type || !id_number) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing required fields: type, id_number' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!['nin', 'bvn'].includes(type)) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid verification type. Use "nin" or "bvn"' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate ID number format
    const cleanId = id_number.replace(/\s/g, '');
    if (type === 'nin' && cleanId.length !== 11) {
      return new Response(
        JSON.stringify({ success: false, error: 'NIN must be 11 digits' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (type === 'bvn' && cleanId.length !== 11) {
      return new Response(
        JSON.stringify({ success: false, error: 'BVN must be 11 digits' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if user already has a verification
    const { data: existing } = await supabase
      .from('identity_verifications')
      .select('id, status')
      .eq('user_id', user.id)
      .single();

    if (existing?.status === 'verified') {
      return new Response(
        JSON.stringify({ success: false, error: 'Identity already verified' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[verify-identity] Verifying ${type} for user: ${user.id}`);

    // Call checkmyninbvn.com.ng API
    const endpoint = type === 'nin' 
      ? 'https://checkmyninbvn.com.ng/api/nin-verification'
      : 'https://checkmyninbvn.com.ng/api/bvn-verification';

    const apiResponse = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': NINBVN_API_KEY,
      },
      body: JSON.stringify({
        [type]: cleanId,
        consent: true,
      }),
    });

    const apiResult = await apiResponse.json();
    console.log(`[verify-identity] API response status: ${apiResult.status}`);

    if (apiResult.status !== 'success' || !apiResult.data) {
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: apiResult.message || 'Verification failed. Please check your ID number and try again.' 
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const verifiedData = apiResult.data;

    // Use a keyed HMAC fingerprint so low-entropy government ID numbers cannot
    // be recovered by an offline SHA-256 dictionary attack. Fail closed if the
    // server-side secret has not been configured.
    if (!IDENTITY_HMAC_SECRET || IDENTITY_HMAC_SECRET.length < 32) {
      return new Response(
        JSON.stringify({ success: false, error: 'Identity verification is temporarily unavailable. Please try again later.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const encoder = new TextEncoder();
    const hmacKey = await crypto.subtle.importKey(
      'raw', encoder.encode(IDENTITY_HMAC_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    const fingerprintBytes = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, encoder.encode(`NG:${type}:${cleanId}`)));
    const idFingerprint = Array.from(fingerprintBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    // Check legacy SHA-256 rows too, to prevent reusing identities already on file.
    const legacyHashBytes = await crypto.subtle.digest('SHA-256', encoder.encode(cleanId));
    const legacyHash = Array.from(new Uint8Array(legacyHashBytes)).map(b => b.toString(16).padStart(2, '0')).join('');

    // Store verification photo if provided by API
    let verificationPhotoUrl = null;
    if (verifiedData.photo) {
      try {
        const photoData = verifiedData.photo.replace(/^data:image\/\w+;base64,/, '');
        const binaryData = Uint8Array.from(atob(photoData), c => c.charCodeAt(0));
        const blob = new Blob([binaryData], { type: 'image/jpeg' });
        
        const filePath = `${user.id}/id-photo-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('verification-photos')
          .upload(filePath, blob, { contentType: 'image/jpeg', upsert: true });

        if (!uploadError) {
          verificationPhotoUrl = filePath;
        }
      } catch (e) {
        console.error('[verify-identity] Photo upload error:', e);
      }
    }

    // Store selfie if provided
    let selfieUrl = null;
    if (selfie_base64) {
      try {
        const selfieData = selfie_base64.replace(/^data:image\/\w+;base64,/, '');
        const binaryData = Uint8Array.from(atob(selfieData), c => c.charCodeAt(0));
        const blob = new Blob([binaryData], { type: 'image/jpeg' });
        
        const filePath = `${user.id}/selfie-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('verification-photos')
          .upload(filePath, blob, { contentType: 'image/jpeg', upsert: true });

        if (!uploadError) {
          selfieUrl = filePath;
        }
      } catch (e) {
        console.error('[verify-identity] Selfie upload error:', e);
      }
    }

    // AI Risk scoring
    const riskFactors: string[] = [];
    let riskScore = 0;

    // Get user profile for cross-checking
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, created_at, wallet_balance, connections_count')
      .eq('user_id', user.id)
      .single();

    // Check name mismatch
    const profileName = (profile?.full_name || '').toUpperCase();
    const verifiedName = `${verifiedData.firstname || ''} ${verifiedData.surname || verifiedData.lastname || ''}`.toUpperCase();
    
    if (profileName && !profileName.includes(verifiedData.firstname?.toUpperCase() || '')) {
      riskFactors.push('name_mismatch');
      riskScore += 20;
    }

    // Check account age (new accounts with immediate verification = slightly suspicious)
    if (profile?.created_at) {
      const accountAgeDays = (Date.now() - new Date(profile.created_at).getTime()) / (1000 * 60 * 60 * 24);
      if (accountAgeDays < 1) {
        riskFactors.push('very_new_account');
        riskScore += 15;
      }
    }

    // Check if this NIN/BVN hash is already used by another account
    const { data: duplicateCheck } = await supabase
      .from('identity_verifications')
      .select('user_id')
      .or(`id_number_fingerprint.eq.${idFingerprint},id_number_hash.eq.${legacyHash}`)
      .neq('user_id', user.id)
      .single();

    if (duplicateCheck) {
      riskFactors.push('duplicate_id');
      riskScore += 50;
      
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'This ID number is already associated with another account. Contact support if this is an error.',
          risk_flag: true
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Upsert verification record
    const verificationRecord = {
      user_id: user.id,
      verification_type: type,
      status: 'pending',
      id_number_hash: null,
      id_number_fingerprint: idFingerprint,
      id_number_last4: cleanId.slice(-4),
      verified_first_name: verifiedData.firstname,
      verified_last_name: verifiedData.surname || verifiedData.lastname,
      verified_middle_name: verifiedData.middlename,
      verified_gender: verifiedData.gender,
      verified_dob: verifiedData.birthdate || verifiedData.dob,
      verified_state: verifiedData.residence_state || verifiedData.state_of_residence,
      verification_photo_url: verificationPhotoUrl,
      ai_risk_score: riskScore,
      ai_risk_factors: riskFactors,
      api_report_id: apiResult.reportID,
      verified_at: null,
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      await supabase
        .from('identity_verifications')
        .update(verificationRecord)
        .eq('user_id', user.id);
    } else {
      await supabase
        .from('identity_verifications')
        .insert(verificationRecord);
    }

    // Update profile
    // Determine verification level based on what's been verified
    // NIN/BVN + selfie = fully_verified, NIN/BVN only = verified
    const profileUpdate: Record<string, any> = {
      verification_country: 'NG',
      risk_score: riskScore,
      updated_at: new Date().toISOString(),
    };

    if (selfieUrl) {
      profileUpdate.face_selfie_url = selfieUrl;
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .update(profileUpdate)
      .eq('user_id', user.id);

    if (profileError) {
      console.error('[verify-identity] Profile update error:', profileError);
    }

    console.log(`[verify-identity] Identity provider check submitted for manual review for user: ${user.id}`);

    return new Response(
      JSON.stringify({
        success: true,
        verified: false,
        status: 'pending',
        verification_type: type,
        verified_name: `${verifiedData.firstname} ${verifiedData.surname || verifiedData.lastname || ''}`.trim(),
        risk_score: riskScore,
        risk_factors: riskFactors.length > 0 ? riskFactors : undefined,
        message: `${type.toUpperCase()} provider check passed. Your identity is awaiting administrator review.`
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[verify-identity] Error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Identity verification failed' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
