-- Schema reconciliation for public.companies.
-- Hosted production carries these columns from manual repairs that were never
-- captured in a migration (see 039_schema_reconciliation.sql for legal_name and
-- trading_name). Current application code reads or writes them:
--   legal_name, trading_name : invoice enrichment trigger (fn_enrich_invoice_on_job_completion),
--                              role settings, super-admin inspect
--   description              : role settings, super-admin company 360
--   logo_url                 : invoice PDF context
--   review_notes, reviewed_by, reviewed_at : super-admin company 360
-- A fresh replay (Preview/branch databases) lacks them, so those reads fail at
-- runtime with 42703. ADD COLUMN IF NOT EXISTS is a no-op where they exist
-- (production), adds nullable columns with no defaults, constraints, policies
-- or grants, and changes no data. companies.website is reconciled earlier, in
-- 20261003222500, because that migration's backfill writes it.

begin;

alter table public.companies
  add column if not exists legal_name text,
  add column if not exists trading_name text,
  add column if not exists description text,
  add column if not exists logo_url text,
  add column if not exists review_notes text,
  add column if not exists reviewed_by uuid,
  add column if not exists reviewed_at timestamptz;

commit;
