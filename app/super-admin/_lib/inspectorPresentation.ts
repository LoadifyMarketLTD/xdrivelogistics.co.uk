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
  'operational_status', 'vehicle_status', 'location_source', 'onboarding_status', 'onboarding_step', 'onboarding_risk']);
export function displayValue(entry?: {key:string; value:string}, currency?: string) {
  if (!entry?.value || entry.value === '—') return 'Not recorded';
  if (/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(entry.value)) return formatRecordedDate(entry.value);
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
  if (stateFields.has(entry.key) || ['vehicle_type','company_type','workspace_mode','current_step','payment_status','invoice_status','delivery_state','risk_status','exchange_visibility','origin'].includes(entry.key)) return entry.value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  return entry.value;
}
