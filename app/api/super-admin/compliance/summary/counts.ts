export const complianceSources = [
  { table: 'driver_documents', status: 'status' },
  { table: 'vehicle_documents', status: 'status' },
  { table: 'company_documents', status: 'status' },
  { table: 'driver_identity_documents', status: 'verification_status' },
] as const;
export const complianceCountKinds = ['total', 'approved', 'pending', 'rejected', 'expired', 'expiring_soon'] as const;
export type ComplianceCountKind = typeof complianceCountKinds[number];
export type ComplianceCountSource = typeof complianceSources[number];

export async function loadComplianceCounts(
  read: (source: ComplianceCountSource, kind: ComplianceCountKind) => PromiseLike<{ count: number | null; error: { message: string } | null }>,
) {
  const values = await Promise.all(complianceSources.map(async source => Promise.all(complianceCountKinds.map(async kind => {
    const result = await read(source, kind);
    if (result.error) throw new Error(result.error.message);
    if (typeof result.count !== 'number' || !Number.isSafeInteger(result.count) || result.count < 0) throw new Error('Exact compliance counts are unavailable.');
    return result.count;
  }))));
  return Object.fromEntries(complianceCountKinds.map((kind, index) => [kind, values.reduce((sum, row) => sum + row[index], 0)])) as Record<ComplianceCountKind, number>;
}
