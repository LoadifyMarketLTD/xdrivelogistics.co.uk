import { describe, expect, it } from 'vitest';
import { readDocumentWindow, readMergedDocumentPage } from '../app/api/super-admin/compliance/documents/readDocumentWindow';

describe('Document Review bounded source pagination', () => {
  const records = Array.from({ length: 2307 }, (_, id) => ({ id }));
  it('reads past the server row cap without gaps or duplicates', async () => {
    const calls: number[][] = [];
    const result = await readDocumentWindow(async (from, to) => {
      calls.push([from, to]);
      return { data: records.slice(from, Math.min(to + 1, from + 1000)), error: null, count: records.length };
    }, 0, 2099);
    expect(result.error).toBeNull();
    expect(result.data).toEqual(records.slice(0, 2100));
    expect(result.count).toBe(2307);
    expect(calls.every(([from, to]) => to - from < 500)).toBe(true);
  });
  it('reads a deep family page directly and handles the final partial page', async () => {
    const result = await readDocumentWindow(async (from, to) => ({ data: records.slice(from, to + 1), error: null, count: records.length }), 2300, 2324);
    expect(result.data).toEqual(records.slice(2300));
    expect(result.count).toBe(2307);
  });
  it('fails closed when the source truncates a window', async () => {
    const result = await readDocumentWindow(async () => ({ data: records.slice(0, 100), count: records.length, error: null }), 0, 499);
    expect(result.error?.message).toContain('incomplete page');
    expect(result.data).toEqual([]);
  });
  it('does not present a source failure as an empty successful register', async () => {
    const result = await readDocumentWindow(async () => ({ data: null, count: null, error: { message: 'Access denied' } }), 0, 24);
    expect(result.error?.message).toBe('Access denied');
  });
});
describe('Document Review cross-family merge pagination', () => {
  const records = Array.from({ length: 10037 }, (_, index) => ({ id: String(index).padStart(8, '0'), created_at: '2026-12-01T00:00:00Z', family: index % 4 })).reverse();
  const source = (family: number) => records.filter(row => row.family === family);
  it('reads a page beyond 5000 records with exact counts and no repeated records', async () => {
    const calls: number[][] = [];
    const result = await readMergedDocumentPage([0, 1, 2, 3].map(family => async (from: number, to: number) => {
      calls.push([from, to]);
      const rows = source(family);
      return { data: rows.slice(from, to + 1), count: rows.length, error: null };
    }), 5800, 25);
    const merged = result.flatMap(row => row.data ?? []).sort((a, b) => b.id.localeCompare(a.id));
    expect(merged).toEqual(records.slice(5800, 5825));
    expect(result.reduce((sum, row) => sum + (row.count ?? 0), 0)).toBe(records.length);
    expect(result.every(row => row.error === null)).toBe(true);
    expect(calls.every(([from, to]) => to - from < 500)).toBe(true);
  });
  it('returns an empty page beyond the exact total without scanning every document', async () => {
    let requests = 0;
    const result = await readMergedDocumentPage([0, 1, 2, 3].map(family => async (from: number, to: number) => {
      requests++;
      const rows = source(family);
      return { data: rows.slice(from, to + 1), count: rows.length, error: null };
    }), 20000, 25);
    expect(result.flatMap(row => row.data ?? [])).toEqual([]);
    expect(requests).toBe(4);
  });
  it('fails closed if a participating source fails', async () => {
    const result = await readMergedDocumentPage([async () => ({ data: null, count: null, error: { message: 'Source unavailable' } })], 0, 25);
    expect(result.some(row => row.error?.message === 'Source unavailable')).toBe(true);
  });
});