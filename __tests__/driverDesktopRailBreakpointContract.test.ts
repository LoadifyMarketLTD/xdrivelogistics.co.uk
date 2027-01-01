import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('driver desktop rail breakpoint contract', () => {
  const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

  it('does not collapse operational two-column boards at desktop/tablet widths', () => {
    for (const page of ['app/driver/nearby/page.tsx','app/driver/returns/page.tsx','app/driver/loads/search/page.tsx']) {
      const source = read(page);
      expect(source).toContain('xl:grid-cols-[18rem_minmax(0,1fr)]');
      expect(source).toContain('min-w-0');
      expect(source).not.toContain('driver-prototype-parity.css');
    }
  });
});
