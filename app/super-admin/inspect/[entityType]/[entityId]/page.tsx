'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { Company360Panel } from '@/app/super-admin/_components/control-plane';
import { SuperAdminPage, SuperAdminPageHeader } from '@/app/super-admin/_components/SuperAdminEnterprisePrimitives';
import { StatusChip } from '@/app/super-admin/_components/superAdminFormatters';
import { getAuthHeader } from '@/app/super-admin/_lib/getAuthHeader';
import { C, DriverExecutive, RelationGroup, copyText, toEntityType, type InspectorPayload } from './InspectorClient';
import styles from './inspector.module.css';

const toneColor = {
  default: C.charcoal,
  muted: C.muted,
  success: C.success,
  warning: '#9A6700',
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

  const sections = payload.sections ?? [];
  const relationGroups = payload.relationshipGroups ?? [];
  const stableId = payload.stableId ?? payload.entityId ?? entityIdParam;
  if (entityType === "driver") return <DriverExecutive key={stableId} payload={payload} stableId={stableId} refresh={()=>void load()} refreshing={loading}/>;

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