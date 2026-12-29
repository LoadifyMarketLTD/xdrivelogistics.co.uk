CREATE OR REPLACE FUNCTION public.can_manage_company_members(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT
    _company_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND (
      COALESCE(public.active_company_membership_role(_company_id, auth.uid()) IN ('owner','admin'), false)
      OR EXISTS (
        SELECT 1
        FROM public.companies c
        WHERE c.id = _company_id
          AND c.created_by = auth.uid()
          AND COALESCE(c.status::text, '') = 'active'
      )
      OR public.is_owner(auth.uid())
    );
$function$;

DROP POLICY IF EXISTS companies_update_owner_or_admin_or_creator ON public.companies;
CREATE POLICY companies_update_owner_or_admin_or_creator
ON public.companies
FOR UPDATE
TO authenticated
USING (
  public.is_owner(auth.uid())
  OR COALESCE(public.active_company_membership_role(id, auth.uid()) IN ('owner','admin'), false)
  OR created_by = auth.uid()
)
WITH CHECK (
  public.is_owner(auth.uid())
  OR COALESCE(public.active_company_membership_role(id, auth.uid()) IN ('owner','admin'), false)
  OR created_by = auth.uid()
);

-- Replay guard (XDH-021, 2026-12-23): policies target legacy public.invites.
-- Hosted databases contain these legacy tables, so this block runs there
-- exactly as originally written. A fresh replay (Preview/branch databases)
-- does not contain them; the statements are skipped instead of creating
-- placeholder tables. Same pattern as 20260827074500.
DO $replay_guard$
BEGIN
  IF to_regclass('public.invites') IS NOT NULL THEN
DROP POLICY IF EXISTS invites_insert_company_admin ON public.invites;
CREATE POLICY invites_insert_company_admin
ON public.invites
FOR INSERT
TO authenticated
WITH CHECK (
  COALESCE(public.active_company_membership_role(company_id, auth.uid()) IN ('owner','admin'), false)
);

DROP POLICY IF EXISTS invites_select_owner_or_company_admin ON public.invites;
CREATE POLICY invites_select_owner_or_company_admin
ON public.invites
FOR SELECT
TO authenticated
USING (
  public.is_owner(auth.uid())
  OR COALESCE(public.active_company_membership_role(company_id, auth.uid()) IN ('owner','admin'), false)
);

DROP POLICY IF EXISTS invites_update_owner_or_company_admin ON public.invites;
CREATE POLICY invites_update_owner_or_company_admin
ON public.invites
FOR UPDATE
TO authenticated
USING (
  public.is_owner(auth.uid())
  OR COALESCE(public.active_company_membership_role(company_id, auth.uid()) IN ('owner','admin'), false)
)
WITH CHECK (
  public.is_owner(auth.uid())
  OR COALESCE(public.active_company_membership_role(company_id, auth.uid()) IN ('owner','admin'), false)
);
  END IF;
END;
$replay_guard$;

-- Replay guard (XDH-021, 2026-12-23): policy targets legacy public.workspace_switch_audit.
-- Hosted databases contain these legacy tables, so this block runs there
-- exactly as originally written. A fresh replay (Preview/branch databases)
-- does not contain them; the statements are skipped instead of creating
-- placeholder tables. Same pattern as 20260827074500.
DO $replay_guard$
BEGIN
  IF to_regclass('public.workspace_switch_audit') IS NOT NULL THEN
DROP POLICY IF EXISTS workspace_audit_select_company_member ON public.workspace_switch_audit;
CREATE POLICY workspace_audit_select_company_member
ON public.workspace_switch_audit
FOR SELECT
TO authenticated
USING (
  target_company_id IS NULL
  OR public.active_company_membership_role(target_company_id, auth.uid()) IS NOT NULL
);
  END IF;
END;
$replay_guard$;
