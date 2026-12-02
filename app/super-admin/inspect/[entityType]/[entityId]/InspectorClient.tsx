'use client';

import { useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import type { OperationalDriverPin, OperationalJobPin } from '@/app/super-admin/_components/SuperAdminOperationalMap';
import { UserRound, LayoutGrid, Truck, ShieldCheck, Activity, Link2, Smartphone, CalendarDays, CheckCircle2, RefreshCw, Mail, Phone, Building2, Copy, ChevronRight, FolderOpen } from 'lucide-react';

import {
  PlatformEntityLink,
  type PlatformEntityType,
} from '@/app/super-admin/_components/control-plane';
import { SuperAdminPage, SuperAdminStatusBadge } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import DriverComplianceAssessmentCell from '@/app/super-admin/_components/DriverComplianceAssessmentCell';
import { documentLabel } from '@/app/super-admin/_lib/documentLabels';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';
import styles from './inspector.module.css';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';

export const C = {
  navy: '#0B2F6B',
  blue: '#1D57D8',
  white: '#FFFFFF',
  charcoal: '#1A1F2B',
  light: '#F4F6F8',
  border: '#E5E7EB',
  muted: '#667085',
  orange: '#F5A300',
  danger: '#D92D20',
  success: '#168553',
} as const;

const INSPECTABLE_TYPES = new Set<PlatformEntityType>([
  'job', 'company', 'user', 'driver', 'vehicle', 'invoice', 'pod', 'ticket', 'dispute', 'case',
]);

type ApiField = {
  key: string;
  label: string;
  value: string;
  copyValue?: string | null;
  tone?: 'default' | 'muted' | 'success' | 'warning' | 'danger';
};

type ApiSection = {
  id: string;
  title: string;
  description?: string;
  fields?: ApiField[];
  unavailable?: boolean;
  unavailableReason?: string;
};

type ApiRelation = {
  entityType: string;
  entityId: string;
  label: string;
  reference?: string | null;
  status?: string | null;
};

type ApiRelationGroup = {
  id: string;
  title: string;
  description?: string;
  rows: ApiRelation[];
  total?: number | null;
};

type ActivityRecord = {id:string; kind:"job"|"bid"|"notification"|"review"; label:string; reference:string|null; status:string|null; date:string|null; jobId:string|null; detail:string|null};
export type InspectorPayload = {
  driverActivity?: ActivityRecord[];
  driverDocuments?: Array<{id:string; family:"driver"|"identity"; type:string; status:string|null; expiry:string|null; reviewed:string|null; fileAvailable:boolean}>;
  evidenceWarning?: string;
  liveMap?: {drivers:OperationalDriverPin[];jobs:OperationalJobPin[];routes:OperationalJobPin[];note?:string};
  driverAssessment?: import("@/app/api/super-admin/fleet/compliance/driverAssessment").DriverComplianceAssessment;
  available?: boolean;
  entityType?: string;
  entityId?: string;
  reference?: string;
  title?: string;
  subtitle?: string;
  status?: string | null;
  stableId?: string;
  sections?: ApiSection[];
  relationshipGroups?: ApiRelationGroup[];
  note?: string;
  error?: string;
};

export function toEntityType(value: string): PlatformEntityType | null {
  return INSPECTABLE_TYPES.has(value as PlatformEntityType) ? value as PlatformEntityType : null;
}

export async function copyText(value: string) {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return;
  await navigator.clipboard.writeText(value);
}

export function RelationGroup({ group }: { group: ApiRelationGroup }) {
  return (
    <section style={{ border: `1px solid ${C.border}`, borderRadius: 12, background: C.white, overflow: 'hidden' }}>
      <div style={{ minHeight: 46, padding: '8px 11px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottom: `1px solid ${C.border}`, background: '#FBFCFE' }}>
        <div>
          <strong style={{ display: 'block', color: C.navy, fontSize: 16 }}>{group.title}</strong>
          {group.description ? <span style={{ display: 'block', marginTop: 2, color: C.muted, fontSize: 14 }}>{group.description}</span> : null}
        </div>
        <span style={{ color: C.muted, fontSize: 14 }}>{group.total ?? group.rows.length}</span>
      </div>
      <div style={{ display: 'grid', gap: 6, padding: 10 }}>
        {group.rows.length ? group.rows.map((row, index) => {
          const linkedType = toEntityType(row.entityType);
          return (
            <div key={`${row.entityType}:${row.entityId}:${index}`} style={{ minHeight: 42, padding: '7px 9px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, alignItems: 'center', border: `1px solid ${C.border}`, borderRadius: 9, background: C.white }}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', color: C.charcoal, fontSize: 14, overflowWrap: 'anywhere' }}>{row.label}</strong>
                <div style={{ marginTop: 3, display: 'flex', gap: 6, flexWrap: 'wrap', color: C.muted, fontSize: 14 }}>
                  <span>{row.entityType}</span>
                  {row.reference ? <code>{row.reference}</code> : null}
                  {row.status ? <span>· {row.status}</span> : null}
                </div>
              </div>
              {linkedType ? <PlatformEntityLink entityType={linkedType} entityId={row.entityId} compact>Inspect</PlatformEntityLink> : null}
            </div>
          );
        }) : <div style={{ color: C.muted, fontSize: 14 }}>No linked records returned.</div>}
      </div>
    </section>
  );
}



function DriverDocumentRegister({rows}: {rows: NonNullable<InspectorPayload['driverDocuments']>}) {
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [preview,setPreview]=useState<{id:string;url:string}|null>(null);
  const view=async(row:typeof rows[number])=>{
    setBusy(row.id);setError(null);setPreview(null);
    try {
      const auth=await getAuthHeader();
      if(!auth) throw new Error('Session expired. Sign in again.');
      const res=await fetch('/api/super-admin/compliance/documents',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({documentFamily:row.family,id:row.id})});
      const data=await res.json();
      if(!res.ok||!data.url) throw new Error(data.error??'Secure preview unavailable.');
      setPreview({id:row.id,url:data.url});
    } catch(e){setError(e instanceof Error?e.message:'Secure preview unavailable.');}
    finally{setBusy(null);}
  };
  return <section className={styles.executiveCard}><h2>Document register</h2>{error&&<p role="alert">{error}</p>}{!rows.length?<p>No documents recorded.</p>:<div className={styles.documentScroll}><table className={styles.documentTable}><thead><tr>{['Document','Review status','Expiry','Last reviewed','Action'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{documentLabel(row.type,row.family)}</td><td><StatusChip value={row.status??'unknown'}/></td><td>{formatRecordedDate(row.expiry)}</td><td>{formatRecordedDate(row.reviewed)}</td><td><button type="button" className="sa-button" disabled={busy!==null||!row.fileAvailable} onClick={()=>void view(row)}>{busy===row.id?'Opening…':'View'}</button>{preview?.id===row.id&&<a href={preview.url} target="_blank" rel="noopener noreferrer">Open secure preview</a>}</td></tr>)}</tbody></table></div>}</section>;
}

const DriverMap = dynamic(() => import('@/app/super-admin/_components/SuperAdminOperationalMap'), {ssr:false});
const executiveIcons = [LayoutGrid, UserRound, Truck, ShieldCheck, Activity, Link2];
const driverTabs = ['Overview', 'Identity & Access', 'Vehicle & Operations', 'Compliance', 'Activity', 'Linked Records'] as const;
const complianceTabs = ['Driver Documents', 'Identity Documents', 'Onboarding', 'Risk & Requirements'] as const;
const londonDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London', day: '2-digit', month: 'short', year: 'numeric',
});
const londonTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London', day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
});

