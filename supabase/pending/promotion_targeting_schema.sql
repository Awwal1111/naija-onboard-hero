-- STAGED ONLY: promotion audience preferences.
-- This file is NOT a migration and has NOT been applied to Supabase.
-- Keep under supabase/pending until the boost RPCs and feed RPCs are updated
-- together in a reviewed migration and tested with separate owner/viewer accounts.

BEGIN;

CREATE TABLE IF NOT EXISTS public.promotion_targeting (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('post', 'gig', 'job', 'expert', 'business')),
  content_id uuid NOT NULL,
  audience_mode text NOT NULL DEFAULT 'smart'
    CHECK (audience_mode IN ('smart', 'custom')),
  target_account_types text[] NOT NULL DEFAULT ARRAY[]::text[],
  target_state_name text,
  target_lga_name text,
  placements text[] NOT NULL DEFAULT ARRAY[]::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promotion_targeting_roles_valid CHECK (
    target_account_types <@ ARRAY['client', 'freelancer', 'both']::text[]
  ),
  CONSTRAINT promotion_targeting_placements_valid CHECK (
    placements <@ ARRAY['home_feed', 'gig_discovery', 'job_discovery', 'expert_discovery', 'business_discovery']::text[]
  ),
  CONSTRAINT promotion_targeting_custom_has_audience CHECK (
    audience_mode <> 'custom'
    OR cardinality(target_account_types) > 0
    OR (target_state_name IS NOT NULL AND length(trim(target_state_name)) > 0)
    OR (target_lga_name IS NOT NULL AND length(trim(target_lga_name)) > 0)
  ),
  CONSTRAINT promotion_targeting_content_unique UNIQUE (content_type, content_id)
);

CREATE INDEX IF NOT EXISTS idx_promotion_targeting_owner
  ON public.promotion_targeting (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_promotion_targeting_content
  ON public.promotion_targeting (content_type, content_id);

ALTER TABLE public.promotion_targeting ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners can read their promotion targeting"
  ON public.promotion_targeting;
CREATE POLICY "Owners can read their promotion targeting"
  ON public.promotion_targeting
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = owner_id);

DROP POLICY IF EXISTS "Owners can create their promotion targeting"
  ON public.promotion_targeting;
CREATE POLICY "Owners can create their promotion targeting"
  ON public.promotion_targeting
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = owner_id);

DROP POLICY IF EXISTS "Owners can update their promotion targeting"
  ON public.promotion_targeting;
CREATE POLICY "Owners can update their promotion targeting"
  ON public.promotion_targeting
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK ((select auth.uid()) = owner_id);

GRANT SELECT, INSERT, UPDATE ON public.promotion_targeting TO authenticated;
REVOKE ALL ON public.promotion_targeting FROM anon;

-- Intentionally no DELETE policy: campaign targeting history is retained.
-- IMPORTANT: do not deploy this table alone. The wallet RPCs must persist
-- targeting in the same transaction as the debit, and feed/discovery RPCs
-- must enforce audience + placement before the feature is enabled.
ROLLBACK;
