const londonDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London', day: '2-digit', month: 'short', year: 'numeric',
});
const londonTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London', day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
});

export function formatRecordedDate(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Not recorded';
  if (value.length === 10) return londonDate.format(date);
  // ICU versions in Node and Chromium can spell the same UK zone GMT or GMT+0.
  // Normalize zone labels, not the instant or the London-local wall time.
  return londonTime.formatToParts(date).map(part => part.type === 'timeZoneName'
    ? (/^(?:GMT|UTC)(?:[+-]0{1,2}(?::00)?)?$/.test(part.value) ? 'GMT'
      : /^(?:GMT|UTC)\+0?1(?::00)?$/.test(part.value) ? 'BST' : part.value)
    : part.value).join('');
}

const stateFields = new Set(['account_type', 'status', 'profile_status', 'profile_role', 'driver_type', 'availability',
  'operational_status', 'vehicle_status', 'location_source', 'onboarding_status', 'onboarding_step', 'onboarding_risk', 'job_status', 'state', 'step', 'settlement_method']);
export function displayValue(entry?: {key:string; value:string}, currency?: string) {
  if (!entry?.value || entry.value === '—') return 'Not recorded';
  if (/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(entry.value)) return formatRecordedDate(entry.value);
  if (entry.key === 'completion' && /^\d+(?:\.\d+)?$/.test(entry.value)) return entry.value+'%';
  if (entry.value === '[]') return entry.key === 'equipment' ? 'No equipment recorded' : 'None recorded';
  if (entry.key === 'equipment') {
    try {
      const items: unknown = JSON.parse(entry.value);
      if (Array.isArray(items) && items.every(item => typeof item === 'string')) return items.map(item => item.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase())).join(', ') || 'No equipment recorded';
    } catch { /* Preserve unrecognised source values. */ }
  }
  if (currency && /^[A-Z]{3}$/.test(currency) && /^(amount|net|net_amount|vat_amount|total|total_amount|agreed_rate|rate)$/.test(entry.key) && /^-?\d+(\.\d+)?$/.test(entry.value)) {
    try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(Number(entry.value)); } catch { /* Preserve source value. */ }
  }
  if (['blockers','review_signals'].includes(entry.key)) return entry.value.split(', ').map(securitySignalLabel).join(' · ');
  if (['secure_state','credential_state','case_type'].includes(entry.key)) return entry.value.replaceAll('_',' ').replace(/\b\w/g,letter=>letter.toUpperCase());
  if (entry.key === 'cargo_value' && /^-?\d+(\.\d+)?$/.test(entry.value)) return new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(Number(entry.value));
  if (stateFields.has(entry.key) || ['vehicle_type','company_type','workspace_mode','current_step','payment_status','invoice_status','delivery_state','risk_status','exchange_visibility','origin'].includes(entry.key)) return entry.value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  return entry.value;
}

const securitySignalLabels: Record<string,string> = {
  execution_driver_not_assigned: 'No driver assigned for execution',
  credential_verification_unavailable: 'Credential verification unavailable',
  job_vehicle_differs_from_canonical_driver_vehicle: 'Job vehicle differs from assigned driver vehicle',
  required_pod_evidence_missing: 'Required proof of delivery missing',
  high_value_goods: 'High Value Goods',
  cargo_value_declared: 'Cargo value declared',
  direct_delivery: 'Direct Delivery',
  pod_required: 'Proof of Delivery Required',
  requested_documents: 'Documents requested',
  execution_tracking_not_present: 'Tracking Evidence Missing',
  driver_not_found: 'Driver record missing',
  driver_account_not_active: 'Driver account not active',
  driver_app_access_disabled: 'Application access disabled',
  commercial_bidding_not_permitted: 'Commercial bidding not permitted',
  driver_user_identity_missing: 'Driver user identity missing',
  driver_company_context_missing: 'Driver company context missing',
  verified_driver_identity_missing: 'Verified driver identity missing',
  driver_onboarding_not_approved: 'Driver onboarding not approved',
  driver_personal_compliance_not_current: 'Personal compliance not current',
  driver_company_not_active: 'Driver company not active',
  driver_company_membership_not_active: 'Driver company membership not active',
  canonical_vehicle_missing: 'Assigned vehicle missing',
  canonical_vehicle_ambiguous: 'Multiple active assigned vehicles',
  canonical_vehicle_company_mismatch: 'Assigned vehicle company mismatch',
};
const eligibilityLabels: Record<string,string> = {
  accountActive: 'Account active',
  appAccess: 'Application access',
  commercialBidEnabled: 'Commercial bidding permission',
  identityVerified: 'Identity verified',
  onboardingApproved: 'Onboarding approved',
  personalComplianceValid: 'Personal compliance valid',
  companyActive: 'Company active',
  membershipActive: 'Company membership active',
  canonicalVehiclePresent: 'Assigned vehicle present',
  canonicalVehicleUnambiguous: 'Single canonical vehicle',
  vehicleActive: 'Vehicle active',
  vehicleComplianceValid: 'Vehicle compliance valid',
};
export function securitySignalLabel(value: string): string {
  if (Object.prototype.hasOwnProperty.call(securitySignalLabels,value)) return securitySignalLabels[value];
  const prefix='vehicle_document_missing_or_invalid:';
  if(value.startsWith(prefix)) {
    const document=value.slice(prefix.length);
    const label=document==='mot'?'MOT':document==='insurance'?'Insurance':document;
    return 'Vehicle document missing or invalid: '+label;
  }
  return value;
}
export function eligibilityCheckRows(raw: string): {key:string;label:string;value:string}[] | null {
  try {
    const parsed:unknown=JSON.parse(raw);
    if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))return null;
    return Object.entries(parsed).map(([key,value])=>({
      key,label:Object.prototype.hasOwnProperty.call(eligibilityLabels,key)?eligibilityLabels[key]:key,
      value:typeof value==='boolean'?(key==='appAccess'||key==='commercialBidEnabled'?(value?'Enabled':'Disabled'):(value?'Yes':'No')):value==null?'Not recorded':typeof value==='string'?value:JSON.stringify(value),
    }));
  } catch {return null;}
}

/** Keep explicit copy affordances for references and useful text, not repetitive flags or counts.
 * The displayed values remain selectable; the canonical source is not changed. */
export function shouldShowFieldCopy(entry: {key:string;value:string;copyValue?:string|null}): boolean {
  if (!entry.copyValue || !entry.copyValue.trim() || entry.key==='eligibility_checks') return false;
  if (/(?:^|_)(?:id|ref|reference|number|registration|postcode|vin|email|phone)(?:_|$)/i.test(entry.key)) return true;
  if (/^(?:yes|no|true|false|none|not recorded|—)$/i.test(entry.value.trim())) return false;
  if (/^-?\d+(?:\.\d+)?$/.test(entry.value.trim())) return false;
  if (stateFields.has(entry.key) || ['family','doc_type','vehicle_type','company_type','current_step','risk_status','origin','provider','exchange_visibility'].includes(entry.key) || /(?:^|_)(?:status|state)$/.test(entry.key)) return false;
  return true;
}
