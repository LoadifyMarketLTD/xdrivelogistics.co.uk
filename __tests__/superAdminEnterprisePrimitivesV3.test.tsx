import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  SuperAdminMetricCard,
  SuperAdminEmptyState,
  SuperAdminUnavailableState,
} from '../app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { StatusChip } from '../app/super-admin/_components/superAdminFormatters';

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const primitives = source('app/super-admin/_components/SuperAdminEnterprisePrimitives.tsx');
const original = source('app/components/workspace/hercules/original/hercules-source-scoped.css');
const originalTable = source('app/components/workspace/hercules/original/components/ui/table.tsx');
const a11y = source('app/components/workspace/hercules/original-workspace-accessibility.css');
const liveTable = source('app/super-admin/_components/SuperAdminLiveTablePage.tsx');
const formatters = source('app/super-admin/_components/superAdminFormatters.tsx');

describe('Super Admin v3 enterprise primitives', () => {
  it('provides the canonical reusable page and data primitives', () => {
    for (const name of [
      'SuperAdminPageHeader',
      'SuperAdminMetricCard',
      'SuperAdminMetricGrid',
      'SuperAdminSectionCard',
      'SuperAdminStatusBadge',
      'SuperAdminFilterBar',
      'SuperAdminNotice',
      'SuperAdminEmptyState',
      'SuperAdminUnavailableState',
      'SuperAdminDataGrid',
      'SuperAdminPager',
    ]) expect(primitives).toContain(`export function ${name}`);
  });

  it('migrates shared live-table rendering to the v3 primitive system', () => {
    for (const name of [
      'SuperAdminPageHeader',
      'SuperAdminMetricCard',
      'SuperAdminDataGrid',
      'SuperAdminPager',
      'SuperAdminUnavailableState',
    ]) expect(liveTable).toContain(name);
    expect(liveTable).not.toContain("const ENTERPRISE_SHADOW");
    expect(liveTable).not.toContain("const X = {");
  });

  it('keeps empty and unavailable states semantically distinct', () => {
    const empty = renderToStaticMarkup(<SuperAdminEmptyState title="No records" />);
    const unavailable = renderToStaticMarkup(<SuperAdminUnavailableState title="Unavailable" />);
    expect(empty).toContain('data-state="empty"');
    expect(empty).not.toContain('role="alert"');
    expect(unavailable).toContain('data-state="unavailable"');
    expect(unavailable).toContain('role="alert"');
  });

  it('maps operational statuses onto the shared badge component', () => {
    expect(formatters).toContain('SuperAdminStatusBadge');
    const clear = renderToStaticMarkup(<StatusChip value="clear" />);
    const blocked = renderToStaticMarkup(<StatusChip value="blocked" />);
    const unknown = renderToStaticMarkup(<StatusChip value="something_new" />);
    expect(clear).toContain('clear');
    expect(blocked).toContain('blocked');
    expect(unknown).toContain('something new');
  });

  it('keeps density, responsive tables and original source scope centralized', () => {
    expect(primitives).toContain('original/components/page-container');
    expect(primitives).toContain('original/components/status-badge');
    expect(primitives).toContain('grid-cols-2');
    expect(primitives).toContain('md:grid-cols-3');
    expect(primitives).toContain('xl:grid-cols-6');
    expect(originalTable).toContain('overflow-x-auto');
    expect(a11y).toContain('min-block-size: 44px');
    expect(primitives).not.toContain('SuperAdminEnterprisePrimitives.module.css');
  });
  it('does not introduce template branding into application primitives', () => {
    expect(primitives).not.toContain('CargoMax');
    expect(primitives).not.toContain('ShipNow');
    expect(original).not.toContain('CargoMax');
    expect(original).not.toContain('ShipNow');
  });
  it('does not show unavailable KPI values in success, warning or danger colors', () => {
    for (const tone of ['success', 'warning', 'danger'] as const) {
      const unavailable = renderToStaticMarkup(<SuperAdminMetricCard label="Evidence" value="Unavailable" tone={tone} />);
      expect(unavailable).toContain('bg-slate-100');
      expect(unavailable).toContain('text-slate-600');
      expect(unavailable).toContain('Unavailable');
      const actual = renderToStaticMarkup(<SuperAdminMetricCard label="Evidence" value={0} tone={tone} />);
      expect(actual).not.toContain('bg-slate-100');
      expect(actual).toContain('>0</span>');
    }
  });});
