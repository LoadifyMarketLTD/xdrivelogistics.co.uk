import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { EXECUTING_JOB_STATUSES, OPEN_JOB_STATUSES, COMPLETED_JOB_STATUSES, isExecutingJobStatus, isOpenJobStatus, jobRiskFilter, jobRiskReasons } from '../app/api/super-admin/_lib/jobMetricStatuses';

import { ISSUED_OUTSTANDING_INVOICE_STATUSES, OUTSTANDING_INVOICE_PAYMENT_STATUSES, isIssuedOutstandingInvoice } from '../app/api/super-admin/_lib/invoiceMetricStatuses';

type Row = Record<string, unknown>;
const mock = vi.hoisted(() => ({
  owner: vi.fn(), rows: [] as Record<string, unknown>[], invoices: [] as Record<string, unknown>[], countUnavailable: false,
}));
class Query {
  private filters: ((row:Row)=>boolean)[]=[];
  private head=false;
  private exact=false;
  private start=0;
  private end=Infinity;
  constructor(private table:string, private rows:Row[]) {}
  select(_columns:string, opts?:{head?:boolean;count?:string}){this.head=opts?.head===true;this.exact=opts?.count==='exact';return this;}
  eq(key:string,value:unknown){this.filters.push(row=>row[key]===value);return this;}
  in(key:string,values:unknown[]){this.filters.push(row=>values.includes(row[key]));return this;}
  gt(key:string,value:string){this.filters.push(row=>String(row[key])>value);return this;}
  gte(key:string,value:string){this.filters.push(row=>String(row[key])>=value);return this;}
  order(){return this;}
  limit(n:number){this.end=n;return this;}
  range(a:number,b:number){this.start=a;this.end=b+1;return this;}
  then<T=unknown>(resolve:(value:{data:Row[]|null;count:number|null;error:null})=>T){
    const filtered=this.rows.filter(row=>this.filters.every(predicate=>predicate(row)));
    return Promise.resolve({data:this.head?null:filtered.slice(this.start,this.end),count:this.exact&&!(this.table==='jobs'&&this.head&&mock.countUnavailable)?filtered.length:null,error:null}).then(resolve);
  }
}
vi.mock('../app/api/_lib/supabaseAdmin',()=>({
  isSupabaseAdminConfigured:true,
  supabaseAdmin:{from:(table:string)=>new Query(table,table==='jobs'?mock.rows:table==='invoices'?mock.invoices:[])},
}));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner',()=>({verifyPlatformOwner:mock.owner}));
import { GET as cockpit } from '../app/api/super-admin/operations-cockpit/route';
import { GET as ledger } from '../app/api/super-admin/operations/route';
const req=(path:string)=>new NextRequest('http://localhost'+path);
beforeEach(()=>{
  mock.owner.mockResolvedValue({id:'owner'});
  mock.countUnavailable=false;
  mock.invoices=[];
  // The first 100 recent rows are deliberately all outside execution.
  mock.rows=[
    ...Array.from({length:100},(_,i)=>({id:'posted-'+i,status:'posted',company_id:'company',created_at:'2026-12-03T08:00:00Z'})),
    ...EXECUTING_JOB_STATUSES.map((status,i)=>({id:'execution-'+i,status,company_id:'company',created_at:'2026-11-01T08:00:00Z'})),
    ...COMPLETED_JOB_STATUSES.map((status,i)=>({id:'completed-'+i,status,company_id:'company',created_at:'2026-11-01T08:00:00Z'})),
  ];
});
describe('Super Admin job KPI reconciliation',()=>{
  it('distinguishes open pipeline, execution and completed states',()=>{
    for(const state of EXECUTING_JOB_STATUSES){expect(isExecutingJobStatus(state)).toBe(true);expect(isOpenJobStatus(state)).toBe(true);}
    for(const state of ['draft','received','posted','quoted','awarded','OPEN','open']){expect(isOpenJobStatus(state)).toBe(true);expect(isExecutingJobStatus(state)).toBe(false);}
    for(const state of [...COMPLETED_JOB_STATUSES,'cancelled','disputed',null,'unknown']){expect(isExecutingJobStatus(state)).toBe(false);expect(isOpenJobStatus(state)).toBe(false);}
    expect(new Set(OPEN_JOB_STATUSES).size).toBe(OPEN_JOB_STATUSES.length);
  });
  it('matches exact ledger count even when all executing jobs lie outside the cockpit snapshot',async()=>{
    const c=await cockpit(req('/api/super-admin/operations-cockpit'));
    expect(c.status).toBe(200);
    const body=await c.json();
    expect(body.jobs).toHaveLength(100);
    expect(body.kpis.activeJobs).toBe(EXECUTING_JOB_STATUSES.length);
    const l=await ledger(req('/api/super-admin/operations?section=active-jobs&limit=2'));
    expect(l.status).toBe(200);
    const data=await l.json();
    expect(data.pagination.total).toBe(body.kpis.activeJobs);
    expect(data.rows).toHaveLength(2);
    expect(data.rows.every((r:Row)=>isExecutingJobStatus(r.status))).toBe(true);
  });
  it('retains completed status aliases in the completed register',async()=>{
    const response=await ledger(req('/api/super-admin/operations?section=completed-jobs'));
    expect(response.status).toBe(200);
    const data=await response.json();
    expect(data.pagination.total).toBe(COMPLETED_JOB_STATUSES.length);
    expect(data.rows.map((r:Row)=>r.status)).toEqual(COMPLETED_JOB_STATUSES);
  });
  it('does not report a fake zero when the exact count is unavailable',async()=>{
    mock.countUnavailable=true;
    const response=await cockpit(req('/api/super-admin/operations-cockpit'));
    expect(response.status).toBe(500);
    expect(await response.json()).not.toHaveProperty('kpis');
  });
  it('does not return metrics to an unauthorised caller',async()=>{
    mock.owner.mockResolvedValue(null);
    expect((await cockpit(req('/api/super-admin/operations-cockpit'))).status).toBe(403);
    expect((await ledger(req('/api/super-admin/operations?section=active-jobs'))).status).toBe(403);
  });
  it('counts company posting OR carrier relationship once and exposes unavailable totals explicitly',()=>{
    const company=readFileSync('app/api/super-admin/inspect/company/[entityId]/360/route.ts','utf8');
    expect(company).toContain(".or(`company_id.eq.${entityId},awarded_carrier_company_id.eq.${entityId}`).in('status', EXECUTING_JOB_STATUSES)");
    expect(company).toContain('activeJobs: activeJobCount');
    expect(company).toContain('(activeJobCount === null ? 1 : 0)');
    expect(company).toContain('isExecutingJobStatus(row.status)');
  });
  it('keeps the existing 2h stale and 1h assignment thresholds and records both reasons for an overlap',()=>{
    const now=new Date('2026-12-03T09:00:00Z');
    const risk=(status:string,updated_at:string,assigned_driver_id:string|null)=>jobRiskReasons({status,updated_at,assigned_driver_id},now);
    expect(risk('on_my_way','2026-12-03T06:59:59Z','driver')).toEqual(['No lifecycle update for more than 2 hours']);
    expect(risk('allocated','2026-12-03T06:00:00Z',null)).toHaveLength(2);
    expect(risk('awarded','2026-12-03T07:59:59Z',null)).toEqual(['No driver assigned for more than 1 hour']);
    expect(risk('allocated','2026-12-03T08:00:00Z',null)).toEqual([]);
    expect(risk('loaded','2026-12-03T07:00:00Z','driver')).toEqual([]);
    expect(risk('completed','2026-12-02T09:00:00Z',null)).toEqual([]);
    expect(risk('posted','2026-12-02T09:00:00Z',null)).toEqual([]);
    expect(risk('allocated','invalid',null)).toEqual([]);
    expect(jobRiskFilter(now)).toContain('updated_at.lt.2026-12-03T07:00:00.000Z');
    expect(jobRiskFilter(now)).toContain('assigned_driver_id.is.null,updated_at.lt.2026-12-03T08:00:00.000Z');
  });
  it('uses one exact union query for the risk indicator and register rather than adding overlapping counts',()=>{
    const command=readFileSync('app/api/super-admin/command-centre/route.ts','utf8');
    const operations=readFileSync('app/api/super-admin/operations/route.ts','utf8');
    expect(command).toContain(".select('id', { count: 'exact', head: true }).or(jobRiskFilter(now))");
    expect(command).toContain('const exactJobsAtRiskCount = exactCount(uniqueJobsAtRiskCountResult)');
    expect(command).not.toContain('jobsAtRiskCount + jobsWithoutDriverCount');
    expect(operations).toContain("if (section === 'jobs-at-risk') query = query.or(jobRiskFilter(now))");
    expect(operations).toContain('risk_reasons: jobRiskReasons(job, now)');
  });
  it('uses only issued hosted enum states and actual outstanding payment states',()=>{
    for(const status of ISSUED_OUTSTANDING_INVOICE_STATUSES)for(const payment of OUTSTANDING_INVOICE_PAYMENT_STATUSES)expect(isIssuedOutstandingInvoice(status,payment)).toBe(true);
    for(const status of ['draft','Pending','void','paid',null,'unknown'])expect(isIssuedOutstandingInvoice(status,'unpaid')).toBe(false);
    for(const payment of ['paid','refunded',null,'unknown'])expect(isIssuedOutstandingInvoice('Submitted',payment)).toBe(false);
  });
  it('counts outstanding issued invoices exactly outside the capped finance snapshot',async()=>{
    mock.invoices=[
      ...Array.from({length:2000},(_,i)=>({id:'draft-'+i,status:'draft',payment_status:'unpaid',amount:10,currency:'GBP'})),
      {id:'issued-1',status:'Submitted',payment_status:'unpaid',amount:10,currency:'GBP'},
      {id:'issued-2',status:'Approved',payment_status:'partially_paid',amount:10,currency:'GBP'},
      {id:'void',status:'void',payment_status:'unpaid',amount:10,currency:'GBP'},
      {id:'paid',status:'Approved',payment_status:'paid',amount:10,currency:'GBP'},
    ];
    const response=await cockpit(req('/api/super-admin/operations-cockpit'));
    expect(response.status).toBe(200);
    const data=await response.json();
    expect(data.finance.outstandingInvoices).toBe(2);
    expect(data.coverage.complete).toBe(false);
  });
  it('uses one invoice scope for exact dashboard, company and overdue governance counts',()=>{
    for(const path of ['app/api/super-admin/stats/route.ts','app/api/super-admin/operations-cockpit/route.ts','app/api/super-admin/inspect/company/[entityId]/360/route.ts','app/api/super-admin/command-centre/route.ts']){
      const source=readFileSync(path,'utf8');
      expect(source).toContain(".in('status', ISSUED_OUTSTANDING_INVOICE_STATUSES)");
      expect(source).toContain(".in('payment_status', OUTSTANDING_INVOICE_PAYMENT_STATUSES)");
    }
  });
});
