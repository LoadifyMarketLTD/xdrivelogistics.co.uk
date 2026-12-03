import { POST_LOAD_FREIGHT, postingFreightRequirements } from '../../../../lib/postLoadCatalog';
import { validPostingTown } from '../../../../lib/loadPostingTown';

export type MarketplaceSource = Record<string, unknown>;

export function marketplaceText(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function marketplaceNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function publicOutcode(value: unknown) {
  const raw = marketplaceText(value)?.toUpperCase().replace(/\s+/g, ' ');
  if (!raw) return null;

  const uk = raw.match(/^([A-Z]{1,2}\d[A-Z\d]?)/);
  if (uk?.[1]) return uk[1];

  const first = raw.split(' ')[0]?.trim();
  if (!first) return null;
  return first.length > 4 ? first.slice(0, 4) : first;
}

export function publicAreaLabel(postcode: unknown, countryCode: unknown, fallback: string) {
  const area = publicOutcode(postcode);
  const country = marketplaceText(countryCode)?.toUpperCase();
  if (area && country && !['GB', 'UK'].includes(country)) return `${area}, ${country}`;
  return area ?? country ?? fallback;
}

/** Only a validated public town may replace the postcode-area fallback. */
export function publicTownArea(city: unknown, postcode: unknown, countryCode: unknown, fallback: string) {
  const town = marketplaceText(city);
  return town && validPostingTown(town) ? town : publicAreaLabel(postcode, countryCode, fallback);
}

/**
 * Only explicitly separated v2 Public Quote Notes are allowed to cross the
 * pre-award Marketplace boundary. Legacy free-text load_details is private by
 * default because it may contain site contacts, access codes or other
 * execution-only instructions.
 */
export function publicQuoteNotes(value: unknown) {
  const raw = marketplaceText(value);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return marketplaceText((parsed as Record<string, unknown>).publicQuoteNotes);
  } catch {
    return null;
  }
}

/**
 * XDrive's established marketplace contract treats a positive budget_amount
 * as the poster's proposed price. is_fixed_price is legacy metadata and must
 * not suppress a genuine proposed price.
 */
export function proposedPriceAmount(value: unknown) {
  const amount = marketplaceNumber(value);
  return amount !== null && amount > 0 ? amount : null;
}

/**
 * Never return raw special_requirements before award. It is a mixed legacy
 * field. Project only recognised quote-safe capability/handling flags.
 */
export function quoteSafeRequirementFlags(job: MarketplaceSource) {
  const flags = new Set<string>();
  if (job.collection_tail_lift_required === true || job.delivery_tail_lift_required === true) flags.add('Tail lift');
  if (job.collection_forklift_available === true || job.delivery_forklift_available === true) flags.add('Forklift');
  if (job.collection_handball_required === true || job.delivery_handball_required === true) flags.add('Handball');
  if (job.direct_delivery_required === true) flags.add('Direct delivery');

  const requirements = String(job.special_requirements ?? '').toLowerCase();
  if (requirements.includes('adr required')) flags.add('ADR');
  if (requirements.includes('temperature controlled')) flags.add('Temperature controlled');
  if (requirements.includes('fragile goods')) flags.add('Fragile');
  if (requirements.includes('tail lift required')) flags.add('Tail lift');
  if (requirements.includes('forklift required')) flags.add('Forklift');
  if (requirements.includes('handball required')) flags.add('Handball');

  for (const label of postingFreightRequirements(job.load_details)) flags.add(label);
  const exactTokens = new Set(String(job.special_requirements ?? '').split(',').map(value => value.trim()));
  for (const label of POST_LOAD_FREIGHT) if (exactTokens.has(`Freight: ${label}`)) flags.add(label);
  return [...flags];
}
