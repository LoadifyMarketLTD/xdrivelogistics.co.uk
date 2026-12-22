'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readRouteAuthHeader } from '../../../lib/routeAuthCookie';

type MarketplaceRow = {
  id: string;
  pickup_area: string | null; pickup_postcode_area: string | null;
  delivery_area: string | null; delivery_postcode_area: string | null;
  pickup_datetime: string | null; vehicle_type: string | null;
  distance_miles: number | null; distance_to_pickup_miles: number | null;
  budget_amount: number | null; currency: string | null;
  myBid?: { status: string | null } | null;
};
export type NearbyLoad = {
  id: string; origin: string; destination: string; collectionAt: string | null;
  emptyMiles: number | null; loadedMiles: number | null; budget: number | null; currency: string;
};
/** `loads` is null until the authorised marketplace feed has answered. */
export type NearbyLoads = { loads: NearbyLoad[] | null; error: string };

export function selectNearbyLoads(rows: readonly MarketplaceRow[], vehicleType: string | null): NearbyLoad[] {
  const distance = (value: number | null) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  return rows
    .filter((row) => (!row.myBid?.status || row.myBid.status === 'withdrawn') && (!vehicleType || !row.vehicle_type || row.vehicle_type === vehicleType))
    .map((row) => ({
      id: row.id,
      origin: row.pickup_area || row.pickup_postcode_area || 'Collection area not supplied',
      destination: row.delivery_area || row.delivery_postcode_area || 'Delivery area not supplied',
      collectionAt: row.pickup_datetime,
      emptyMiles: distance(row.distance_to_pickup_miles), loadedMiles: distance(row.distance_miles),
      budget: distance(row.budget_amount), currency: row.currency || 'GBP',
    }))
    .sort((a, b) => (a.emptyMiles ?? Number.POSITIVE_INFINITY) - (b.emptyMiles ?? Number.POSITIVE_INFINITY));
}

/** Owner Driver only: the marketplace feed already applies the driver's own access rules. */
export function useNearbyLoadMatches(enabled: boolean, vehicleType: string | null) {
  const [rows, setRows] = useState<MarketplaceRow[] | null>(null);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    const current = ++sequence.current;
    try {
      const auth = readRouteAuthHeader();
      if (!auth) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/driver/marketplace/loads', { headers: { Authorization: auth }, cache: 'no-store' });
      const payload = await response.json().catch(() => null) as { loads?: MarketplaceRow[]; error?: string } | null;
      if (!response.ok || !Array.isArray(payload?.loads)) throw new Error(payload?.error || 'Loads near you could not be loaded.');
      if (current === sequence.current) { setRows(payload.loads); setError(''); }
    } catch (reason) {
      if (current !== sequence.current) return;
      setRows(null);
      setError(reason instanceof Error ? reason.message : 'Loads near you could not be loaded.');
    }
  }, [enabled]);
  useEffect(() => { void refresh(); return () => { sequence.current += 1; }; }, [refresh]);
  return { nearby: { loads: rows ? selectNearbyLoads(rows, vehicleType) : null, error } satisfies NearbyLoads, refresh };
}
