import { describe, expect, it } from 'vitest';
import { liveTableRequestUrl, liveTableErrorTitle } from '../app/super-admin/_lib/liveTableRequest';
describe('Super Admin live table request filter ownership', () => {
  it('preserves custom-toolbar filters and existing pagination parameters', () => {
    const url = liveTableRequestUrl('/api/super-admin/compliance/documents?search=Motor%20Insurance&status=approved&family=vehicle&page=2&limit=25', 'https://example.test');
    expect(url.searchParams.get('search')).toBe('Motor Insurance');
    expect(url.searchParams.get('status')).toBe('approved');
    expect(url.searchParams.get('family')).toBe('vehicle');
    expect(url.searchParams.get('page')).toBe('2'); expect(url.searchParams.get('limit')).toBe('25');
  });
  it('lets an explicitly enabled built-in search replace and clear its own parameter', () => {
    const replaced = liveTableRequestUrl('/api/super-admin/users?role=driver&search=old', 'https://example.test', 'new');
    expect(replaced.searchParams.get('search')).toBe('new'); expect(replaced.searchParams.get('role')).toBe('driver');
    const cleared = liveTableRequestUrl('/api/super-admin/users?role=driver&search=old', 'https://example.test', '');
    expect(cleared.searchParams.has('search')).toBe(false); expect(cleared.searchParams.get('role')).toBe('driver');
  });
  it('encodes type-search characters without introducing another query parameter', () => {
    const url = liveTableRequestUrl('/api/super-admin/compliance/documents?search=' + encodeURIComponent('Goods in Transit & Liability'), 'https://example.test');
    expect(url.searchParams.get('search')).toBe('Goods in Transit & Liability'); expect(url.searchParams.has('Liability')).toBe(false);
  });
});
it('distinguishes invalid filters, authentication, permissions and unavailable service errors', () => {
  expect(liveTableErrorTitle(400)).toBe('Check your filters');
  expect(liveTableErrorTitle(401)).toBe('Sign in required');
  expect(liveTableErrorTitle(403)).toBe('Access restricted');
  expect(liveTableErrorTitle(503)).toBe('Service temporarily unavailable');
});