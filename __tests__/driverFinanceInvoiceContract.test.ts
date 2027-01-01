import { readFileSync } from 'fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TableToolbar from '../app/components/workspace/hercules/original/components/table-toolbar';
import { describe, expect, it } from 'vitest';

const readRepoFile = (relativePath: string) =>
  readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf-8');

describe('driver finance invoice contract', () => {
  it('uses the live numeric late-fee and canonical VAT/job authority contract', () => {
    const route = readRepoFile('app/api/driver/finance/invoices/route.ts');

    expect(route).toContain('late_fee: 0');
    expect(route).not.toContain("late_fee: typeof late_fee === 'string'");
    expect(route).toContain('vatRegistered ? requestedVatRate : 0');
    expect(route).toContain(".from('companies')");
    expect(route).toContain(".from('jobs')");
    expect(route).toContain('Your company is not a party to the related job.');
    expect(route).toContain('An active company is required to create invoices.');
  });

  it('keeps a single original invoice lifecycle filter row without duplicate payment tabs', () => {
    const page = readRepoFile('app/driver/finance/page.tsx');
    const states = ['All','Draft','Sent','AwaitingPayment','Overdue','Paid','Disputed','Cancelled'];
    for (const state of states) expect(page).toContain("id: '"+state+"'");
    const markup = renderToStaticMarkup(createElement(TableToolbar<string>, {
      search:'',onSearch:()=>{},value:'AwaitingPayment',onChange:()=>{},
      filters:states.map(state=>({value:state,label:state})),
    }));
    expect(page.match(/<TableToolbar<FinanceRegisterFilter>/g)).toHaveLength(1);
    expect(page).toContain("id:'invoices',label:'Invoices',active:section==='register'");
    for(const duplicate of ["id:'awaiting'","id:'paid'","id:'archive'"])expect(page).not.toContain(duplicate);
    expect(markup).toContain('aria-label="Filter records"');
    expect(markup.match(/aria-pressed=/g)).toHaveLength(states.length);
    expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(markup).toContain('overflow-x-auto');
    expect(page).toContain("if (activeTab === 'AwaitingPayment') params.set('payment_scope', 'awaiting')");
    expect(page).toContain("params.set('invoice_status', activeTab)");
    expect(page).not.toContain('aria-label="Payment states"');
    expect(page).not.toContain('PAYMENT_TABS');
    expect(page).not.toContain('paymentTab');
  });
});
