import { describe,expect,it,vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
vi.mock('@/app/super-admin/_components/SuperAdminOperationalMap',()=>({default:()=>null}));
vi.mock('@/app/super-admin/_lib/getAuthHeader',()=>({getAuthHeader:vi.fn()}));
import { CompanyRegisters } from '../app/super-admin/_components/control-plane/Company360Panel';
const groups=[
 {label:'Support tickets',kind:'ticket',rows:[{id:'ticket-1',title:'Ticket only'}]},
 {label:'Review evidence',rows:[],empty:'No review evidence returned.'},
 {label:'Platform cases',kind:'case',rows:Array.from({length:60},(_,i)=>({id:'case-'+(i+1),title:'Case record '+(i+1),status:'open',entity_type:'job',created_at:'2026-12-01T12:00:00Z'}))},
 {label:'Job disputes',kind:'dispute',rows:[]},
 {label:'Invoice disputes',kind:'dispute',rows:[{id:'invoice-dispute-1',title:'Invoice dispute only'}]},
 {label:'Fraud review',rows:[]},
];
describe('Company domain registers',()=>{
 it('renders exactly one full-width table for the selected group, not six parallel lists',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={groups} initial="Platform cases"/>);
  expect(html.match(/<table\b/g)).toHaveLength(1);
  expect(html).not.toMatch(/<\/thead>\s+<tbody/);
  expect(html).toContain('Case record 10');
  expect(html).not.toContain('Case record 11');
  expect(html).not.toContain('Ticket only');
  expect(html).not.toContain('Invoice dispute only');
  expect(html).toContain('1–10 of 60 loaded');
  expect(html).toContain('/super-admin/inspect/case/case-1');
  expect(html).toContain('60 loaded records');
 });
 it('renders a compact empty state without unrelated tables',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={groups} initial="Review evidence"/>);
  expect(html).toContain('No review evidence returned.');
  expect(html).not.toContain('<table');
  expect(html).not.toContain('Case record 1');
 });
 it('preserves each domain record and its canonical route',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={groups} initial="Invoice disputes"/>);
  expect(html).toContain('Invoice dispute only');
  expect(html).toContain('/super-admin/inspect/dispute/invoice-dispute-1');
  expect(html).not.toContain('Case record 1');
 });
});

describe('Company register evidence and coverage',()=>{
 it('does not invent a zero count for an unavailable source',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={[{label:'Review evidence',rows:[],available:false}]}/>);
  expect(html).toContain('Source unavailable');
  expect(html).not.toContain('0 loaded records');
  expect(html).not.toContain('No linked records');
  expect(html).not.toContain('<table');
 });
 it('keeps partial evidence visible with an explicit coverage warning',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={[{label:'Job disputes',kind:'dispute',available:false,rows:[{id:'partial-1',title:'Recorded dispute'}]}]}/>);
  expect(html).toContain('Partial source coverage');
  expect(html).toContain('Recorded dispute');
  expect(html).toContain('1 partial records');
 });
 it('retains case authority, priority, resolution and canonical route',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={[{label:'Support tickets',kind:'ticket',rows:[{id:'ticket-2',subject:'Recorded ticket',priority:'urgent',assigned_to_user_id:'operator-1',resolution_note:'Recorded resolution',status:'closed'}]}]}/>);
  for(const value of ['Recorded ticket','Priority','urgent','Assigned operator','operator-1','Recorded resolution','/super-admin/inspect/ticket/ticket-2']) expect(html).toContain(value);
 });
 it('retains document expiry, risk and ownership evidence',()=>{
  const html=renderToStaticMarkup(<CompanyRegisters groups={[{label:'Driver documents',rows:[{id:'doc-1',doc_type:'insurance',driver_id:'driver-1',expiry_date:'2026-12-31',risk_status:'high'}]}]}/>);
  for(const value of ['Expiry','Risk','high','driver-1']) expect(html).toContain(value);
 });
});