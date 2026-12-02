-- Harden admin authorization and make manual financial operations atomic.
-- No existing user roles, balances, or transaction rows are modified by this migration.

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'super_admin'::public.user_role
  );
$$;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;

-- Admins may inspect roles, but only super-admins can mutate role assignments
-- directly. The role-aware RPCs below are the supported admin workflow.
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "Super admins can manage roles" ON public.user_roles;
CREATE POLICY "Super admins can manage roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Moderators must not inherit financial or invitation administration privileges.
DROP POLICY IF EXISTS "Admins can create invitations" ON public.admin_invitations;
DROP POLICY IF EXISTS "Admins can update invitations" ON public.admin_invitations;
DROP POLICY IF EXISTS "Admins can view all invitations" ON public.admin_invitations;
CREATE POLICY "Admins can create invitations"
ON public.admin_invitations FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin_user()
  AND auth.uid() = invited_by
  AND (role NOT IN ('admin'::public.user_role, 'super_admin'::public.user_role) OR public.is_super_admin())
);
CREATE POLICY "Admins can view all invitations"
ON public.admin_invitations FOR SELECT TO authenticated
USING (
  public.is_admin_user()
  AND (role <> 'super_admin'::public.user_role OR public.is_super_admin())
);
CREATE POLICY "Admins can update invitations"
ON public.admin_invitations FOR UPDATE TO authenticated
USING (
  public.is_admin_user()
  AND (role <> 'super_admin'::public.user_role OR public.is_super_admin())
)
WITH CHECK (
  public.is_admin_user()
  AND (role <> 'super_admin'::public.user_role OR public.is_super_admin())
);

DROP POLICY IF EXISTS "Only admins can manage admin wallet" ON public.admin_wallet;
DROP POLICY IF EXISTS "Only admins can view admin wallet" ON public.admin_wallet;
CREATE POLICY "Admins can view admin wallet"
ON public.admin_wallet FOR SELECT TO authenticated
USING (public.is_admin_user());
CREATE POLICY "Super admins can manage admin wallet"
ON public.admin_wallet FOR ALL TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Admins can view stats" ON public.admin_stats;
CREATE POLICY "Admins can view stats"
ON public.admin_stats FOR SELECT TO authenticated
USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins view platform revenue" ON public.platform_revenue;
CREATE POLICY "Admins view platform revenue"
ON public.platform_revenue FOR SELECT TO authenticated
USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins view all reloadly tx" ON public.reloadly_transactions;
CREATE POLICY "Admins view all reloadly tx"
ON public.reloadly_transactions FOR SELECT TO authenticated
USING (public.is_admin_user());

