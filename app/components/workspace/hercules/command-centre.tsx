'use client';

// Mounts the original Hercules Command centre on authenticated XDrive records.
import { useMemo } from 'react';
import CommandCentrePage from './original/routes/_app/command-centre';
import { adaptCommandCentre } from './original/adapters/command-centre-ops';
import './original/hercules-source-scoped.css';
import { revenueWindow } from './company-metrics';
import { JobSheet, useAgreements, useCompanyInsurance } from './company';
import { useCompanyWorkspaceData } from '../useCompanyWorkspaceData';
import { unavailable } from '../AdminDashboardShared';

export default function HerculesCommandCentre() {
  const data = useCompanyWorkspaceData();
  const window = revenueWindow(data.jobs, data.companyId);
  const jobsReady = !data.loading && !!data.companyId && !unavailable(data, ['jobs']);
  const agreements = useAgreements(data.companyId, jobsReady && !window.undated ? window.jobs.map((j) => j.id).sort() : null, data.jobs);
  const documents = useCompanyInsurance(data.companyId, data.jobs);
  const model = useMemo(() => adaptCommandCentre(data, agreements, documents), [data, agreements, documents]);
  return (
    <div className="hercules-original-surface" data-hercules-command-centre>
      <CommandCentrePage model={model} renderJobSheet={(id, close) => <JobSheet job={data.jobs.find((j) => j.id === id) ?? null} data={data} close={close} />} />
    </div>
  );
}
