export function marketplaceLoadType(load: {load_type?: string | null; loadType?: string | null; service_mode?: string | null}): 'on_demand'|'regular_load'|'daily_hire' {
  const explicit = String(load.load_type ?? load.loadType ?? '').trim().toLowerCase();
  if (explicit === 'on_demand' || explicit === 'regular_load' || explicit === 'daily_hire') return explicit;
  const legacy = String(load.service_mode ?? '').toLowerCase();
  if (legacy.includes('daily') || legacy.includes('hire')) return 'daily_hire';
  if (legacy.includes('regular')) return 'regular_load';
  return 'on_demand';
}