-- Role RPCs must treat the explicit "none" result as no admin access.
CREATE OR REPLACE FUNCTION public.grant_admin_role(
  target_user_id uuid,
  target_role public.user_role DEFAULT 'moderator'::public.user_role
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  caller_role := public.get_user_admin_role();
  IF caller_role NOT IN ('super_admin', 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  IF target_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target user is required');
  END IF;

  IF target_role NOT IN ('admin'::public.user_role, 'moderator'::public.user_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only admin and moderator roles can be managed here');
  END IF;

  IF target_role = 'admin'::public.user_role AND caller_role <> 'super_admin' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admins can grant admin role');
  END IF;

  INSERT INTO public.user_roles(user_id, role, granted_by)
  VALUES (target_user_id, target_role, auth.uid())
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_admin_role(
  target_user_id uuid,
  target_role public.user_role
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  caller_role := public.get_user_admin_role();
  IF caller_role NOT IN ('super_admin', 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  IF target_user_id IS NULL OR target_role NOT IN ('admin'::public.user_role, 'moderator'::public.user_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only admin and moderator roles can be managed here');
  END IF;

  IF target_user_id = auth.uid() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot revoke your own role');
  END IF;

  IF target_role = 'admin'::public.user_role AND caller_role <> 'super_admin' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admins can revoke admin role');
  END IF;

  DELETE FROM public.user_roles
  WHERE user_id = target_user_id AND role = target_role;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.grant_admin_role(uuid, public.user_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_admin_role(uuid, public.user_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_admin_role(uuid, public.user_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_admin_role(uuid, public.user_role) TO authenticated, service_role;

-- Suspicious-user output includes personal data. It is no longer a client RPC.
REVOKE ALL ON FUNCTION public.get_suspicious_users() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_suspicious_users() TO service_role;

-- Admin statistics refresh is available to verified admins and trusted jobs only.
CREATE OR REPLACE FUNCTION public.refresh_admin_stats()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin_user()
     AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.admin_stats (
    stat_date, total_users, active_users, total_experts, total_posts, total_jobs,
    total_revenue, pending_applications, new_signups, total_wallet_balance,
    total_transactions, updated_at
  )
  VALUES (
    CURRENT_DATE,
    (SELECT COUNT(*) FROM public.profiles),
    (SELECT COUNT(*) FROM public.profiles WHERE created_at > NOW() - INTERVAL '30 days'),
    (SELECT COUNT(*) FROM public.profiles WHERE is_expert),
    (SELECT COUNT(*) FROM public.posts),
    (SELECT COUNT(*) FROM public.job_posts),
    (SELECT COALESCE(SUM(amount), 0) FROM public.platform_revenue),
    (SELECT COUNT(*) FROM public.expert_applications WHERE status = 'pending'),
    (SELECT COUNT(*) FROM public.profiles WHERE created_at > NOW() - INTERVAL '7 days'),
    (SELECT COALESCE(SUM(wallet_balance), 0) FROM public.profiles),
    (SELECT COUNT(*) FROM public.wallet_transactions),
    NOW()
  )
  ON CONFLICT (stat_date) DO UPDATE SET
    total_users = EXCLUDED.total_users,
    active_users = EXCLUDED.active_users,
    total_experts = EXCLUDED.total_experts,
    total_posts = EXCLUDED.total_posts,
    total_jobs = EXCLUDED.total_jobs,
    total_revenue = EXCLUDED.total_revenue,
    pending_applications = EXCLUDED.pending_applications,
    new_signups = EXCLUDED.new_signups,
    total_wallet_balance = EXCLUDED.total_wallet_balance,
    total_transactions = EXCLUDED.total_transactions,
    updated_at = NOW();
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_admin_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_admin_stats() TO authenticated, service_role;

-- Atomically adjust a user's wallet and create the matching ledger record.
CREATE OR REPLACE FUNCTION public.admin_adjust_user_wallet(
  p_user_id uuid,
  p_amount numeric,
  p_direction text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_delta numeric;
  v_new_balance numeric;
  v_new_withdrawable numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_direction IS NULL OR p_direction NOT IN ('credit', 'debit') THEN
    RAISE EXCEPTION 'A valid user, positive amount and credit/debit direction are required';
  END IF;
  IF NULLIF(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'An audit reason is required';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'User profile not found'; END IF;

  v_delta := CASE WHEN p_direction = 'credit' THEN p_amount ELSE -p_amount END;
  IF p_direction = 'debit' AND COALESCE(v_profile.wallet_balance, 0) < p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance';
  END IF;

  v_new_balance := COALESCE(v_profile.wallet_balance, 0) + v_delta;
  v_new_withdrawable := CASE
    WHEN p_direction = 'credit' THEN COALESCE(v_profile.balance_withdrawable, 0) + p_amount
    ELSE GREATEST(0, COALESCE(v_profile.balance_withdrawable, 0) - p_amount)
  END;

  UPDATE public.profiles
  SET wallet_balance = v_new_balance,
      balance_withdrawable = v_new_withdrawable
  WHERE user_id = p_user_id;

  INSERT INTO public.wallet_transactions(user_id, amount, currency, kind, status, reference, metadata)
  VALUES (
    p_user_id, v_delta, 'NGN',
    CASE WHEN p_direction = 'credit' THEN 'admin_credit' ELSE 'admin_debit' END,
    'completed', trim(p_reason),
    jsonb_build_object('performed_by', auth.uid(), 'source', 'admin_wallet_adjustment')
  );

  RETURN jsonb_build_object(
    'success', true,
    'wallet_balance', v_new_balance,
    'balance_withdrawable', v_new_withdrawable
  );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_adjust_user_wallet(uuid, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_user_wallet(uuid, numeric, text, text) TO authenticated;

-- Deposit approval locks the pending request and credits the wallet exactly once.
CREATE OR REPLACE FUNCTION public.admin_approve_manual_deposit(
  p_deposit_id uuid,
  p_amount numeric,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deposit public.manual_deposits%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Approved amount must be positive';
  END IF;

  SELECT * INTO v_deposit
  FROM public.manual_deposits
  WHERE id = p_deposit_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found'; END IF;
  IF v_deposit.status NOT IN ('pending', 'awaiting_proof') THEN
    RAISE EXCEPTION 'Deposit request has already been reviewed';
  END IF;
  IF p_amount > v_deposit.amount_claimed THEN
    RAISE EXCEPTION 'Approved amount cannot exceed the claimed deposit amount';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE user_id = v_deposit.user_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User profile not found'; END IF;

  UPDATE public.manual_deposits
  SET status = 'approved',
      amount_approved = p_amount,
      admin_notes = p_admin_notes,
      reviewed_by = auth.uid(),
      reviewed_at = NOW(),
      updated_at = NOW()
  WHERE id = p_deposit_id;

  UPDATE public.profiles
  SET wallet_balance = COALESCE(wallet_balance, 0) + p_amount,
      balance_withdrawable = COALESCE(balance_withdrawable, 0) + p_amount
  WHERE user_id = v_deposit.user_id;

  INSERT INTO public.wallet_transactions(user_id, amount, currency, kind, status, reference, metadata)
  VALUES (
    v_deposit.user_id, p_amount, 'NGN', 'deposit', 'completed',
    'Manual deposit via Telegram - Approved by admin',
    jsonb_build_object(
      'manual_deposit_id', p_deposit_id,
      'performed_by', auth.uid(),
      'source', 'manual_deposit_approval'
    )
  );

  RETURN jsonb_build_object('success', true, 'deposit_id', p_deposit_id, 'amount_approved', p_amount);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_approve_manual_deposit(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_manual_deposit(uuid, numeric, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_manual_deposit(
  p_deposit_id uuid,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deposit public.manual_deposits%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_deposit
  FROM public.manual_deposits
  WHERE id = p_deposit_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found'; END IF;
  IF v_deposit.status NOT IN ('pending', 'awaiting_proof') THEN
    RAISE EXCEPTION 'Deposit request has already been reviewed';
  END IF;

  UPDATE public.manual_deposits
  SET status = 'rejected',
      admin_notes = COALESCE(NULLIF(trim(p_admin_notes), ''), 'Rejected by admin'),
      reviewed_by = auth.uid(),
      reviewed_at = NOW(),
      updated_at = NOW()
  WHERE id = p_deposit_id;

  RETURN jsonb_build_object('success', true, 'deposit_id', p_deposit_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_manual_deposit(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_manual_deposit(uuid, text) TO authenticated;

-- Keep manual deposit reads/writes scoped to verified authenticated admins.
DROP POLICY IF EXISTS "Admins can update deposits" ON public.manual_deposits;
DROP POLICY IF EXISTS "Admins can view all deposits" ON public.manual_deposits;
CREATE POLICY "Admins can view all deposits"
ON public.manual_deposits FOR SELECT TO authenticated
USING (public.is_admin_user());
-- No client UPDATE policy: all deposit decisions must pass through the atomic RPCs.
