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
type SourceResult<T> = { data: T[] | null; error: { message: string } | null; count: number | null };
type SourceReader<T> = (from: number, to: number) => PromiseLike<SourceResult<T>>;

/** Merge bounded ordered streams; hydrate only the requested page, never a growing prefix. */
export async function readMergedDocumentPage<T extends { id?: unknown; created_at?: unknown }>(
  readers: SourceReader<T>[], offset: number, limit: number,
): Promise<SourceResult<T>[]> {
  const initial = await Promise.all(readers.map(reader => readDocumentWindow(reader, 0, 499)));
  if (initial.some(result => result.error)) return initial;
  const total = initial.reduce((sum, result) => sum + (result.count ?? 0), 0);
  const streams = initial.map((result, index) => ({ reader: readers[index], data: result.data, count: result.count ?? 0, cursor: 0, fetched: result.data.length }));
  const output: T[][] = readers.map(() => []);
  if (offset >= total) return initial.map(result => ({ ...result, data: [] }));
  const compare = (a: T, b: T) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) || String(b.id ?? '').localeCompare(String(a.id ?? ''));
  for (let position = 0; position < Math.min(total, offset + limit); position++) {
    let selected = -1;
    for (let index = 0; index < streams.length; index++) {
      const stream = streams[index];
      if (stream.cursor >= stream.data.length && stream.fetched < stream.count) {
        const next = await readDocumentWindow(stream.reader, stream.fetched, Math.min(stream.count - 1, stream.fetched + 499));
        if (next.error || next.count !== stream.count) {
          return readers.map(() => ({ data: [], error: next.error ?? { message: 'Document counts changed. Refresh the register.' }, count: null }));
        }
        stream.data = next.data;
        stream.cursor = 0;
        stream.fetched += next.data.length;
      }
      if (stream.cursor >= stream.data.length) continue;
      if (selected < 0 || compare(stream.data[stream.cursor], streams[selected].data[streams[selected].cursor]) < 0) selected = index;
    }
    if (selected < 0) return readers.map(() => ({ data: [], error: { message: 'Document merge returned an incomplete page.' }, count: null }));
    const stream = streams[selected];
    if (position >= offset) output[selected].push(stream.data[stream.cursor]);
    stream.cursor++;
  }
  return initial.map((result, index) => ({ ...result, data: output[index] }));
}
/** Read all related evidence for one resource page, with exact-count drift checks. */
export async function readCompleteDocumentSet<T>(reader: SourceReader<T>): Promise<SourceResult<T>> {
  const first = await readDocumentWindow(reader, 0, 499);
  if (first.error || (first.count ?? 0) <= 500) return first;
  const rest = await readDocumentWindow(reader, 500, first.count! - 1);
  if (rest.error || rest.count !== first.count) return { data: [], count: null, error: rest.error ?? { message: 'Evidence changed. Refresh the register.' } };
  return { data: [...first.data, ...rest.data], count: first.count, error: null };
}
