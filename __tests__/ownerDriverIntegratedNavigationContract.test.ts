import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { composeDriverPrimaryNav } from '../app/components/workspace/useWorkspaceBinding';
import { getVisibleWorkspaceNav } from '../lib/workspaceRole';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('owner-driver navigation integration contract', () => {
  it('keeps a compact Owner Driver primary shell with a curated More bucket', () => {
    const nav = composeDriverPrimaryNav(getVisibleWorkspaceNav('owner_driver'), true);
    expect(nav.some((group) => group.id === 'owner-driver-more')).toBe(true);
    expect(nav.some((group) => group.label === 'More')).toBe(true);
    const visible = new Set(nav.flatMap((group) => group.items.map((item) => item.href)));

    for (const href of [
      '/driver',
      '/driver/action-centre',
      '/driver/directory',
      '/driver/availability/live',
      '/driver/fleet',
      '/driver/returns',
      '/driver/loads',
      '/driver/quotes',
      '/driver/jobs',
      '/driver/history',
      '/driver/settings',
      '/driver/availability',
      '/driver/load-alerts',
      '/driver/nearby',
      '/driver/documents',
      '/driver/finance',
      '/driver/messages',
      '/driver/event-log',
    ]) expect(visible.has(href), href).toBe(true);

    for (const retiredTopLevel of ['/driver/won-work', '/driver/vehicles', '/driver/drivers-vehicles', '/driver/freight-vision']) {
      expect(visible.has(retiredTopLevel), retiredTopLevel).toBe(false);
    }
  });

  it('keeps retired top-level resources reachable through their canonical workspaces', () => {
    const fleetNav = read('app/driver/_components/DriverFleetIntegratedNav.tsx');
    for (const href of ['/driver/fleet', '/driver/vehicles', '/driver/drivers-vehicles', '/driver/freight-vision']) {
      expect(fleetNav).toContain(`href: '${href}'`);
    }

    const quotes = read('app/driver/quotes/page.tsx');
    expect(quotes).toContain("if (ownerWeb) return ownerQuoteMatches(bid,ownerScope)");
    expect(quotes).toContain("OWNER_QUOTE_SCOPES.map");
  });

  it('uses real original route-specific titles instead of a generic legacy shell title map', () => {
    expect(read('app/driver/finance/page.tsx')).toContain('title="Finance and Invoicing"');
    expect(read('app/driver/loads/search/page.tsx')).toContain('title="Marketplace search"');
    expect(read('app/driver/won-work/page.tsx')).toContain('title="Won Work"');
    expect(read('app/driver/action-centre/page.tsx')).toContain('<ActionCentrePage role="driver"');
    expect(read('app/driver/finance/invoices/[id]/edit/page.tsx')).toContain('title={invoice.invoice_number}');
    expect(read('app/driver/finance/invoices/[id]/page.tsx')).toContain('title="Invoice details"');
    expect(read('app/driver/loads/[id]/page.tsx')).toContain('title="Marketplace load"');
  });

  it('does not duplicate parent-workspace routes inside child page chrome', () => {
    expect(read('app/driver/loads/page.tsx')).not.toContain("router.push('/driver/load-alerts')");
    expect(read('app/driver/quotes/page.tsx')).not.toContain("href: '/driver/won-work'");
    expect(read('app/driver/drivers-vehicles/page.tsx')).not.toContain("onClick={() => router.push('/driver/documents')}");
    expect(read('app/driver/drivers-vehicles/page.tsx')).not.toContain('>Documents</button>');
    expect(read('app/driver/availability/page.tsx')).toContain('href="/driver/availability/live"');
    expect(read('app/driver/nearby/page.tsx')).toContain("href: '/driver/availability'");
  });
 it('uses the shared original five-card finance frame and real currency-specific ledgers',()=>{
  const owner=read('app/driver/finance/page.tsx');
  const original=read('app/components/workspace/hercules/original/routes/_app/finance.tsx');
  for(const symbol of ['FinanceKpiGrid','FinanceRegisterLayout','FinanceAgeingPanel']){expect(owner).toContain('<'+symbol);expect(original).toContain('export function '+symbol);}
  expect(original).toContain('grid-cols-2 gap-3 lg:grid-cols-5');
  expect(owner).toContain('invoiceRequestVersion');
  expect(owner).toContain('new Set(invoices.map(i=>i.currency)).size===1');
  expect(owner).toContain('money(i.amount,i.currency)');
  expect(owner).toContain('Net VAT position');
  expect(owner).toContain('No VAT return period set');
  expect(owner).toContain('table={exportLedger}');
 });
});
