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
