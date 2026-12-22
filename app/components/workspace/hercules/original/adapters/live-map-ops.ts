import { newestPositions, validGPS, stalePosition, liveMapPoints, companyLiveBookings } from '../../live-map-model';
import { deriveCompanyOperationalOverview, companyJobReference } from '../../../companyOperationalOverview';
import { normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../../../lib/jobs/workspaceJobStage';
import { unavailable } from '../../../AdminDashboardShared';
import type { WorkspaceDataState, WorkspaceJob } from '../../../useCompanyWorkspaceData';
import type { MapDriver, MapJob } from '../components/map/ops-map-types';
import type { LiveMapJob } from '../routes/_app/live-map';

const MOVING = ['loaded', 'collected', 'in_transit', 'on_my_way_to_delivery', 'on_site_delivery'];
const COLLECTING = ['on_my_way', 'on_my_way_to_pickup', 'on_site_pickup'];

/** Authenticated company bookings and recorded GPS only; nothing is interpolated or estimated. */
export function adaptLiveMap(data: WorkspaceDataState, jobs: WorkspaceJob[] = companyLiveBookings(data.jobs, data.companyId), now = Date.now()) {
  const jobsReady = !data.loading && !!data.companyId && !unavailable(data, ['jobs']);
  const gpsReady = jobsReady && !unavailable(data, ['drivers', 'locations']);
  const bookings = jobsReady ? jobs : [];
  const drivers = gpsReady ? data.drivers : [];
  const latest = newestPositions(gpsReady ? data.locations : []);
  const available = deriveCompanyOperationalOverview(data).availableDrivers;
  const points = liveMapPoints(drivers, gpsReady ? data.locations : [], bookings, available, true, now);

  const live: LiveMapJob[] = bookings.map((job) => {
    const status = normalizedJobStatus(job);
    const position = job.assigned_driver_id ? latest.get(job.assigned_driver_id) : undefined;
    const due = Date.parse(job.delivery_datetime ?? '');
    const delayed = Number.isFinite(due) && due < now;
    const matched = validGPS(position) && position.job_id === job.id;
    return {
      id: job.id,
      reference: companyJobReference(job),
      registration: data.vehicles.find((v) => v.id === job.vehicle_id)?.reg_plate ?? null,
      origin: job.pickup_location || job.pickup_postcode || 'Collection not set',
      destination: job.delivery_location || job.delivery_postcode || 'Delivery not set',
      driverName: job.assigned_driver_id ? data.drivers.find((d) => d.id === job.assigned_driver_id)?.display_name ?? 'Assigned driver' : null,
      vehicleType: job.vehicle_type?.replaceAll('_', ' ') ?? null,
      statusLabel: workspaceJobOperationalLabel(job),
      tone: delayed ? 'danger' : COLLECTING.includes(status) ? 'info' : 'primary',
      gps: !matched ? 'unavailable' : stalePosition(position, now) ? 'stale' : 'live',
      deliveryAt: job.delivery_datetime,
      moving: MOVING.includes(status),
      collecting: COLLECTING.includes(status),
      delayed,
    };
  });
  const byId = new Map(live.map((job) => [job.id, job]));
  const mapJobs: MapJob[] = points.flatMap((point) => {
    const job = point.jobId ? byId.get(point.jobId) : undefined;
    return job ? [{ id: job.id, reference: job.reference, origin: job.origin, destination: job.destination, lat: point.lat, lng: point.lng,
      tone: point.stale ? 'warning' as const : job.tone, label: point.stale ? job.statusLabel + ' · stale position' : job.statusLabel, recordedAt: point.timestamp ?? null }] : [];
  });
  const mapDrivers: MapDriver[] = points.flatMap((point) => point.jobId ? [] : [{ id: point.driverId, name: point.driverName, lat: point.lat, lng: point.lng, stale: !!point.stale, recordedAt: point.timestamp ?? null }]);
  return { live, mapJobs, mapDrivers, jobsReady, gpsReady };
}
