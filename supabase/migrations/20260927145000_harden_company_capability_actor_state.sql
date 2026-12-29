BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

-- has_capability() is used by the companies UPDATE RLS policy. Keep the
-- existing role/override model, but bind authority to an active actor profile,
-- active legacy member row and active company.
-- Replay guard (XDH-021, 2026-12-23): has_capability reads legacy company_members and capability tables.
-- Hosted databases contain these legacy tables, so this block runs there
-- exactly as originally written. A fresh replay (Preview/branch databases)
-- does not contain them; the statements are skipped instead of creating
-- placeholder tables. Same pattern as 20260827074500.
DO $replay_guard$
BEGIN
  IF to_regclass('public.company_members') IS NOT NULL
     AND to_regclass('public.company_role_capabilities') IS NOT NULL
     AND to_regclass('public.member_capability_overrides') IS NOT NULL THEN
EXECUTE $ddl$
CREATE OR REPLACE FUNCTION public.has_capability(
  _company_id uuid,
  _capability text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  WITH me AS (
    SELECT cm.id, cm.company_role
    FROM public.company_members cm
    JOIN public.companies c
      ON c.id = cm.company_id
    JOIN public.profiles p
      ON p.user_id = cm.user_id
    WHERE cm.company_id = _company_id
      AND cm.user_id = auth.uid()
      AND COALESCE(cm.is_active, true) = true
      AND COALESCE(c.status::text, '') = 'active'
      AND COALESCE(p.status::text, '') = 'active'
    LIMIT 1
  ),
  role_allow AS (
    SELECT 1
    FROM me
    JOIN public.company_role_capabilities crc
      ON crc.company_role = me.company_role
     AND crc.capability_key = _capability
    LIMIT 1
  ),
  override_decision AS (
    SELECT mco.is_allowed
    FROM me
    JOIN public.member_capability_overrides mco
      ON mco.company_member_id = me.id
     AND mco.capability_key = _capability
    LIMIT 1
  )
  SELECT COALESCE(
    (SELECT is_allowed FROM override_decision),
    EXISTS (SELECT 1 FROM role_allow),
    false
  );
$function$;
$ddl$;

REVOKE ALL ON FUNCTION public.has_capability(uuid, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_capability(uuid, text)
TO authenticated, service_role;

  END IF;
END;
$replay_guard$;

COMMIT;

NOTIFY pgrst, 'reload schema';
