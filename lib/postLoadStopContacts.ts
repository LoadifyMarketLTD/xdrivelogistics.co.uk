import { z } from 'zod';
import { parsePostingDetails } from './postLoadCatalog';

const optionalText = z.string().trim().max(2000).optional().nullable();
export const stopContactFields = {
  company: z.string().trim().max(200).optional().nullable(),
  email: z.string().trim().max(254).email().optional().nullable().or(z.literal('')),
  contactNotes: optionalText,
};
export type StopContact = { company?: string | null; email?: string | null; contactNotes?: string | null };
type RouteContactInput = {
  collectionCompany?: string | null; collectionEmail?: string | null; collectionContactNotes?: string | null;
  deliveryCompany?: string | null; deliveryEmail?: string | null; deliveryContactNotes?: string | null;
  additionalStops: StopContact[];
};
const clean = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : null;
export function normalizeStopContact(input: StopContact) {
  return { company: clean(input.company), email: clean(input.email), contactNotes: clean(input.contactNotes) };
}
export function buildStopContacts(input: RouteContactInput) {
  return [
    { sequence: 1, ...normalizeStopContact({company: input.collectionCompany, email: input.collectionEmail, contactNotes: input.collectionContactNotes}) },
    ...input.additionalStops.map((stop,index) => ({sequence:index+2, ...normalizeStopContact(stop)})),
    { sequence: input.additionalStops.length+2, ...normalizeStopContact({company: input.deliveryCompany, email: input.deliveryEmail, contactNotes: input.deliveryContactNotes}) },
  ];
}
export function readStopContacts(raw: unknown) {
  const entries = parsePostingDetails(raw).stopContacts;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((v) => {
    if (!v || typeof v !== 'object' || !Number.isInteger(v.sequence) || v.sequence < 1 || v.sequence > 10) return [];
    return [{sequence:Number(v.sequence), ...normalizeStopContact(v)}];
  });
}
export function readStopContact(raw: unknown, sequence: number) {
  return readStopContacts(raw).find(v => v.sequence === sequence) ?? normalizeStopContact({});
}
