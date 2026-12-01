import { documentTypesMatchingSearch } from '../../../../super-admin/_lib/documentLabels';

const statuses = ['all', 'approved', 'pending', 'rejected', 'expired', 'expiring_soon'] as const;
export type DocumentFilters = { search: string; tokens: string[]; status: typeof statuses[number] };
export function parseDocumentFilters(params: URLSearchParams): DocumentFilters {
  const search = (params.get('search') ?? '').trim();
  const status = params.get('status') ?? 'all';
  if (search.length > 120) throw new Error('Document type search must be 120 characters or fewer.');
  const tokens = search.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (search && !tokens.length) throw new Error('Enter a document type using letters or numbers.');
  if (!(statuses as readonly string[]).includes(status)) throw new Error('Invalid document status filter.');
  return { search, tokens, status: status as DocumentFilters['status'] };
}
type FilterQuery<T> = {
  or: (filter: string) => T;
  eq: (column: string, value: string) => T;
  in: (column: string, values: string[]) => T;
  lt: (column: string, value: string) => T;
  gte: (column: string, value: string) => T;
  lte: (column: string, value: string) => T;
};
/** Apply source-valid status values and safe type predicates before exact counts and paging. */
export function applyDocumentFilters<T extends FilterQuery<T>>(query: T, family: string, filters: DocumentFilters, today: string, warningCutoff: string): T {
  if (filters.tokens.length) {
    const aliases = documentTypesMatchingSearch(filters.tokens, family);
    // Tokens contain letters/numbers only; users cannot introduce PostgREST filter syntax.
    const pattern = `%${filters.tokens.join('%')}%`;
    query = query.or(`doc_type.ilike.${pattern}${aliases.length ? `,doc_type.in.(${aliases.join(',')})` : ''}`);
  }
  const column = family === 'identity' ? 'verification_status' : 'status';
  if (filters.status === 'approved') query = query.eq(column, family === 'identity' ? 'verified' : 'approved');
  if (filters.status === 'pending') query = query.in(column, family === 'identity' ? ['unverified', 'under_review'] : ['pending']);
  if (filters.status === 'rejected') query = query.eq(column, 'rejected');
  if (filters.status === 'expired') query = query.lt('expiry_date', today);
  if (filters.status === 'expiring_soon') query = query.gte('expiry_date', today).lte('expiry_date', warningCutoff);
  return query;
}