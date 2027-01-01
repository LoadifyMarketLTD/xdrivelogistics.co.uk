import { describe, expect, it } from 'vitest';
import {readFileSync} from 'node:fs';
import { resolveVisibleDisputeSelection } from '../app/admin/disputes/visible-dispute-selection';
describe('admin dispute detail and mutation identity',()=>{
  it('keeps the current visible identity and reconciles a filtered or removed identity',()=>{
    const queue=[{id:'a'},{id:'b'}];
    expect(resolveVisibleDisputeSelection(queue,'b')).toBe('b');
    expect(resolveVisibleDisputeSelection([{id:'a'}],'b')).toBe('a');
    expect(resolveVisibleDisputeSelection(queue,null)).toBe('a');
    expect(resolveVisibleDisputeSelection([],'b')).toBeNull();
  });
  it('does not show a fallback detail with a different mutation target',()=>{
    const page=readFileSync('app/admin/disputes/page.tsx','utf8');
    expect(page).toContain('const selectedDispute = filtered.find((item) => item.id === selectedDisputeId) ?? null');
    expect(page).toContain('const visibleId = resolveVisibleDisputeSelection(filtered, selectedDisputeId)');
    expect(page).toContain('if (visibleId !== selectedDisputeId) setSelectedDisputeId(visibleId)');
    expect(page).toContain(".eq('id', selectedDisputeId)");
    expect(page).toContain('{selectedDispute && !loading && <Panel');
  });
});
