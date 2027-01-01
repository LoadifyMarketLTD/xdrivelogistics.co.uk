import { describe,it,expect } from 'vitest';
import { openInvoiceAgeingRows } from '../app/components/workspace/hercules/finance-ledger-model';
describe('canonical open invoice ageing',()=>{
 it('excludes settled, draft and cancelled invoices even if legacy balances are positive',()=>{
   const rows=[{status:'Paid',outstanding_amount:500},{status:'Draft',outstanding_amount:300},{status:'Cancelled',outstanding_amount:200},{status:'Sent',outstanding_amount:10},{status:'Overdue',outstanding_amount:20},{status:'Disputed',outstanding_amount:30},{status:'Sent',outstanding_amount:0}] as const;
   expect(openInvoiceAgeingRows(rows)).toEqual(rows.slice(3,6));
 });
 it('does not infer zero when a genuinely open amount is invalid',()=>{
   expect(openInvoiceAgeingRows([{status:'Sent',outstanding_amount:NaN}])).toBeNull();
   expect(openInvoiceAgeingRows([{status:'Paid',outstanding_amount:NaN}])).toEqual([]);
 });
});
