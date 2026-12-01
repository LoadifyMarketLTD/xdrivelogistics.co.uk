-- Company onboarding must not require a second policy for driver-owned vehicles.
-- The vehicle-specific insurance and roadworthiness gates are unchanged.
DO $migration$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM public.compliance_document_requirements
  WHERE account_type IN ('fleet_courier','fleet_operator')
    AND document_family='company' AND doc_type='vehicle_insurance' AND active=true;
  IF n<>2 THEN RAISE EXCEPTION 'Unexpected fleet insurance matrix: %',n; END IF;

  UPDATE public.compliance_document_requirements
  SET required=false,
      notes='Conditional company-level policy evidence. Driver-owned vehicles may use their own suitable motor insurance. Each vehicle still requires verified current cover for its driver and intended transport activity before operational use.',
      updated_at=now()
  WHERE account_type IN ('fleet_courier','fleet_operator')
    AND document_family='company' AND doc_type='vehicle_insurance' AND active=true;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>2 THEN RAISE EXCEPTION 'Fleet insurance matrix update mismatch'; END IF;
END
$migration$;
