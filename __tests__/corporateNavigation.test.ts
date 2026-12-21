import { describe, expect, it } from 'vitest';
import { corporateNavigation } from '../app/corporate-customer/_components/navigation';
describe('Corporate navigation isolation', () => {
  it('keeps all destinations within the corporate workspace', () => {
    expect(corporateNavigation.every(([,href]) => href === '/corporate-customer' || href.startsWith('/corporate-customer/'))).toBe(true);
  });
  it('has no duplicate destinations or marketplace entry', () => {
    const paths = corporateNavigation.map(([,href]) => href);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.some(path => /marketplace|post-load|network|broker/.test(path))).toBe(false);
  });
});
