import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
const read = (p: string) => fs.readFileSync(p, 'utf8');
describe('Hercules shared visual authority', () => {
  it('does not retain the retired typography stylesheet', () => {
    expect(fs.existsSync('app/components/workspace/workspace-readable-typography.css')).toBe(false);
  });
  it('loads the original scoped stylesheet from the shared shell', () => {
    expect(read('app/components/workspace/hercules/workspace-shell.tsx')).toContain('original/hercules-source-scoped.css');
    expect(fs.existsSync('app/components/workspace/hercules/original/hercules-source-scoped.css')).toBe(true);
  });
  it.each(['admin','broker','customer','driver'])('does not import retired typography in %s', role => {
    expect(read(`app/${role}/layout.tsx`)).not.toContain('workspace-readable-typography');
  });
});
