export type OperationalDriverStatus = 'online' | 'busy' | 'offline' | 'sold';

const DRIVER_APPEARANCE = {
  online: { color: '#1F7A3D', textColor: '#FFFFFF', label: 'AVAILABLE', glyph: 'A' },
  busy: { color: '#F59E0B', textColor: '#0A234F', label: 'BUSY', glyph: 'B' },
  offline: { color: '#C62828', textColor: '#FFFFFF', label: 'OFFLINE', glyph: 'O' },
  sold: { color: '#4B5563', textColor: '#FFFFFF', label: 'UNAVAILABLE', glyph: 'U' },
} as const;

export function operationalDriverAppearance(status: OperationalDriverStatus) {
  return DRIVER_APPEARANCE[status];
}

export function operationalMarkerSize(isCoarsePointer: boolean): number {
  return isCoarsePointer ? 44 : 28;
}

export function isValidMapPoint(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90
    && typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180;
}
