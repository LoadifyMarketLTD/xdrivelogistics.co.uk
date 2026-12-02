/** Preserve page-owned filters unless the built-in search explicitly owns the search parameter. */
export function liveTableRequestUrl(endpoint: string, origin: string, builtInSearch?: string): URL {
  const url = new URL(endpoint, origin);
  if (builtInSearch !== undefined) {
    if (builtInSearch) url.searchParams.set('search', builtInSearch);
    else url.searchParams.delete('search');
  }
  return url;
}
export function liveTableErrorTitle(status?: number): string {
  if (status === 400) return 'Check your filters';
  if (status === 401) return 'Sign in required';
  if (status === 403) return 'Access restricted';
  return 'Service temporarily unavailable';
}
