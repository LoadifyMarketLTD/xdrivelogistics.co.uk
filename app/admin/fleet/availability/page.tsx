'use client';
import OriginalAvailability from '../../../components/workspace/hercules/original/routes/_app/availability';
import { AvailabilityOpsProvider } from '../../../components/workspace/hercules/original/adapters/availability-ops';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

export default function FleetAvailabilityPage() {
  return <div className="hercules-original-surface">
    <AvailabilityOpsProvider><OriginalAvailability /></AvailabilityOpsProvider>
  </div>;
}