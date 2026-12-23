-- ============================================================================
-- XDrive Preview reconciliation, part 1: enum types
-- Generated from the Production catalogue exports (no row data, no secrets):
--   Hercules-862-production-schema.json   sha256 e85a7f2f69f05f50b188c3537eb42cb42f9ef314d942e70ad0906e342f5331f3
--   production-extended-metadata.json     sha256 9d1f2492132d18d291cf3579602ffde2fd1df56fc309b3f463a99783246f6b50
--   production-functions-public-private   sha256 950fa2e04837f1fede34f16feeace060410211711a1801aa626fb7664dc784a8
-- Cross-checked against Hercules-862-preview-schema-post-replay.json
--   sha256 a111523aa29f6bf91c05d9dcafc664c1cafabf9ab4f6a67ef464210d41e78153 and preview-reconciliation-diff.json sha256 d99d6d9b09ea3decad42077395e48218e90803b838d43270d2baebc40c8a13e0.
--
--   production-function-acl.json          sha256 80d5dd98f24efeec840fb4b12d170a895128e3611b05e6161e03eaf5a194a24b
--   production-table-grants.json          sha256 58d2565f72bd93004c53a14d31710426008e85053148eaad694ce53f5a21d569
--
-- Production safety (fail-closed): the migration runs only when ALL hold:
--   * no Production-only CRM tables;
--   * app_settings.supabase_project_ref = iekhrgbgurzkqhqmbody (Preview);
--   * the Production reference appears nowhere in app_settings;
--   * every auth.users email ends in @example.com and there are at most
--     20 accounts (Preview's synthetic set).
-- Otherwise it raises a WARNING with the reason and changes nothing.
-- It must be validated and applied by the XDrive team in Preview only.
-- Line endings: LF.
-- ============================================================================

-- Enum labels are added in their own migration because PostgreSQL forbids
-- using a newly added label in the same transaction (part 2 sets defaults
-- such as 'draft'::invoice_status). Extra Preview-only labels cannot be
-- removed safely and are kept; part 2 reports them.
DO $xrdo$
DECLARE
  v_is_production boolean; v_reason text; v_marker bigint; v_prod_mentions bigint; v_users bigint; v_real bigint;
  v_type text;
  v_labels text[];
  v_i integer;
  v_existing text[];
  v_anchor text;
BEGIN
  v_reason := NULL;
  IF to_regclass('public.crm_prospect_organisations') IS NOT NULL THEN
    v_reason := 'Production-only CRM tables are present';
  ELSIF to_regclass('public.app_settings') IS NULL THEN
    v_reason := 'public.app_settings is missing, so the environment marker cannot be read';
  ELSE
    EXECUTE 'SELECT count(*) FILTER (WHERE key = ''supabase_project_ref'' AND btrim(value) = ''iekhrgbgurzkqhqmbody''),
                    count(*) FILTER (WHERE strpos(value, ''jqxlauexhkonixtjvljw'') > 0 OR strpos(key, ''jqxlauexhkonixtjvljw'') > 0)
             FROM public.app_settings' INTO v_marker, v_prod_mentions;
    IF v_prod_mentions > 0 THEN
      v_reason := 'the Production project reference appears in app_settings';
    ELSIF v_marker <> 1 THEN
      v_reason := 'app_settings.supabase_project_ref is not the Preview reference iekhrgbgurzkqhqmbody';
    END IF;
  END IF;
  IF v_reason IS NULL THEN
    IF to_regclass('auth.users') IS NULL THEN
      v_reason := 'auth.users is missing';
    ELSE
      EXECUTE 'SELECT count(*), count(*) FILTER (WHERE email IS NULL OR lower(email) !~ ''@example[.]com$'') FROM auth.users'
        INTO v_users, v_real;
      IF v_real > 0 THEN
        v_reason := v_real || ' account(s) outside the synthetic @example.com set exist';
      ELSIF v_users > 20 THEN
        v_reason := v_users || ' accounts exceed the synthetic Preview set';
      END IF;
    END IF;
  END IF;
  v_is_production := v_reason IS NOT NULL;
  IF v_is_production THEN
    RAISE WARNING 'XDrive reconciliation (enums) refused: %. Nothing changed.', v_reason;
    RETURN;
  END IF;
  FOR v_type, v_labels IN SELECT * FROM (VALUES
    ($xr$cargo_type$xr$, ARRAY[$xr$documents$xr$, $xr$packages$xr$, $xr$pallets$xr$, $xr$furniture$xr$, $xr$equipment$xr$, $xr$other$xr$, $xr$parcels$xr$, $xr$machinery$xr$, $xr$retail_goods$xr$, $xr$mixed_freight$xr$, $xr$adr_goods$xr$, $xr$temperature_controlled_freight$xr$]::text[]),
    ($xr$company_member_role$xr$, ARRAY[$xr$admin$xr$, $xr$driver$xr$]::text[]),
    ($xr$company_role$xr$, ARRAY[$xr$owner$xr$, $xr$admin$xr$, $xr$dispatcher$xr$, $xr$viewer$xr$]::text[]),
    ($xr$company_status$xr$, ARRAY[$xr$draft$xr$, $xr$pending_review$xr$, $xr$approved$xr$, $xr$rejected$xr$, $xr$suspended$xr$, $xr$pending_approval$xr$, $xr$inactive$xr$, $xr$active$xr$]::text[]),
    ($xr$doc_status$xr$, ARRAY[$xr$pending$xr$, $xr$approved$xr$, $xr$rejected$xr$, $xr$expired$xr$]::text[]),
    ($xr$invite_status$xr$, ARRAY[$xr$sent$xr$, $xr$accepted$xr$, $xr$expired$xr$, $xr$revoked$xr$]::text[]),
    ($xr$invoice_payment_status$xr$, ARRAY[$xr$unpaid$xr$, $xr$partially_paid$xr$, $xr$paid$xr$, $xr$overdue$xr$, $xr$disputed$xr$, $xr$refunded$xr$]::text[]),
    ($xr$invoice_status$xr$, ARRAY[$xr$draft$xr$, $xr$sent$xr$, $xr$paid$xr$, $xr$void$xr$, $xr$overdue$xr$, $xr$Submitted$xr$, $xr$Approved$xr$, $xr$Disputed$xr$, $xr$Pending$xr$]::text[]),
    ($xr$job_status$xr$, ARRAY[$xr$draft$xr$, $xr$posted$xr$, $xr$assigned$xr$, $xr$in_progress$xr$, $xr$delivered$xr$, $xr$cancelled$xr$, $xr$OPEN$xr$, $xr$open$xr$, $xr$completed$xr$, $xr$on_my_way$xr$, $xr$on_site_pickup$xr$, $xr$loaded$xr$, $xr$on_site_delivery$xr$]::text[]),
    ($xr$load_type$xr$, ARRAY[$xr$parcels$xr$, $xr$pallets$xr$, $xr$mixed$xr$, $xr$documents$xr$, $xr$furniture$xr$, $xr$fragile$xr$, $xr$adr$xr$, $xr$refrigerated$xr$, $xr$other$xr$]::text[]),
    ($xr$member_role$xr$, ARRAY[$xr$owner$xr$, $xr$admin$xr$, $xr$dispatcher$xr$, $xr$driver$xr$, $xr$accounting$xr$, $xr$viewer$xr$]::text[]),
    ($xr$membership_status$xr$, ARRAY[$xr$invited$xr$, $xr$active$xr$, $xr$suspended$xr$]::text[]),
    ($xr$payment_method$xr$, ARRAY[$xr$bank_transfer$xr$, $xr$card$xr$, $xr$cash$xr$, $xr$other$xr$]::text[]),
    ($xr$privilege_type$xr$, ARRAY[$xr$DELETE$xr$, $xr$INSERT$xr$, $xr$SELECT$xr$, $xr$UPDATE$xr$]::text[]),
    ($xr$status_enum$xr$, ARRAY[$xr$active$xr$, $xr$inactive$xr$, $xr$suspended$xr$]::text[]),
    ($xr$tracking_event_type$xr$, ARRAY[$xr$created$xr$, $xr$allocated$xr$, $xr$driver_en_route$xr$, $xr$arrived_pickup$xr$, $xr$collected$xr$, $xr$in_transit$xr$, $xr$arrived_delivery$xr$, $xr$delivered$xr$, $xr$failed$xr$, $xr$cancelled$xr$, $xr$note$xr$, $xr$awarded$xr$, $xr$on_my_way_to_pickup$xr$, $xr$on_site_pickup$xr$, $xr$loaded$xr$, $xr$on_my_way_to_delivery$xr$, $xr$on_site_delivery$xr$, $xr$completed$xr$]::text[]),
    ($xr$user_role$xr$, ARRAY[$xr$owner$xr$, $xr$broker$xr$, $xr$company_admin$xr$, $xr$driver$xr$]::text[]),
    ($xr$user_status$xr$, ARRAY[$xr$pending$xr$, $xr$active$xr$, $xr$blocked$xr$]::text[]),
    ($xr$vehicle_type$xr$, ARRAY[$xr$small_van$xr$, $xr$medium_van$xr$, $xr$large_van$xr$, $xr$luton$xr$, $xr$7_5t$xr$, $xr$artic$xr$, $xr$any$xr$, $xr$swb_van$xr$, $xr$mwb_van$xr$, $xr$lwb_van$xr$, $xr$xlwb_van$xr$, $xr$luton_tail_lift$xr$, $xr$curtainside_van$xr$, $xr$truck_3_5t$xr$, $xr$truck_5t$xr$, $xr$truck_12t$xr$, $xr$truck_26t$xr$, $xr$artic_44t_curtainsider$xr$, $xr$artic_44t_box_trailer$xr$, $xr$artic_44t_flatbed$xr$, $xr$artic_44t_refrigerated$xr$, $xr$artic_44t_double_deck$xr$, $xr$hiab$xr$, $xr$moffett$xr$, $xr$adr_vehicle$xr$, $xr$refrigerated_vehicle$xr$, $xr$temperature_controlled_vehicle$xr$, $xr$hgv$xr$, $xr$bicycle$xr$, $xr$motorbike$xr$, $xr$car$xr$, $xr$van_small$xr$, $xr$van_large$xr$, $xr$truck_7_5t$xr$, $xr$truck_18t$xr$]::text[])
  ) AS e(t, l) LOOP
    IF to_regtype('public.' || quote_ident(v_type)) IS NULL THEN
      EXECUTE format('CREATE TYPE public.%I AS ENUM (%s)', v_type,
        (SELECT string_agg(quote_literal(x), ', ' ORDER BY o) FROM unnest(v_labels) WITH ORDINALITY u(x, o)));
      CONTINUE;
    END IF;
    IF (SELECT typtype FROM pg_type WHERE oid = to_regtype('public.' || quote_ident(v_type))) <> 'e' THEN
      RAISE EXCEPTION 'public.% exists in Preview but is not an enum; reconcile manually.', v_type;
    END IF;
    FOR v_i IN 1 .. array_length(v_labels, 1) LOOP
      SELECT array_agg(enumlabel ORDER BY enumsortorder) INTO v_existing
      FROM pg_enum WHERE enumtypid = to_regtype('public.' || quote_ident(v_type));
      CONTINUE WHEN v_labels[v_i] = ANY (v_existing);
      IF v_i > 1 THEN
        EXECUTE format('ALTER TYPE public.%I ADD VALUE IF NOT EXISTS %L AFTER %L', v_type, v_labels[v_i], v_labels[v_i - 1]);
      ELSE
        SELECT l INTO v_anchor FROM unnest(v_labels[2:]) l WHERE l = ANY (v_existing) LIMIT 1;
        IF v_anchor IS NULL THEN
          EXECUTE format('ALTER TYPE public.%I ADD VALUE IF NOT EXISTS %L', v_type, v_labels[v_i]);
        ELSE
          EXECUTE format('ALTER TYPE public.%I ADD VALUE IF NOT EXISTS %L BEFORE %L', v_type, v_labels[v_i], v_anchor);
        END IF;
      END IF;
    END LOOP;
  END LOOP;
END
$xrdo$;
