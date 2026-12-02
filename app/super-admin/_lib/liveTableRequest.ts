/** Preserve page-owned filters unless the built-in search explicitly owns the search parameter. */
export function liveTableRequestUrl(endpoint: string, origin: string, builtInSearch?: string): URL {
  const url = new URL(endpoint, origin);
  if (builtInSearch !== undefined) {
    if (builtInSearch) url.searchParams.set('search', builtInSearch);
    else url.searchParams.delete('search');
  }
  return url;
}