'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

import ProtectedRoute from '@/app/components/ProtectedRoute';
import {
  Company360Panel,
  PlatformEntityLink,
  type PlatformEntityType,
} from '@/app/super-admin/_components/control-plane';
import { SuperAdminPage, SuperAdminPageHeader } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';
import styles from './inspector.module.css';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';

const C = {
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

type InspectorPayload = {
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

const toneColor = {
  default: C.charcoal,
  muted: C.muted,
  success: C.success,
  warning: '#9A6700',
  danger: C.danger,
} as const;

function toEntityType(value: string): PlatformEntityType | null {
  return INSPECTABLE_TYPES.has(value as PlatformEntityType) ? value as PlatformEntityType : null;
}

async function copyText(value: string) {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return;
  await navigator.clipboard.writeText(value);
}

function RelationGroup({ group }: { group: ApiRelationGroup }) {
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

function ReadOnlyInspector() {
  const params = useParams<{ entityType: string; entityId: string }>();
  const entityTypeParam = decodeURIComponent(params?.entityType ?? '').toLowerCase();
  const entityIdParam = decodeURIComponent(params?.entityId ?? '').trim();
  const entityType = toEntityType(entityTypeParam);

  const [payload, setPayload] = useState<InspectorPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!entityType || !entityIdParam) {
      setError('Invalid Platform Entity Inspector route.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const auth = await getAuthHeader();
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
      if (!response.ok) {
        setPayload(null);
        setError(body.error ?? 'Platform Entity Inspector is unavailable.');
        return;
      }
      setPayload(body);
    } catch {
      setPayload(null);
      setError('Platform Entity Inspector is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [entityIdParam, entityType]);

  useEffect(() => { void load(); }, [load]);

  if (loading) {
    return <div style={messageStyle}>Loading canonical entity data…</div>;
  }

  if (error || !payload || !entityType) {
    return <div role="alert" style={{ ...messageStyle, borderLeft: `4px solid ${C.danger}`, color: C.danger }}>{error ?? 'Inspector unavailable.'}</div>;
  }

  const sections = payload.sections ?? [];
  const relationGroups = payload.relationshipGroups ?? [];
  const stableId = payload.stableId ?? payload.entityId ?? entityIdParam;

  return (
    <SuperAdminPage>
      <SuperAdminPageHeader
        eyebrow={`${entityType.charAt(0).toUpperCase()}${entityType.slice(1)} details`}
        title={payload.title ?? 'Record details'}
        description={payload.subtitle ?? 'Inspect the record, supporting information and linked activity.'}
        meta={<div className={styles.headerMeta}><span>READ ONLY</span>{payload.status ? <StatusChip value={payload.status} /> : null}</div>}
        actions={<button type="button" onClick={() => void load()} className="sa-button">Refresh</button>}
      />
      <div className={styles.recordReference}>
        {payload.reference && payload.reference !== stableId ? <span>Reference: <strong>{payload.reference}</strong></span> : null}
        <span>Record ID: <code>{stableId}</code></span>
        <button type="button" onClick={() => void copyText(stableId)} className="sa-button">Copy ID</button>
      </div>
      {payload.available === false ? (
        <div style={{ ...messageStyle, marginBottom: 14, borderLeft: `4px solid ${C.orange}` }}>
          <strong>Source unavailable.</strong> {payload.note ?? 'The required schema is not applied in this environment.'}
        </div>
      ) : null}

      {entityType === 'company' && payload.available !== false ? <Company360Panel companyId={stableId} /> : null}

      <section style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 9 }}>
          <h2 style={{ margin: 0, color: C.navy, fontSize: 18, fontWeight: 900 }}>Record details</h2>
          <p style={{ margin: '3px 0 0', color: C.muted, fontSize: 14 }}>Open a section to review account details, documents and operational information.</p>
        </div>
        <div className={styles.sectionGrid}>
          {sections.length ? sections.map((section, index) => (
            <details key={section.id} open={index === 0} className={styles.recordSection}>
              <summary style={{ minHeight: 48, padding: '0 11px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, listStyle: 'none', cursor: 'pointer', background: '#FBFCFE' }}>
                <span>
                  <strong style={{ display: 'block', color: C.navy, fontSize: 16 }}>{section.title}</strong>
                  {section.description ? <span style={{ display: 'block', marginTop: 2, color: C.muted, fontSize: 14 }}>{section.description}</span> : null}
                </span>
                <span className={styles.disclosureIndicator} aria-hidden="true" />
              </summary>
              <div style={{ borderTop: `1px solid ${C.border}`, padding: 10 }}>
                {section.unavailable ? (
                  <div style={{ color: '#9A6700', fontSize: 14 }}>Unavailable{section.unavailableReason ? ` — ${section.unavailableReason}` : ''}</div>
                ) : section.fields?.length ? (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {section.fields.map((entry) => (
                      <div key={entry.key} className={styles.fieldRow}>
                        <span style={{ color: C.muted, fontSize: 14, fontWeight: 800 }}>{entry.label}</span>
                        <span style={{ minWidth: 0, color: toneColor[entry.tone ?? 'default'], fontSize: 14, fontWeight: 650, overflowWrap: 'anywhere' }}>
                          {entry.value}
                          {entry.copyValue ? <button type="button" className="sa-button" onClick={() => void copyText(entry.copyValue as string)} style={{ minHeight: 40, padding: '0 7px', marginLeft: 6 }}>Copy</button> : null}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : <div style={{ color: C.muted, fontSize: 14 }}>No fields returned for this section.</div>}
              </div>
            </details>
          )) : <div style={messageStyle}>No record sections returned.</div>}
        </div>
      </section>

      <section>
        <div style={{ marginBottom: 9 }}>
          <h2 style={{ margin: 0, color: C.navy, fontSize: 18, fontWeight: 900 }}>Related entities</h2>
          <p style={{ margin: '3px 0 0', color: C.muted, fontSize: 14 }}>Open linked records to inspect their details and history.</p>
        </div>
        <div className={styles.sectionGrid}>
          {relationGroups.length ? relationGroups.map((group) => <RelationGroup key={group.id} group={group} />) : <div style={messageStyle}>No related entities returned.</div>}
        </div>
      </section>
    </SuperAdminPage>
  );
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
