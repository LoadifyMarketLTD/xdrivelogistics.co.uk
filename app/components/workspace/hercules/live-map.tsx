'use client';

// Mounts the original Hercules Live map on authenticated XDrive jobs and recorded GPS.
import { useMemo } from 'react';
import LiveMapPage from './original/routes/_app/live-map';
import { adaptLiveMap } from './original/adapters/live-map-ops';
import './original/hercules-source-scoped.css';
import { useCompanyWorkspaceData } from '../useCompanyWorkspaceData';
import { AlertBanner } from '../WorkspaceUI';
import { JobSheet } from './company';

export default function HerculesLiveMap() {
  const data = useCompanyWorkspaceData();
  const model = useMemo(() => adaptLiveMap(data), [data]);
  return (
    <div className="hercules-original-surface" data-hercules-live-map>
      {data.error ? <AlertBanner tone="warning">{data.error}</AlertBanner> : null}
      <LiveMapPage
        live={model.live}
        mapJobs={model.mapJobs}
        mapDrivers={model.mapDrivers}
        ready={model.jobsReady}
        loading={data.loading}
        renderJobSheet={(id, close) => <JobSheet job={data.jobs.find((j) => j.id === id) ?? null} data={data} close={close} />}
      />
    </div>
  );
}
