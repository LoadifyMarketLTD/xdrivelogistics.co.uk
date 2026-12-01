/** Read explicit bounded windows so PostgREST row caps cannot silently truncate a page. */
export async function readDocumentWindow<T>(
  fetchRange: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null; count: number | null }>,
  from: number,
  to: number,
) {
  const data: T[] = [];
  let count: number | null = null;
  for (let offset = from; offset <= to; offset += 500) {
    const result = await fetchRange(offset, Math.min(to, offset + 499));
    if (result.error) return { data: [] as T[], error: result.error, count: null };
    if (typeof result.count !== 'number' || (count !== null && count !== result.count)) {
      return { data: [] as T[], error: { message: 'Document counts changed or are unavailable. Refresh the register.' }, count: null };
    }
    count = result.count;
    const expected = Math.max(0, Math.min(to + 1, offset + 500, count) - offset);
    if ((result.data?.length ?? 0) !== expected) {
      return { data: [] as T[], error: { message: 'Document source returned an incomplete page. No partial register is shown.' }, count: null };
    }
    data.push(...(result.data ?? []));
    if (offset + 500 >= count) break;
  }
  return { data, error: null, count: count ?? 0 };
}