'use client';
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {useCompanyWorkspaceData} from './useCompanyWorkspaceData';
import {AlertBanner} from './WorkspaceUI';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import DataTable from './hercules/original/components/data-table';
import KpiCard from './hercules/original/components/kpi-card';
import {Button} from './hercules/original/components/ui/button';
import {Input} from './hercules/original/components/ui/input';
import {NativeSelect} from './hercules/original/components/ui/native-select';
import {FileBarChart} from 'lucide-react';
import './hercules/original/hercules-source-scoped.css';
import {downloadXlsx,type SpreadsheetSheet} from '../../../lib/spreadsheetExport';
import {deriveCompanyReports,makeReportSheets,reportCell,reportPeriod,reportSections,type ReportSection} from './companyAdminReportsModel';
import {validDiaryDate} from './companyAdminDiaryFilters';

export default function CompanyAdminReports(){
 const data=useCompanyWorkspaceData();
 const [section,setSection]=useState<ReportSection>('Overview');
 const [preset,setPreset]=useState('30');
 const [period,setPeriod]=useState(()=>reportPeriod('30'));
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const valid=(!period.from||validDiaryDate(period.from))&&(!period.to||validDiaryDate(period.to))&&(!period.from||!period.to||period.from<=period.to);
 const report=useMemo(()=>deriveCompanyReports(data,period),[data,period]);
 const chosen=report.tables.find(t=>t.name===section);
 const full=makeReportSheets(report,'Full',period);
 const partial=report.tables.some(t=>!t.verified);
 async function exportWorkbook(which:ReportSection|'Full'){
  if(!valid||busy||data.loading)return;
  const sheets=makeReportSheets(report,which,period);if(!sheets.some(s=>s.name!=='Summary'))return;
  setBusy(true);setError('');
  try{await downloadXlsx('xdrive-company-'+which.toLowerCase()+'-report.xlsx',sheets)}catch{setError('The Excel export could not be generated. Please retry.')}finally{setBusy(false)}
 }
 const money=(value:number,currency:string)=>new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(value);
 return <div className="hercules-original-surface" data-hercules-company-reports><PageContainer><PageHeader eyebrow="Company intelligence" title="Reports & Statistics" description="Operational activity and recorded financial evidence for this company. Periods use UK calendar dates; lifecycle states and fleet availability reflect current records."/>
 {data.error&&<AlertBanner tone="warning">{data.error}</AlertBanner>}
 {error&&<AlertBanner tone="danger">{error}</AlertBanner>}
 {partial&&<AlertBanner tone="warning">Some datasets are unavailable or incomplete. Unverified totals and worksheets are withheld; the workbook summary records coverage.</AlertBanner>}
 <section className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4" aria-label="Report controls">
 <label className="grid gap-2 text-sm font-medium">Reporting period<NativeSelect className="w-full" aria-label="Reporting period" value={preset} onChange={e=>{const v=e.target.value;setPreset(v);if(v!=='custom')setPeriod(reportPeriod(v))}}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All available records</option><option value="custom">Custom period</option></NativeSelect></label>
 <label className="grid gap-2 text-sm font-medium">From<Input type="date" value={period.from} onChange={e=>{setPreset('custom');setPeriod(p=>({...p,from:e.target.value}))}}/></label><label className="grid gap-2 text-sm font-medium">To<Input type="date" value={period.to} onChange={e=>{setPreset('custom');setPeriod(p=>({...p,to:e.target.value}))}}/></label>
 <Button variant="secondary" disabled={data.loading||busy} onClick={()=>void data.refresh()}>Refresh</Button>
 <Button variant="secondary" disabled={!valid||busy||data.loading||full.length<=1} onClick={()=>void exportWorkbook('Full')}>{busy?'Exporting…':'Export Full Workbook'}</Button>
 </section>
 {!valid&&<AlertBanner tone="danger">Enter a valid reporting range. From must not be after To.</AlertBanner>}
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{report.tables.map(t=><button key={t.name} type="button" className="rounded-xl text-left" onClick={()=>setSection(t.name)}><KpiCard icon={FileBarChart} label={t.name==="Drivers"||t.name==="Vehicles"?t.name+" (current)":t.name} value={valid&&t.verified?String(t.rows.length):null} hint={t.verified?"Company records":"Data incomplete"}/></button>)}</div>
 <nav role="tablist" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1" aria-label="Report categories">{reportSections.map(t=><Button variant={section===t?"default":"secondary"} key={t} role="tab" type="button" aria-selected={section===t} data-active={section===t?'true':'false'} onClick={()=>setSection(t)}>{t}</Button>)}</nav>
 {valid&&(section==='Overview'?<div className="grid gap-4 xl:grid-cols-2">
 <Panel bodyClassName="space-y-3 p-4" title="Load lifecycle" description="Own non-draft loads created during the selected period."><div className="space-y-2">{report.statuses.map(r=><div key={r.label} className="grid grid-cols-[minmax(90px,1fr)_2fr_auto] items-center gap-2"><span>{r.label.replaceAll('_',' ')}</span><progress max={Math.max(1,report.statuses.reduce((n,v)=>n+v.count,0))} value={r.count}/><b>{r.count}</b></div>)}</div>{!report.statuses.length&&<p>No verified load activity for this period.</p>}</Panel>
 <Panel bodyClassName="space-y-3 p-4" title="Commercial evidence" description="Issued invoice gross values by currency and commercial direction. Credit notes, void, draft and refunded records excluded from these gross totals."><p>Issued records: {report.issuedCount??'Unavailable'}</p>{report.financial.map(r=><p key={r.direction+r.currency}><strong>{r.direction==='receivable'?'Receivable':'Payable'} · {r.currency}</strong> — {money(r.gross,r.currency)} ({r.count})</p>)}{!!report.missingFinancial&&<p>{report.missingFinancial} issued records excluded from monetary totals because amount or currency is missing.</p>}<p>Gross is not cash received or outstanding balance. <Link href="/admin/finance/statements">Open finance statements</Link></p></Panel>
 <Panel bodyClassName="space-y-3 p-4" title="Top routes" description="Own loads by recorded collection and delivery location.">{report.routes.map(r=><p key={r.label}>{r.label} <strong>{r.count}</strong></p>)}{!report.routes.length&&<p>No verified routes.</p>}</Panel>
 <Panel bodyClassName="space-y-3 p-4" title="Vehicle demand" description="Requested vehicle types on own loads.">{report.vehicleTypes.map(r=><p key={r.label}>{r.label.replaceAll('_',' ')} <strong>{r.count}</strong></p>)}{!report.vehicleTypes.length&&<p>No verified vehicle demand.</p>}</Panel>
 <Panel bodyClassName="space-y-3 p-4" title="Execution performance" description="Bookings by scheduled collection date."><p>Completed: {report.completed??'Unavailable'}</p><p>On-time performance: not measured by this report.</p></Panel>
 <Panel bodyClassName="space-y-3 p-4" title="Reporting coverage">{report.tables.map(t=><p key={t.name}><strong>{t.name}</strong> — {t.verified?'Available':'Unavailable / partial'}</p>)}</Panel>
 </div>:chosen&&<Panel bodyClassName="space-y-3 p-4" title={chosen.name+' report'} description={chosen.basis} actions={<Button variant="secondary" disabled={!chosen.verified||busy||data.loading} onClick={()=>void exportWorkbook(chosen.name)}>Export XLSX</Button>}>{!chosen.verified?<p>Verified records unavailable. Refresh or review data access.</p>:<><p>{chosen.rows.length} records</p><DataTable<{record:SpreadsheetSheet["rows"][number];id:string}> rows={chosen.rows.map((record,index)=>({record,id:String(index)}))} columns={chosen.columns.map(c=>({key:c.key,header:c.header,cell:row=>reportCell(row.record[c.key])}))} rowKey={row=>row.id} pageSize={25} emptyTitle="No records match this period."/>{!chosen.rows.length&&<p>No records match this period.</p>}</>}</Panel>)}
 </PageContainer></div>
}
