export function resolveVisibleDisputeSelection(rows: readonly { id: string }[], selectedId: string | null): string | null {
  return rows.some(row => row.id === selectedId) ? selectedId : rows[0]?.id ?? null;
}
