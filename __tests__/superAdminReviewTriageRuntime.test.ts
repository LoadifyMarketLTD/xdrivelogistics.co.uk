import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
type Row=Record<string,unknown>;
const m=vi.hoisted(()=>({owner:vi.fn(),reads:0,fail:false,missingCount:false,tables:{} as Record<string,Row[]>}));
class Query {
 private filters:((row:Row)=>boolean)[]=[];
 private from=0;private to=Infinity;
 constructor(private table:string){}
 select(){return this;}
 gte(k:string,v:number){this.filters.push(r=>typeof r[k]==='number'&&Number(r[k])>=v);return this;}
 lte(k:string,v:number){this.filters.push(r=>typeof r[k]==='number'&&Number(r[k])<=v);return this;}
 in(k:string,v:unknown[]){this.filters.push(r=>v.includes(r[k]));return this;}
 order(){return this;}
 range(a:number,b:number){this.from=a;this.to=b+1;return this;}
 then<T>(resolve:(v:{data:Row[];count:number|null;error:object|null})=>T){
  const rows=(m.tables[this.table]??[]).filter(r=>this.filters.every(f=>f(r)));
  return Promise.resolve({data:rows.slice(this.from,this.to),count:m.missingCount?null:rows.length,error:m.fail?{message:'Unavailable'}:null}).then(resolve);
 }
}
vi.mock('../app/api/_lib/supabaseAdmin',()=>({isSupabaseAdminConfigured:true,supabaseAdmin:{from:(table:string)=>{m.reads++;return new Query(table);}}}));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner',()=>({verifyPlatformOwner:m.owner}));
import { GET } from '../app/api/super-admin/support/route';
const request=(query='')=>GET(new NextRequest('http://localhost/api/super-admin/support?section=complaints'+query));
beforeEach(()=>{
 m.owner.mockResolvedValue({id:'owner'});m.reads=0;m.fail=false;m.missingCount=false;
 m.tables={reviews:[
 {id:'one',company_id:'a',reviewer_company_id:'b',reviewed_user_id:'u',reviewer_user_id:'v',job_id:'j',rating:1,comment:'poor'},
 {id:'two',company_id:'a',rating:2},
 {id:'three',company_id:'a',rating:3},
 {id:'five',company_id:'a',rating:5},
 {id:'unknown',company_id:null,rating:null}
 ],companies:[{id:'a',name:'Reviewed company'},{id:'b',name:'Reviewer company'}]};
});
describe('Review evidence and complaint triage',()=>{
 it('filters before pagination with exact low-rating counts and preserves provenance',async()=>{
  const r=await request('&reviewScope=triage&limit=1');
  expect(r.status).toBe(200);
  const b=await r.json();
  expect(b.summary.reviews_for_triage).toBe(2);
  expect(b.pagination).toMatchObject({total:2,hasNextPage:true});
  expect(b.rows[0]).toMatchObject({id:'one',company_name:'Reviewed company',reviewer_company_name:'Reviewer company',reviewed_user_id:'u',reviewer_user_id:'v',job_id:'j'});
  expect(b.note).toContain('not formal complaints');
  const second=await(await request('&reviewScope=triage&limit=1&page=2')).json();
  expect(second.rows.map((x:Row)=>x.id)).toEqual(['two']);
 });
 it('preserves all reviews including positive and unrated evidence without calling them complaints',async()=>{
  const b=await(await request('&reviewScope=all')).json();
  expect(b.summary.all_reviews).toBe(5);
  expect(b.rows.map((x:Row)=>x.id)).toEqual(['one','two','three','five','unknown']);
  expect(b.rows[4].company_name).toBe('Not recorded');
 });
 it('preserves legacy default scope',async()=>expect((await(await request()).json()).pagination.total).toBe(5));
 it('rejects invalid scope before reads',async()=>{expect((await request('&reviewScope=invalid')).status).toBe(400);expect(m.reads).toBe(0);});
 it('rejects unauthorized callers before reads',async()=>{m.owner.mockResolvedValue(null);expect((await request('&reviewScope=triage')).status).toBe(403);expect(m.reads).toBe(0);});
 it('does not treat missing source or count as an empty result',async()=>{m.fail=true;expect((await request('&reviewScope=triage')).status).toBe(500);m.fail=false;m.missingCount=true;expect((await request('&reviewScope=triage')).status).toBe(500);});
});
