'use client';

import type { DriverComplianceAssessment } from '@/app/api/super-admin/fleet/compliance/driverAssessment';
import { documentLabel } from '@/app/super-admin/_lib/documentLabels';
import { driverRestrictionLabel } from '@/app/super-admin/_lib/driverRestrictionLabels';
import { SuperAdminStatusBadge } from './SuperAdminEnterprisePrimitives';


export default function DriverComplianceAssessmentCell({ assessment, compact = false }: { assessment?: DriverComplianceAssessment | null; compact?: boolean }) {
  if (!assessment) return <SuperAdminStatusBadge tone="neutral" label="Eligibility unavailable" />;
  const eligibility = assessment.operationalEligibility;
  const personal = assessment.personalRequirements;
  const personalSummary = personal.state === 'reported' ? `Outstanding personal requirements: ${personal.missing.length}` : personal.state === 'no_matching_dossier' ? 'No matching onboarding dossier' : 'Personal requirements unavailable';
  return <div className="min-w-0 break-words">
    <SuperAdminStatusBadge tone={eligibility.state === 'eligible' ? 'success' : eligibility.state === 'blocked' ? 'warning' : 'neutral'} label={eligibility.state === 'eligible' ? 'Operationally eligible' : eligibility.state === 'blocked' ? 'Operational restrictions' : 'Eligibility unavailable'} />
    {!compact && <div>{personalSummary}</div>}
    {(personal.missing.length > 0 || eligibility.blockers.length > 0 || (compact && personal.state !== 'reported')) && <details className="min-w-0"><summary className="cursor-pointer py-2 font-medium">Review requirements</summary><div className="grid gap-2 pb-2">
      {compact && <div>{personalSummary}</div>}
      {personal.missing.map((item, index) => <div key={`${item.doc_type}:${index}`}><strong>{documentLabel(item.doc_type, item.document_family)}</strong><div>{item.reason}</div></div>)}
      {eligibility.blockers.map((blocker, index) => <div key={`${blocker}:${index}`}>{driverRestrictionLabel(blocker)}</div>)}
    </div></details>}
  </div>;
}