'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { ActionButton, AlertBanner, PageFrame, PageHeader, Panel } from '../../components/workspace/WorkspaceUI';

type LinkRow = { email: string | null; linkedAt: string; lastUsedAt: string | null };
type Status = { enabled: boolean; linked: boolean; links: LinkRow[] };
type Issued = { code: string; expiresAt: string };

async function authHeaders(): Promise<Record<string, string>> {
  const cached = readRouteAuthAccessToken();
  if (cached) return { Authorization: `Bearer ${cached}` };
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error('Sign in to manage your Hercules console link.');
  return { Authorization: `Bearer ${data.session.access_token}` };
}

async function call<T>(path: string, method: 'GET' | 'POST' | 'DELETE'): Promise<T> {
  const response = await fetch(path, { method, headers: await authHeaders(), cache: 'no-store' });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? 'Request failed.');
  return body;
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'Never');

/**
 * Lets the signed-in XDrive user link their own account to the Hercules
 * operations console with a one-time code, and revoke the link. No account is
 * ever linked by email; the code proves this XDrive session authorised it.
 */
export default function HerculesConsoleLinkPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await call<Status>('/api/auth/hercules/link', 'GET'));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Link status could not be loaded.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Request failed.'); } finally { setBusy(false); }
  };

  const generate = () => run(async () => { setIssued(await call<Issued>('/api/auth/hercules/link-code', 'POST')); });
  const revoke = () => run(async () => { await call('/api/auth/hercules/link', 'DELETE'); setIssued(null); await load(); });

  return (
    <PageFrame maxWidth={760}>
      <PageHeader eyebrow="Settings" title="Hercules operations console" description="Link your XDrive account so you can sign in to the operations console. Your roles, company access and permissions stay exactly as they are in XDrive." />
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      {status && !status.enabled && <AlertBanner tone="info">The Hercules console bridge is not enabled in this environment.</AlertBanner>}
      <Panel title="Link status" actions={<ActionButton tone="secondary" onClick={() => void load()} disabled={busy}>Refresh</ActionButton>}>
        <div style={{ padding: '10px', fontSize: '13px' }}>
          {!status ? 'Loading…' : status.linked ? (
            <ul style={{ margin: 0, paddingLeft: '18px' }}>
              {status.links.map((link) => (
                <li key={link.linkedAt}>Linked to {link.email ?? 'a Hercules sign-in'} on {when(link.linkedAt)}. Last used: {when(link.lastUsedAt)}.</li>
              ))}
            </ul>
          ) : 'Not linked.'}
        </div>
      </Panel>
      <div style={{ height: '12px' }} />
      <Panel title="Link with a one-time code" description="The code works once and expires after 10 minutes. Never share it with anyone.">
        <div style={{ padding: '10px', display: 'grid', gap: '10px', fontSize: '13px' }}>
          {issued && (
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: '22px', letterSpacing: '2px', fontWeight: 700 }} aria-live="polite">{issued.code}</div>
              <div>Enter this code in the Hercules console under Integrations. Expires {when(issued.expiresAt)}.</div>
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <ActionButton onClick={() => void generate()} disabled={busy || !status?.enabled}>{issued ? 'Generate a new code' : 'Generate link code'}</ActionButton>
            {status?.linked && <ActionButton tone="danger" onClick={() => void revoke()} disabled={busy}>Revoke console access</ActionButton>}
          </div>
        </div>
      </Panel>
    </PageFrame>
  );
}
