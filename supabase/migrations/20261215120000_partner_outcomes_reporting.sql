-- Extend the existing PIN-protected institutional partner portal with 3MTT-ready
-- outcome reporting. Uses existing application, completed-work and settlement records.
-- No new tables, scheduled jobs, storage buckets or paid Supabase features.
-- The live release_gig_milestone() RPC writes this deal_type, but the current
-- CHECK constraint omits it. Allow the already-implemented settlement type.

ALTER TABLE public.partner_payout_logs
  DROP CONSTRAINT IF EXISTS partner_payout_logs_deal_type_check;
ALTER TABLE public.partner_payout_logs
  ADD CONSTRAINT partner_payout_logs_deal_type_check
  CHECK (deal_type = ANY (ARRAY['gig_order'::text, 'gig_milestone'::text, 'hire_contract'::text, 'payout'::text]));

CREATE OR REPLACE FUNCTION public.verify_partner_portal(p_slug text, p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, private, pg_temp
AS $function$
DECLARE
  v_partner public.partners%ROWTYPE;
  v_deals jsonb;
  v_fellows jsonb;
  v_gross_volume numeric := 0;
  v_client_ip text;
  v_client_hash text;
  v_slug text;
  v_headers jsonb := '{}'::jsonb;
  v_locked_until timestamptz;
  v_applications bigint := 0;
  v_hired bigint := 0;
  v_completed bigint := 0;
  v_fellow_earnings numeric := 0;
BEGIN
  v_slug := lower(trim(COALESCE(p_slug, '')));
  IF v_slug = '' OR length(v_slug) > 100
     OR p_pin IS NULL OR length(trim(p_pin)) < 4 OR length(trim(p_pin)) > 32 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid partner PIN or inactive partner');
  END IF;

  BEGIN
    v_headers := COALESCE(NULLIF(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    v_headers := '{}'::jsonb;
  END;

  v_client_ip := COALESCE(
    NULLIF(v_headers->>'cf-connecting-ip', ''),
    NULLIF(v_headers->>'x-real-ip', ''),
    NULLIF(split_part(COALESCE(v_headers->>'x-forwarded-for', ''), ',', 1), ''),
    'unknown'
  );
  v_client_hash := encode(extensions.digest(lower(trim(v_client_ip)), 'sha256'), 'hex');

  SELECT locked_until INTO v_locked_until
  FROM private.partner_portal_login_attempts
  WHERE slug = v_slug AND client_hash = v_client_hash;

  IF v_locked_until IS NOT NULL AND v_locked_until > now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid partner PIN or inactive partner');
  END IF;

  SELECT * INTO v_partner
  FROM public.partners
  WHERE slug = v_slug AND is_active = true;

  IF NOT FOUND OR v_partner.password_hash IS NULL
     OR crypt(trim(p_pin), v_partner.password_hash) <> v_partner.password_hash THEN
    INSERT INTO private.partner_portal_login_attempts AS attempt_state
      (slug, client_hash, attempts, window_started_at, locked_until)
    VALUES (v_slug, v_client_hash, 1, now(), NULL)
    ON CONFLICT (slug, client_hash) DO UPDATE
    SET attempts = CASE
          WHEN attempt_state.window_started_at < now() - interval '15 minutes' THEN 1
          ELSE attempt_state.attempts + 1 END,
        window_started_at = CASE
          WHEN attempt_state.window_started_at < now() - interval '15 minutes' THEN now()
          ELSE attempt_state.window_started_at END,
        locked_until = CASE
          WHEN (CASE
            WHEN attempt_state.window_started_at < now() - interval '15 minutes' THEN 1
            ELSE attempt_state.attempts + 1 END) >= 8
          THEN now() + interval '15 minutes' ELSE NULL END;
    RETURN jsonb_build_object('success', false, 'error', 'Invalid partner PIN or inactive partner');
  END IF;

  DELETE FROM private.partner_portal_login_attempts
  WHERE slug = v_slug AND client_hash = v_client_hash;

  SELECT COALESCE(SUM(gross_amount), 0) INTO v_gross_volume
  FROM public.partner_payout_logs
  WHERE partner_id = v_partner.id AND deal_type IN ('gig_order', 'gig_milestone', 'hire_contract');

  SELECT COUNT(*) INTO v_applications
  FROM public.job_post_applications ja
  JOIN public.profiles pr ON pr.user_id = ja.applicant_id
  WHERE pr.partner_id = v_partner.id;

  SELECT COUNT(*) INTO v_hired
  FROM public.job_post_applications ja
  JOIN public.profiles pr ON pr.user_id = ja.applicant_id
  WHERE pr.partner_id = v_partner.id AND ja.status = 'hired';

  SELECT
    (SELECT COUNT(*) FROM public.gig_orders go
      JOIN public.profiles pr ON pr.user_id = go.seller_id
      WHERE pr.partner_id = v_partner.id AND go.status = 'completed')
    +
    (SELECT COUNT(*) FROM public.hire_contracts hc
      JOIN public.profiles pr ON pr.user_id = hc.expert_id
      WHERE pr.partner_id = v_partner.id AND hc.status = 'completed')
  INTO v_completed;

  -- Net fellow earnings are calculated only from partner-attributed settlement
  -- ledger entries, after recorded partner commission and platform fees.
  SELECT COALESCE(SUM(GREATEST(
    COALESCE(pl.gross_amount, 0) - COALESCE(pl.commission_amount, 0) - COALESCE(pl.platform_fee_amount, 0), 0
  )), 0)
  INTO v_fellow_earnings
  FROM public.partner_payout_logs pl
  WHERE pl.partner_id = v_partner.id
    AND (
      ((pl.deal_type = 'gig_order' AND EXISTS (
        SELECT 1 FROM public.gig_orders go
        JOIN public.profiles pr ON pr.user_id = go.seller_id
        WHERE go.id = pl.gig_id AND go.status = 'completed' AND pr.partner_id = v_partner.id
      )) OR (pl.deal_type = 'gig_milestone' AND EXISTS (
        SELECT 1 FROM public.project_milestones pm
        JOIN public.gig_orders go ON go.id = pm.order_id
        JOIN public.profiles pr ON pr.user_id = go.seller_id
        WHERE pm.id = pl.reference_id AND go.status = 'completed' AND pr.partner_id = v_partner.id
      )))
      OR
      (pl.deal_type = 'hire_contract' AND EXISTS (
        SELECT 1 FROM public.hire_contracts hc
        JOIN public.profiles pr ON pr.user_id = hc.expert_id
        WHERE hc.id = pl.reference_id AND hc.status = 'completed' AND pr.partner_id = v_partner.id
      ))
    );

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'name', COALESCE(NULLIF(pr.full_name, ''), 'NaijaLancers fellow'),
    'profession', pr.profession,
    'applications', COALESCE(app.application_count, 0),
    'hired', COALESCE(app.hired_count, 0),
    'completed_projects', COALESCE(work.completed_count, 0),
    'verified_earnings', COALESCE(work.earnings, 0)
  ) ORDER BY COALESCE(work.earnings, 0) DESC, pr.created_at DESC), '[]'::jsonb)
  INTO v_fellows
  FROM public.profiles pr
  LEFT JOIN LATERAL (
    SELECT COUNT(*) AS application_count,
           COUNT(*) FILTER (WHERE ja.status = 'hired') AS hired_count
    FROM public.job_post_applications ja
    WHERE ja.applicant_id = pr.user_id
  ) app ON true
  LEFT JOIN LATERAL (
    SELECT
      (SELECT COUNT(*) FROM public.gig_orders go
       WHERE go.seller_id = pr.user_id AND go.status = 'completed')
      +
      (SELECT COUNT(*) FROM public.hire_contracts hc
       WHERE hc.expert_id = pr.user_id AND hc.status = 'completed') AS completed_count,
      COALESCE((
        SELECT SUM(GREATEST(COALESCE(pl.gross_amount,0) - COALESCE(pl.commission_amount,0)
          - COALESCE(pl.platform_fee_amount,0),0))
        FROM public.partner_payout_logs pl
        WHERE pl.partner_id = v_partner.id
          AND (
            ((pl.deal_type = 'gig_order' AND EXISTS (
              SELECT 1 FROM public.gig_orders go
              WHERE go.id = pl.gig_id AND go.seller_id = pr.user_id AND go.status = 'completed'
            )) OR (pl.deal_type = 'gig_milestone' AND EXISTS (
              SELECT 1 FROM public.project_milestones pm
              JOIN public.gig_orders go ON go.id = pm.order_id
              WHERE pm.id = pl.reference_id AND go.seller_id = pr.user_id AND go.status = 'completed'
            )))
            OR
            (pl.deal_type = 'hire_contract' AND EXISTS (
              SELECT 1 FROM public.hire_contracts hc
              WHERE hc.id = pl.reference_id AND hc.expert_id = pr.user_id AND hc.status = 'completed'
            ))
          )
      ),0) AS earnings
  ) work ON true
  WHERE pr.partner_id = v_partner.id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', d.id, 'deal_type', d.deal_type,
    'gross_amount', d.gross_amount,
    'commission_amount', d.commission_amount,
    'created_at', d.created_at
  ) ORDER BY d.created_at DESC), '[]'::jsonb)
  INTO v_deals
  FROM (
    SELECT id, deal_type, gross_amount, commission_amount, created_at
    FROM public.partner_payout_logs
    WHERE partner_id = v_partner.id AND deal_type IN ('gig_order', 'gig_milestone', 'hire_contract')
    ORDER BY created_at DESC LIMIT 10
  ) d;

  RETURN jsonb_build_object(
    'success', true,
    'partner_name', v_partner.name,
    'slug', v_partner.slug,
    'stats', jsonb_build_object(
      'students_registered', (SELECT COUNT(*) FROM public.profiles WHERE partner_id = v_partner.id),
      'applications_submitted', v_applications,
      'fellows_hired', v_hired,
      'completed_projects', v_completed,
      'fellow_earnings', v_fellow_earnings,
      'gross_volume', v_gross_volume,
      'total_earned', v_partner.total_earned,
      'total_paid_out', v_partner.total_paid_out,
      'unpaid_balance', v_partner.total_earned - v_partner.total_paid_out
    ),
    'fellows', v_fellows,
    'recent_deals', v_deals,
    'payout_info', v_partner.payout_info
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.verify_partner_portal(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_partner_portal(text, text) TO anon, authenticated;
