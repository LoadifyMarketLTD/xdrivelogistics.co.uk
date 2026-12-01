/** Resolve display identity within one stored vehicle record; never merge vehicles by plate. */
export function vehicleRegistrationLabel(row: { registration?: unknown; reg_plate?: unknown; reg?: unknown }): string {
  for (const value of [row.registration, row.reg_plate, row.reg]) {
    if (typeof value === 'string' && value.trim()) return value.trim().toUpperCase();
  }
  return 'Not recorded';
}