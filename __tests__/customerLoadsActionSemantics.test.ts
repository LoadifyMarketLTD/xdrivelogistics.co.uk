import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { customerLoadActions } from '../app/components/workspace/hercules/my-loads-model';
const read = (path:string) => readFileSync(join(process.cwd(),path),'utf8');
const page=read('app/customer/CustomerOperationalPages.tsx');
const loads=read('app/components/workspace/hercules/original/routes/_app/loads.tsx');
const sheet=read('app/components/workspace/hercules/original/routes/_app/-components/load-detail-sheet.tsx');

describe('customer loads action semantics', () => {
  it('does not label an open unawarded load as a booking', () => {
    expect(customerLoadActions('open',0,null).detailLabel).toBe('Details');
    expect(customerLoadActions('awarded',0,'carrier').detailLabel).toBe('Open booking');
    expect(page).toContain('<HerculesMyLoads role="customer"');
    expect(loads).toContain('data.jobs.filter(j=>j.company_id===data.companyId)');
    expect(sheet).toContain('go(bookingHref!)}>{actions.detailLabel}');
  });
  it('keeps submitted unawarded quotes directly reviewable', () => {
    expect(customerLoadActions('open',2,null).reviewQuotesHref).toBe('/customer/quotes');
    expect(customerLoadActions('open',0,null).reviewQuotesHref).toBeNull();
    expect(customerLoadActions('awarded',2,'carrier').reviewQuotesHref).toBeNull();
    expect(sheet).toContain('customerLoadActions(stage, pending(bids.filter(q=>q.job_id===load.id)), load.awarded_carrier_company_id)');
    expect(sheet).toContain('actions.reviewQuotesHref');
    expect(sheet).toContain('Review quotes');
  });
});