import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HerculesRegisterHeader } from '../app/components/workspace/hercules/operational-register';
import { OperationalExpandAllControl } from '../app/components/workspace/OperationalExpandAllControl';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Operational list controls placement contract', () => {
  it('keeps Driver list controls in the upper-right toolbar, not in list footers', () => {
    const loads = read('app/driver/loads/page.tsx');
    const quotes = read('app/driver/quotes/page.tsx');
    const returns = read('app/driver/returns/page.tsx');
    const directory = read('app/components/workspace/MemberDirectoryPage.tsx');
    const search = read('app/driver/loads/search/page.tsx');

    for (const source of [loads, quotes, returns, directory, search]) {
      expect(source).toMatch(/(?:Items per Page|Per page)/i);
    }

    expect(loads).toContain('<HerculesMarketplace');
    expect(loads).toContain('aria-label="Loads per page"');
    expect(loads).toContain('onToggle={() =>');
    expect(loads).not.toContain('<div className="footer"><span>1-');
    expect(quotes).toContain('<HerculesQuoteRegister');
    expect(quotes).toContain('aria-label="Quote results per page"');
    expect(quotes).toContain('pageSize={pageSize}');
    expect(quotes).not.toContain('cx-quote-pagination-row');
    expect(quotes).not.toContain('<div className="footer"><span>Items per Page:');
    expect(returns).toContain("toggleExpandAll");
    expect(returns).not.toContain('<div className="footer"><span>Items per Page:');
    expect(directory).toContain('<OperationalRegisterHeader');
    expect(directory).toContain('pagination={');
    expect(directory).not.toContain('<div className="footer"><span>Items per Page:');
    expect(search).toContain('<OperationalExpandAllControl');
  });

  it('keeps shared Diary and Event Log paging controls at the top-right of their boards', () => {
    const diary = read('app/components/workspace/OperationsDiaryPage.tsx');
    const eventLog = read('app/components/workspace/WorkspaceEventLogPage.tsx');
    const customerDiary = read('app/customer/diary/page.tsx');
    const brokerDiary = read('app/broker/diary/page.tsx');
    const driverDiary = read('app/driver/history/page.tsx');

    for (const source of [diary, customerDiary, brokerDiary]) {
      expect(source).toContain('original/components/page-header');
      expect(source).toContain('Items per Page');
      expect(source).toContain('Expand All Entries');
      expect(source).toContain('Collapse All Entries');
      expect(source).not.toContain('cx-expand-entries-control');
    }
    expect(eventLog).toContain('<OperationalRegisterHeader');
    expect(eventLog).toContain('pagination={');
    expect(driverDiary).toContain('aria-label="Diary items per page"');
    expect(driverDiary).toContain('onClick={toggleExpandAll}');
    expect(driverDiary).not.toContain('cx-expand-entries-control');
    expect(eventLog).not.toContain('Page {safePage} / {totalPages}');
    expect(customerDiary).not.toContain("justifyContent: 'center'");
    expect(brokerDiary).not.toContain("justifyContent: 'center'");
  });

  it('renders a single Original register header with accessible paging and expansion in its control area', () => {
    const paging = createElement('label', null, 'Items per Page', createElement('select', {'aria-label':'Page size'}, createElement('option', {value:25}, '25')));
    const expand = createElement(OperationalExpandAllControl, {expanded:false, onToggle:()=>{}, noun:'entries'});
    const html = renderToStaticMarkup(createElement(HerculesRegisterHeader, {title:'Diary', actions:expand, pagination:paging, tabs:createElement('button',{type:'button'},'Active')}));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('data-hercules-page-header');
    expect(html).toContain('data-slot="button"');
    expect(html.match(/aria-label="Page size"/g)).toHaveLength(1);
    expect(html.match(/aria-label="Expand all visible entries"/g)).toHaveLength(1);
    expect(html.indexOf('>Diary<')).toBeLessThan(html.indexOf('aria-label="Page size"'));
    expect(html).not.toContain('cx-expand-entries-control');
  });

  it('preserves scoped team and job Refresh and booking navigation in their Original role action surfaces', () => {
    const customerTeam = read('app/components/workspace/CustomerTeamPage.tsx');
    const driverJob = read('app/components/workspace/DriverJobExecutionPage.tsx');
    const customerBooking = read('app/customer/jobs/[id]/page.tsx');
    const teamHeader = customerTeam.slice(customerTeam.indexOf('<PageHeader'), customerTeam.indexOf('/>', customerTeam.indexOf('<PageHeader')));
    expect(teamHeader).not.toContain('Refresh');
    const teamPanel = customerTeam.slice(customerTeam.indexOf('title="Company team"'), customerTeam.indexOf('<DataTable', customerTeam.indexOf('title="Company team"')));
    expect(teamPanel).toContain('disabled={loading} onClick={() => void load()}');
    expect(teamPanel).toMatch(/\{loading \? 'Refreshing[^']*' : 'Refresh'\}/);
    const companyJob = driverJob.slice(driverJob.indexOf('data-hercules-company-driver-job'));
    const jobHeader = companyJob.slice(companyJob.indexOf('<OriginalPageHeader'), companyJob.indexOf('/>', companyJob.indexOf('<OriginalPageHeader')));
    expect(jobHeader).not.toContain('Refresh');
    const beforeOrder = companyJob.slice(companyJob.indexOf('/>'), companyJob.indexOf('<OriginalPanel title="Order"'));
    expect(beforeOrder).toContain('onClick={() => void loadJob()}>Refresh</ActionButton>');
    expect(beforeOrder).toContain("router.push(mobilePwa ? '/driver/official-pwa-live' : '/driver/jobs')");
    expect(driverJob).toContain('disabled={working||draftRefreshBlocked} onClick={()=>void loadJob()}>Refresh</ActionButton>');
    const bookingHeader = customerBooking.slice(customerBooking.indexOf('<PageHeader'), customerBooking.indexOf('</>}/>', customerBooking.indexOf('<PageHeader')));
    expect(bookingHeader).toContain('actions={<>');
    expect(bookingHeader).toContain("router.push('/customer/bookings')}>Back to Bookings</Button>");
    expect(bookingHeader).toContain('ownerCapabilities?.canEdit&&job&&');
    expect(bookingHeader).toContain("router.push('/customer/jobs/'+job.id+'/edit')}>Edit Job</Button>");
    expect(bookingHeader).not.toContain('workspace-record-meta');
  });
});
