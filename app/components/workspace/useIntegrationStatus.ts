'use client';

import { useCallback, useEffect, useState } from 'react';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';

export type IntegrationId = 'xdrive_api' | 'supabase' | 'stripe' | 'email' | 'maps' | 'companies_house' | 'telematics';
export type IntegrationTest = { ok: boolean; latencyMs: number | null; message: string };

const request = async (companyId: string, init: RequestInit = {}) => {
  const token = readRouteAuthAccessToken();
  if (!token) throw new Error('Your session has expired. Sign in again.');
  const response = await fetch(`/api/integrations/status?companyId=${encodeURIComponent(companyId)}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error ?? 'Integration status could not be loaded.');
  return body;
};

/** Server-reported configuration. `configured` stays null until the server has answered. */
export function useIntegrationStatus(companyId: string | null | undefined) {
  const [configured, setConfigured] = useState<Record<IntegrationId, boolean> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    setConfigured(null);
    setError('');
    request(companyId)
      .then((body) => { if (!cancelled) setConfigured(body.configured); })
      .catch((reason: Error) => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; };
  }, [companyId]);

  const test = useCallback(async (service: IntegrationId): Promise<IntegrationTest> => {
    if (!companyId) return { ok: false, latencyMs: null, message: 'No active company is selected.' };
    const started = performance.now();
    try {
      if (service === 'xdrive_api') {
        await request(companyId);
        return { ok: true, latencyMs: Math.round(performance.now() - started), message: 'The XDrive API answered this browser.' };
      }
      return await request(companyId, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ service }) });
    } catch (reason) {
      return { ok: false, latencyMs: null, message: reason instanceof Error ? reason.message : 'The connection test failed.' };
    }
  }, [companyId]);

  return { configured, error, test };
}
