import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('../app/super-admin/_lib/getAuthHeader', () => ({ getAuthHeader: vi.fn() }));
vi.mock('../app/components/ProtectedRoute', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
import { SuperAdminLiveTableView } from '../app/super-admin/_components/SuperAdminLiveTablePage';

const view = (errorTitle?: string) => renderToStaticMarkup(<SuperAdminLiveTableView icon="vehicles" title="Vehicle Registry" sectionLabel="Fleet" description="Controlled error recovery fixture" columns={[{ key: 'name', label: 'Vehicle', render: row => String(row.name) }]} rows={[{ id: 'stale', name: 'STALE_SENSITIVE_ROW' }]} loading={false} error="Enter a valid registration." errorTitle={errorTitle} onRetry={() => {}} notices={[]} summary={null} emptyMessage="No vehicles" page={1} hasNextPage={false} totalCount={null} onPrevPage={() => {}} onNextPage={() => {}} filterBar={<form><input aria-label="Search registration" /><button type="button">Clear</button></form>} />);

describe('Super Admin register error recovery', () => {
  it('retains correction and retry controls on filter errors without showing stale records', () => {
    const html = view('Check your filters'); expect(html).toContain('Check your filters'); expect(html).toContain('Search registration'); expect(html).toContain('Clear'); expect(html).toContain('Retry'); expect(html).not.toContain('STALE_SENSITIVE_ROW');
  });
  it('keeps service failures distinct and still permits recovery', () => {
    const html = view(); expect(html).toContain('Service temporarily unavailable'); expect(html).toContain('Search registration'); expect(html).toContain('Retry'); expect(html).not.toContain('STALE_SENSITIVE_ROW');
  });
});