function formatRecordedDate(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Not recorded';
  if (value.length === 10) return londonDate.format(date);
  // ICU versions in Node and Chromium can spell the same UK zone GMT or GMT+0.
  // Normalize zone labels, not the instant or the London-local wall time.
  return londonTime.formatToParts(date).map(part => part.type === 'timeZoneName'
    ? (/^(?:GMT|UTC)(?:[+-]0{1,2}(?::00)?)?$/.test(part.value) ? 'GMT'
      : /^(?:GMT|UTC)\+0?1(?::00)?$/.test(part.value) ? 'BST' : part.value)
    : part.value).join('');
}

const stateFields = new Set(['account_type', 'status', 'profile_status', 'profile_role', 'driver_type', 'availability',
  'operational_status', 'vehicle_status', 'location_source', 'onboarding_status', 'onboarding_step', 'onboarding_risk']);
function displayValue(entry?: ApiField) {
  if (!entry?.value || entry.value === '—') return 'Not recorded';
  if (/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(entry.value)) return formatRecordedDate(entry.value);
  if (entry.value === '[]') return entry.key === 'equipment' ? 'No equipment recorded' : 'None recorded';
  if (stateFields.has(entry.key)) return entry.value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  return entry.value;
}

function ReferenceCopy({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      if (!navigator.clipboard) throw new Error();
      await navigator.clipboard.writeText(value);
      setMessage('Copied');
    } catch {
      setMessage('Select the reference to copy it manually.');
    }
  }
  return <>
    <button type="button" className={styles.copyIcon} aria-label={`Copy ${label}`} onClick={() => void copy()}>
      <Copy size={16} aria-hidden="true"/>
    </button>
    <span className={styles.copyFeedback} role="status">{message}</span>
  </>;
}

