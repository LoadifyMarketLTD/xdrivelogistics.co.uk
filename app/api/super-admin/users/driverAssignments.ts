import { vehicleRegistrationLabel } from '../../../super-admin/_lib/fleetIdentity';

type VehicleRow = { id: string; assigned_driver_id: string | null; company_id: string | null; registration?: unknown; reg_plate?: unknown; reg?: unknown };
type AssignmentRead = (from: number, to: number) => PromiseLike<{ data: VehicleRow[] | null; count: number | null; error: { message: string } | null }>;

/** Read every assignment for the requested driver page; never infer assignments from registration. */
export async function readDriverAssignments(read: AssignmentRead) {
  const vehicles: VehicleRow[] = [];
  let count: number | null = null;
  for (let offset = 0; ; offset += 500) {
    const result = await read(offset, offset + 499);
    if (result.error) throw new Error(result.error.message?.trim() || 'Vehicle assignments could not be loaded.');
    if (typeof result.count !== 'number' || !Number.isSafeInteger(result.count) || result.count < 0 || (count !== null && result.count !== count)) throw new Error('Vehicle assignment counts changed or are unavailable. Please refresh.');
    count = result.count;
    if ((result.data?.length ?? 0) !== Math.max(0, Math.min(500, count - offset))) throw new Error('Vehicle assignments returned an incomplete page. Please refresh.');
    vehicles.push(...(result.data ?? []));
    if (offset + 500 >= count) return vehicles;
  }
}

export function assignmentsForDriver(driver: { id: unknown; company_id: unknown }, vehicles: VehicleRow[]) {
  return vehicles.filter(vehicle => vehicle.assigned_driver_id === driver.id).map(vehicle => ({
    id: vehicle.id,
    registration: vehicleRegistrationLabel(vehicle),
    company_id: vehicle.company_id,
    company_mismatch: (vehicle.company_id ?? null) !== (driver.company_id ?? null),
  }));
}