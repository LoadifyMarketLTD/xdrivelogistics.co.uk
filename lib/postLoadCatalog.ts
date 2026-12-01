import { VEHICLE_GROUPS } from './vehicleTypes';

export const POST_LOAD_VEHICLES = VEHICLE_GROUPS.flatMap(([, options]) => options.map(([label]) => label));
export const POST_LOAD_CARGO = ['Documents', 'Parcels', 'Pallets', 'Machinery', 'Furniture', 'Retail Goods', 'Mixed Freight', 'ADR Goods', 'Temperature Controlled Freight', 'Equipment', 'Other'] as const;
export const POST_LOAD_FREIGHT = ['Ambient', 'ADR', 'Level A/B Aviation', 'Level D Aviation', 'Refrigerated / Chilled', 'Container', 'Foodstuffs', 'FORS Bronze', 'FORS Silver', 'FORS Gold', 'Fragile', 'DGSA Qualified', 'Hanging Garments', 'Installation & Swapout'] as const;
export const POST_LOAD_DESCRIPTIONS = ['Deliver Direct', 'Same Day - Timed', 'Same Day - Non Timed', 'Next Day', 'Next Day - Timed', 'Next Day - Non Timed', '3 - 5 Days', 'Multi-Drop', 'Other - Specified in Notes', 'Regular Load', 'Daily Hire'] as const;
export const POST_LOAD_BODY_TYPES = ['n/a', 'Box', 'Curtainside', 'Double Deck', 'Dropside', 'Flatbed', 'High Roof', 'Low Loader', 'Panel', 'Refrigerated', 'Sideloader', 'Other'] as const;
export type PostLoadFreight = typeof POST_LOAD_FREIGHT[number];

export function parsePostingDetails(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'string') {
    try { return parsePostingDetails(JSON.parse(raw)); } catch { return {}; }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
}

export function normalizeFreightRequirements(value: unknown): PostLoadFreight[] {
  if (!Array.isArray(value)) return [];
  const requested = new Set(value);
  return POST_LOAD_FREIGHT.filter(label => requested.has(label));
}

export function postingFreightRequirements(value: unknown): PostLoadFreight[] {
  return normalizeFreightRequirements(parsePostingDetails(value).freightRequirements);
}

export function freightHandlingFlags(value: unknown, legacy: {adr?: boolean; temperatureControlled?: boolean; fragile?: boolean} = {}) {
  const selected = normalizeFreightRequirements(value);
  return {
    adr: legacy.adr === true || selected.includes('ADR'),
    temperatureControlled: legacy.temperatureControlled === true || selected.includes('Refrigerated / Chilled'),
    fragile: legacy.fragile === true || selected.includes('Fragile'),
  };
}
