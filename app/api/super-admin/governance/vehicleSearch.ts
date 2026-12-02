/** Generate only safe registration predicates; normalize spaces without changing stored identity. */
export function vehicleRegistrationSearch(value: string | null): string | null {
  if (!value?.trim()) return null;
  if (value.length > 32 || !/^[a-zA-Z0-9\s-]+$/.test(value)) throw new Error('Enter a registration using letters, numbers, spaces or hyphens.');
  const compact = value.replace(/[\s-]/g, '').toUpperCase();
  if (!compact || compact.length > 16) throw new Error('Enter a registration of up to 16 letters and numbers.');
  const pattern = /^[A-Z]{2}\d{2}[A-Z]{3}$/.test(compact) ? `${compact.slice(0, 4)}%${compact.slice(4)}` : compact;
  return ['registration', 'reg_plate', 'reg'].map(column => `${column}.ilike.%${pattern}%`).join(',');
}