function ExecutiveTabs<T extends string>({items, active, change, label}: {items: readonly T[]; active:T; change:(item:T)=>void; label:string}) {
  return <nav className={styles.executiveTabs} aria-label={label}>{items.map((item,index)=>{const Icon=items.length===6?executiveIcons[index]:null;return <button key={item} type="button" aria-pressed={active===item} onClick={()=>change(item)}>{Icon&&<Icon size={19} aria-hidden="true"/>}{item}</button>;})}</nav>;
}
function ActivityRegister({title,records,timeline=false}:{title:string;records:ActivityRecord[];timeline?:boolean}) {
  const [page,setPage]=useState(0);
  const sorted = [...records].sort((a,b) => (b.date ?? '').localeCompare(a.date ?? '') || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  const safePage=Math.min(page,Math.max(0,Math.ceil(sorted.length/8)-1));
  return <section className={styles.executiveCard}><h2>{title}</h2>{sorted.length===0?<p>No records available.</p>:<><div className={styles.documentScroll}><table className={styles.documentTable}><thead><tr>{timeline&&<th>Source</th>}<th>Record</th><th>Status</th><th>Recorded</th><th>Related job</th></tr></thead><tbody>{sorted.slice(safePage*8,safePage*8+8).map(row=><tr key={row.kind+':'+row.id}>{timeline&&<td>{row.kind}</td>}<td><strong>{row.reference??row.label.replaceAll('_',' ')}</strong>{row.reference&&<div>{row.label}</div>}{row.detail&&<div>{row.detail}</div>}</td><td>{row.status?<StatusChip value={row.status}/>: 'Not applicable'}</td><td>{formatRecordedDate(row.date)}</td><td>{row.jobId?<PlatformEntityLink entityType="job" entityId={row.jobId} compact>Inspect</PlatformEntityLink>:'—'}</td></tr>)}</tbody></table></div><div className={styles.activityPager}><span>Recent records {safePage*8+1}–{Math.min(sorted.length,safePage*8+8)} of {sorted.length} loaded</span><button className="sa-button" disabled={safePage===0} onClick={()=>setPage(safePage-1)}>Previous</button><button className="sa-button" disabled={(safePage+1)*8>=sorted.length} onClick={()=>setPage(safePage+1)}>Next</button></div></>}</section>;
}
export function DriverExecutive({payload, stableId, refresh, refreshing}: {payload:InspectorPayload; stableId:string; refresh:()=>void; refreshing:boolean}) {
  const [tab,setTab]=useState<typeof driverTabs[number]>('Overview');
  const [sub,setSub]=useState<typeof complianceTabs[number]>('Driver Documents');
  const sections=payload.sections??[], groups=payload.relationshipGroups??[];
  const section=(id:string)=>sections.find(s=>s.id===id);
  const field=(id:string,key:string)=>section(id)?.fields?.find(f=>f.key===key);
  const val=(id:string,key:string)=>displayValue(field(id,key));
  const card=(id:string,title:string,keys?:string[], action?: ReactNode)=>{
    const source=section(id);
    const fields=(source?.fields??[]).filter(f=>keys?keys.includes(f.key):f.key!=='licence');
    return <section className={styles.executiveCard} key={title}><h2>{title}</h2>{source?.unavailable||!fields.length?<p>{source?.unavailableReason??'No records available.'}</p>:<dl>{fields.map(f=><div key={f.key}><dt>{f.label}</dt><dd>{displayValue(f)}</dd></div>)}</dl>}{action && <footer className={styles.cardFooter}>{action}</footer>}</section>;
  };
  const related=(ids:string[])=>groups.filter(g=>ids.includes(g.id)).map(g=><RelationGroup key={g.id} group={g}/>);
  const link=(id:string,label:string)=>{const r=groups.find(g=>g.id===id)?.rows[0];const type=r&&toEntityType(r.entityType);return r&&type?<PlatformEntityLink entityType={type} entityId={r.entityId} compact accessibleLabel={label}>{label}</PlatformEntityLink>:null;};
  const assessment=payload.driverAssessment;
  const eligibility=assessment?.operationalEligibility.state;
  const requirements=assessment?.personalRequirements;
  const access = val('access','app_access');
  const appAccess = access === 'Yes' ? 'Enabled' : access === 'No' ? 'Disabled' : 'Not recorded';
  return <SuperAdminPage><div className={styles.executive}>
    <div className={styles.executiveToolbar}><nav aria-label="Breadcrumb" className={styles.crumb}><a href="/super-admin/users/drivers">Drivers</a><ChevronRight size={16} aria-hidden="true"/><strong aria-current="page">Driver 360</strong></nav><div className={styles.executiveActions}><button type="button" className={styles.refresh} onClick={refresh} disabled={refreshing}><RefreshCw size={16}/> {refreshing?"Refreshing":"Refresh"}</button>{link('company','View Company')}{link('vehicles','View Vehicle')}</div></div>
    <header className={styles.executiveHeader}>
      <div className={styles.executiveAvatar} aria-hidden="true"><UserRound size={40}/></div>
      <div className={styles.headerIdentity}><h1>{payload.title??'Driver'}</h1>
        <div className={styles.headerBadges}><span><UserRound size={15}/>{val('identity','driver_type')}</span><span><Building2 size={15}/>{val('identity','company')}</span><StatusChip value={payload.status??'unknown'}/><span><Smartphone size={15}/>App access: {appAccess}</span><SuperAdminStatusBadge label={eligibility === "eligible" ? "Eligible" : eligibility === "blocked" ? "Restricted" : "Eligibility unavailable"} tone={eligibility === "eligible" ? "success" : eligibility === "blocked" ? "warning" : "neutral"}/></div>
        <div className={styles.headerContacts}><span><Mail size={16}/>{val('identity','email')}</span><span><Phone size={16}/>{val('identity','phone')}</span>{section('vehicle')&&!section('vehicle')?.unavailable&&<span><Truck size={17}/>{val('vehicle','registration')} — {val('vehicle','vehicle')}</span>}</div>
      </div>
    </header>
    <div className={styles.recordReference}><span><strong>Driver ID:</strong> <code>{stableId}</code> <ReferenceCopy label="Driver ID" value={stableId}/></span><span><strong>User ID:</strong> <code>{val('identity','user_id')}</code>{field('identity','user_id')?.copyValue&&<ReferenceCopy label="User ID" value={val('identity','user_id')}/>}</span><span><strong>Created:</strong> {val('identity','created_at')}</span><span><strong>Updated:</strong> {val('identity','updated_at')}</span></div>
    {payload.evidenceWarning&&<p className={styles.evidenceWarning} role="status">{payload.evidenceWarning}</p>}<ExecutiveTabs items={driverTabs} active={tab} change={setTab} label="Driver 360 sections"/>
    {tab==='Overview'&&<><div className={styles.executiveMetrics}>{[['Driver status',val('access','status')],['App access',val('access','app_access')==='Yes'?'Enabled':val('access','app_access')==='No'?'Disabled':'Not recorded'],['Assigned vehicle',section('vehicle')?.unavailable?'Not assigned':val('vehicle','registration')],['Compliance assessment',requirements?.state==='reported'?'Requirements reported':'Not assessed'],['Operational eligibility',eligibility??'Unavailable'],['Availability',val('readiness','availability')]].map(([label,value],index)=>{const Icon=[CheckCircle2,Smartphone,Truck,ShieldCheck,CheckCircle2,CalendarDays][index];return <div key={label}><span className={styles.metricIcon}><Icon size={22}/></span><div><span>{label}</span><strong data-state={value.toLowerCase()}>{value}</strong></div></div>;})}</div><div className={styles.sectionGrid}>{card('identity','Driver Summary',['full_name','driver_type','company','email','phone'])}{card('readiness','Operational Summary',['availability','commercial_bid','international','destination_priority','destination_radius','operational_status'])}{card('vehicle','Current Vehicle',['registration','vehicle','vehicle_status','available','tracked','payload','tail_lift','equipment'], link('vehicles','Inspect Vehicle'))}{card('compliance','Compliance Snapshot',['driver_documents','identity_documents','outstanding_requirements','onboarding_status','onboarding_risk','expiry_alerts'], <button type="button" className={styles.contextButton} onClick={()=>setTab('Compliance')}>Open Compliance <ChevronRight size={16}/></button>)}</div></>}
    {tab==='Identity & Access'&&<div className={styles.sectionGrid}>{card('identity','Personal Identity',['display_name','full_name','email','phone','driver_type','company'])}{card('access','Account & Access')}{card('identity','Technical Identity',['user_id','created_at','updated_at'])}</div>}
    {tab==='Vehicle & Operations'&&<div className={styles.sectionGrid}>{card('vehicle','Assigned Vehicle')}{card('readiness','Operational Permissions')}{card('live-position','Live Position & Tracking')}{payload.liveMap?.drivers.some(p=>p.location?.lat!=null&&p.location?.lng!=null&&Number.isFinite(p.location.lat)&&Number.isFinite(p.location.lng))&&<section className={styles.executiveCard}><h2>Location map</h2><DriverMap drivers={payload.liveMap.drivers} jobs={payload.liveMap.jobs} routes={payload.liveMap.routes}/><p>{payload.liveMap.note}</p></section>}{related(['vehicles','live-job'])}</div>}
    {tab==='Compliance'&&<><ExecutiveTabs items={complianceTabs} active={sub} change={setSub} label="Compliance sections"/><div className={styles.complianceGrid}>{sub==='Driver Documents'&&<DriverDocumentRegister key='driver' rows={(payload.driverDocuments??[]).filter(d=>d.family==='driver')}/>}{sub==='Identity Documents'&&<DriverDocumentRegister key='identity' rows={(payload.driverDocuments??[]).filter(d=>d.family==='identity')}/>}{sub==='Onboarding'&&card('onboarding-history','Onboarding')}{sub==='Risk & Requirements'&&<>{card('compliance','Risk & Requirements')}<section className={styles.executiveCard}><h2>Operational eligibility</h2><div className={styles.assessment}><DriverComplianceAssessmentCell assessment={assessment}/></div></section></>}</div></>}
    {tab==='Activity'&&<div className={styles.activityGrid}><p className={styles.activityScope}>Recent activity includes up to 50 records per category. The timeline uses their creation dates.</p>{(['job','bid','notification','review'] as const).map((kind,index)=><ActivityRegister key={kind} title={['Recent Jobs','Marketplace Bids','Notifications','Reviews'][index]} records={(payload.driverActivity??[]).filter(row=>row.kind===kind)}/>)}{card('alerts','Load Alerts & Preferences')}{groups.some(g=>g.id==='live-job') ? related(['live-job']) : <section className={styles.executiveCard}><h2>Current tracked job</h2><p>No tracked job reported.</p></section>}<div className={styles.activityTimeline}><ActivityRegister title="Activity Timeline — recorded creation events" timeline records={payload.driverActivity??[]}/></div></div>}
    {tab==='Linked Records'&&<div className={styles.sectionGrid}>{groups.length ? related(groups.map(g=>g.id)) : <section className={styles.executiveCard}><h2><FolderOpen size={18} aria-hidden="true"/> Linked records</h2><p>No related records were returned for this driver.</p></section>}</div>}
  </div></SuperAdminPage>;
}
