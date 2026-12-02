export type FleetEvidence = {
  status?: string | null;
  verification_status?: string | null;
  expiry_date?: string | null;
  file_path?: string | null;
};

/** Submitted evidence is not a verdict on all applicable resource requirements. */
export function summariseFleetEvidence(records: FleetEvidence[], today: string) {
  const summary = { total: records.length, verifiedCurrent: 0, expired: 0, pending: 0, rejected: 0, unavailable: 0 };
  for (const record of records) {
    const status = (record.verification_status ?? record.status ?? '').toLowerCase();
    const expiry = record.expiry_date?.slice(0, 10);
    if (expiry && /^\d{4}-\d{2}-\d{2}$/.test(expiry) && expiry < today) summary.expired++;
    else if (status === 'expired') summary.expired++;
    else if (status === 'rejected') summary.rejected++;
    else if (['pending', 'unverified', 'under_review'].includes(status)) summary.pending++;
    else if (['approved', 'verified'].includes(status) && record.file_path?.trim() && (!expiry || /^\d{4}-\d{2}-\d{2}$/.test(expiry))) summary.verifiedCurrent++;
    else summary.unavailable++;
  }
  return summary;
}