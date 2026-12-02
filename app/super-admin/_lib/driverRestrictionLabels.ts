/** Commercial labels for the existing backend restriction codes. */
export function driverRestrictionLabel(code: string): string {
  const labels: Record<string, string> = {
    driver_account_not_active: 'Driver account is not active',
    driver_app_access_disabled: 'Driver app access is disabled',
    commercial_bidding_not_permitted: 'Commercial bidding is not enabled',
    driver_user_identity_missing: 'Driver user identity is missing',
    driver_company_context_missing: 'Driver company association is missing',
    verified_driver_identity_missing: 'Verified driver identity requires review',
    driver_onboarding_not_approved: 'Driver onboarding approval is outstanding',
    driver_personal_compliance_not_current: 'Required onboarding documents are not current',
    driver_company_not_active: 'Associated company is not active',
    driver_company_membership_not_active: 'Driver company membership is not active',
    canonical_vehicle_missing: 'An active assigned vehicle is required',
    canonical_vehicle_company_mismatch: 'Assigned vehicle company requires review',
    'vehicle_document_missing_or_invalid:mot': 'Assigned vehicle MOT evidence requires review',
    'vehicle_document_missing_or_invalid:insurance': 'Assigned vehicle motor insurance requires review',
    'driver_document_missing_or_invalid:cpccard': 'Applicable Driver CPC evidence requires review',
  };
  return labels[code] ?? 'Additional backend restriction requires review';
}