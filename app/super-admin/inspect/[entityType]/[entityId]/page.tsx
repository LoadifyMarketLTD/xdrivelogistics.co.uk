'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Building2, Truck, UserRound, ClipboardList, FileText, ShieldCheck, FolderOpen, RefreshCw, ChevronRight, ArrowLeft } from 'lucide-react';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { Company360Panel } from '@/app/super-admin/_components/control-plane';
import { SuperAdminPage } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { eligibilityCheckRows, shouldShowFieldCopy } from '@/app/super-admin/_lib/inspectorPresentation';
import { C, DriverExecutive, RelationGroup, ReferenceCopy, displayValue, toEntityType, type InspectorPayload } from './InspectorClient';
import styles from './inspector.module.css';

const toneColor = {
  default: C.charcoal,
  muted: C.muted,
  success: C.success,
  warning: '#0A234F',
  danger: C.danger,
} as const;

function ReadOnlyInspector() {
  const params = useParams<{ entityType: string; entityId: string }>();
  const entityTypeParam = decodeURIComponent(params?.entityType ?? '').toLowerCase();
  const entityIdParam = decodeURIComponent(params?.entityId ?? '').trim();
  const entityType = toEntityType(entityTypeParam);

  const [payload, setPayload] = useState<InspectorPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSequence = useRef(0);
  const load = useCallback(async () => {
    const requestId = ++requestSequence.current;
    const current = () => requestSequence.current === requestId;
    if (!entityType || !entityIdParam) {
      setError('Invalid Platform Entity Inspector route.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const auth = await getAuthHeader();
      if (!current()) return;
      if (!auth) {
        setPayload(null);
        setError('No active Platform Owner session.');
        return;
      }

      const response = await fetch(
        `/api/super-admin/inspect/${encodeURIComponent(entityType)}/${encodeURIComponent(entityIdParam)}`,
        { headers: { Authorization: auth }, cache: 'no-store' },
      );
      const body = await response.json().catch(() => ({})) as InspectorPayload;
      if (!current()) return;
      if (!response.ok) {
        setPayload(null);
        setError(body.error ?? 'Platform Entity Inspector is unavailable.');
        return;
      }
      if (body.entityId !== entityIdParam || body.entityType !== entityType) throw new Error("Entity response mismatch");
      setPayload(body);
    } catch {
      if (!current()) return;
      setPayload(null);
      setError('Platform Entity Inspector is unavailable.');
    } finally {
      if (current()) setLoading(false);
    }
  }, [entityIdParam, entityType]);

  useEffect(() => {
    const sequence = requestSequence;
    void load();
    return () => { sequence.current++; };
  }, [load]);

  const matchingPayload = payload?.entityId === entityIdParam && payload?.entityType === entityType;
  if (loading && !matchingPayload) {
    return <div style={messageStyle}>Loading canonical entity data…</div>;
  }

  if (error || !payload || !entityType || !matchingPayload) {
    return <div role="alert" style={{ ...messageStyle, borderLeft: `4px solid ${C.danger}`, color: C.danger }}><p>{error ?? 'Inspector unavailable.'}</p><button type="button" className="sa-button" onClick={() => void load()}>Retry</button></div>;
  }

  const stableId = payload.stableId ?? payload.entityId ?? entityIdParam;
  if (entityType === "driver") return <DriverExecutive key={stableId} payload={payload} stableId={stableId} refresh={()=>void load()} refreshing={loading}/>;
  return <EntityExecutive key={entityType+':'+stableId} entityType={entityType} payload={payload} stableId={stableId} refresh={()=>void load()} refreshing={loading}/>;
}

const entityTitles: Record<string,string> = { company:'Company', vehicle:'Vehicle', user:'User', job:'Job', invoice:'Invoice', quote:'Quote', payment:'Payment', customer:'Customer', onboarding:'Onboarding', document:'Document', pod:'POD', ticket:'Support Ticket', dispute:'Dispute', case:'Case' };
const entityIcons = { company:Building2, vehicle:Truck, user:UserRound, job:ClipboardList, invoice:FileText, quote:ClipboardList, payment:FileText, customer:UserRound, onboarding:ClipboardList, document:FileText, pod:FileText, ticket:FolderOpen, dispute:ShieldCheck, case:ShieldCheck };

function EligibilityChecks({ raw }: { raw: string }) {
  const checks=eligibilityCheckRows(raw);
  if (!checks) return <span>{raw==='—'||!raw?'Not recorded':raw}</span>;
  if(!checks.length)return <span>No checks recorded.</span>;
  return <ul className={styles.eligibilityChecks}>{checks.map(check=><li key={check.key}><span>{check.label}</span><strong>{check.value}</strong></li>)}</ul>;
}

function EntityExecutive({ entityType, payload, stableId, refresh, refreshing }:  { entityType: string; payload: InspectorPayload; stableId: string; refresh:()=>void; refreshing:boolean }) {
  const [selected, setSelected] = useState('overview');
  const router=useRouter();
  const sections = payload.sections ?? [];
  const relationGroups = payload.relationshipGroups ?? [];
  const company = entityType === 'company';
  const title = entityTitles[entityType] ?? entityType;
  const Icon = entityIcons[entityType as keyof typeof entityIcons] ?? FolderOpen;
  const tabs = [
    { id:'overview', label: company ? 'Company 360' : 'Overview' },
    ...(company ? [{id:'record',label:'Record details'}] : sections.slice(1).map(section=>({id:'section:'+section.id,label:section.title}))),
    { id:'linked', label:'Linked Records' },
  ];
  const active = tabs.some(tab=>tab.id===selected) ? selected : 'overview';
  const visible = active==='record' ? sections : active==='overview' ? sections.slice(0,1) : sections.filter(section=>'section:'+section.id===active);
  const currency = sections.flatMap(section=>section.fields??[]).find(field=>field.key==='currency')?.value;
  return <SuperAdminPage><div className={styles.executive}>
    <div className={styles.executiveToolbar}>
      <nav aria-label="Breadcrumb" className={styles.crumb}><span>Entity dossiers</span><ChevronRight size={16} aria-hidden="true"/><strong aria-current="page">{title} 360</strong></nav>
      <div className={styles.executiveActions}><button className={styles.refresh} type="button" onClick={()=>router.back()}><ArrowLeft size={16}/>Back</button><button className={styles.refresh} type="button" onClick={refresh} disabled={refreshing}><RefreshCw size={16}/>{refreshing?'Refreshing':'Refresh'}</button></div>
    </div>
    <header className={styles.executiveHeader}>
      <div className={styles.executiveAvatar} aria-hidden="true"><Icon size={36}/></div>
      <div className={styles.headerIdentity}>
        <div className={styles.entityEyebrow}>{title} 360</div>
        <h1>{payload.title??title}</h1>
        <div className={styles.headerBadges}><span className={styles.readOnlyBadge}><ShieldCheck size={15}/>READ ONLY</span>{payload.status?<StatusChip value={payload.status}/>:null}</div>
        {payload.subtitle&&payload.subtitle!==payload.title?<div className={styles.headerContacts}>{payload.subtitle}</div>:null}
      </div>
    </header>
    <div className={styles.recordReference}>
      {payload.reference&&payload.reference!==stableId?<span><strong>Reference:</strong> <code>{payload.reference}</code><ReferenceCopy label="Reference" value={payload.reference}/></span>:null}
      <span><strong>Record ID:</strong> <code>{stableId}</code><ReferenceCopy label="Record ID" value={stableId}/></span>
    </div>
    {payload.available===false?<p className={styles.evidenceWarning} role="status"><strong>Source unavailable.</strong> {payload.note??'The required schema is not applied in this environment.'}</p>:null}
    <nav className={styles.dossierTabs} aria-label={title+' 360 sections'}>{tabs.map(tab=><button key={tab.id} type="button" aria-pressed={active===tab.id} onClick={()=>setSelected(tab.id)}>{tab.label}</button>)}</nav>
    {company&&active==='overview'&&payload.available!==false?<Company360Panel companyId={stableId}/>:active==='linked'?(
      <div className={styles.sectionGrid}>{relationGroups.length?relationGroups.map(group=><RelationGroup key={group.id} group={group}/>):<section className={styles.executiveCard}><h2>Linked Records</h2><p>No related entities returned.</p></section>}</div>
    ):(
      <div className={styles.dossierSections}>{visible.length?visible.map(section=><section key={section.id} className={styles.executiveCard}>
        <h2>{section.title}</h2>
        {section.description?<p className={styles.sectionDescription}>{section.description}</p>:null}
        {section.unavailable?<p className={styles.unavailable}>Unavailable{section.unavailableReason?' — '+section.unavailableReason:''}</p>:section.fields?.length?<dl className={styles.dossierFields}>{section.fields.map(entry=><div key={entry.key} className={entry.key==='eligibility_checks'?styles.fullEvidenceRow:undefined}><dt>{entry.label}</dt><dd style={{color:toneColor[entry.tone??'default']}}>{entry.key==='eligibility_checks'?<EligibilityChecks raw={entry.value}/>:displayValue(entry,currency)}{entry.copyValue&&shouldShowFieldCopy(entry)?<ReferenceCopy label={entry.label} value={entry.copyValue}/>:null}</dd></div>)}</dl>:<p>No fields returned for this section.</p>}
      </section>):<section className={styles.executiveCard}><h2>Record details</h2><p>No record sections returned.</p></section>}</div>
    )}
  </div></SuperAdminPage>;
}

const messageStyle = {
  border: `1px solid ${C.border}`,
  borderRadius: 10,
  background: C.white,
  padding: 13,
  color: C.muted,
  fontSize: 14,
} as const;

export default function Page() {
  return (
    <ProtectedRoute allowedRoles={['owner']}>
      <ReadOnlyInspector />
    </ProtectedRoute>
  );
}
