/** Resolve display identity within one stored vehicle record; never merge vehicles by plate. */
export function vehicleRegistrationLabel(row: { registration?: unknown; reg_plate?: unknown; reg?: unknown }): string {
  for (const value of [row.registration, row.reg_plate, row.reg]) {
    if (typeof value === 'string' && value.trim()) return value.trim().toUpperCase();
  }
  return 'Not recorded';
}
/** Preserve the authoritative display/full/name/email fallback without inventing a driver identity. */
export function driverIdentityLabel(row: { display_name?: unknown; full_name?: unknown; name?: unknown; email?: unknown }): string {
  for (const value of [row.display_name, row.full_name, row.name, row.email]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return 'Unknown Driver';
}