import { describe, expect, it } from 'vitest';
import { readDocumentWindow } from '../app/api/super-admin/compliance/documents/readDocumentWindow';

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