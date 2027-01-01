'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { publicPickupOutcode, usePublicOutcodeCoordinates } from './usePublicPickupRadius';
import './MarketplaceLoadMap.css';

import { ActionButton } from './WorkspaceUI';
import { useOriginalWorkspaceSurface } from './hercules/original-workspace-surface';
import { readRouteAuthHeader } from '../../../lib/routeAuthCookie';

export type MarketplaceLoadMapItem = {
  id: string;
  pickupLabel: string;
  pickupPostcode?: string | null;
  deliveryLabel: string;
  deliveryPostcode?: string | null;
  vehicleLabel: string;
  posterName: string;
  pickupAt: string | null;
  postedAt?: string | null;
  /** Legacy field is accepted but intentionally ignored pre-award. */
  pickupCoordinates?: { lat: number; lng: number } | null;
};

type Coordinates = { lat: number; lng: number };
type LocatedLoad = MarketplaceLoadMapItem & { coordinates: Coordinates; deliveryCoordinates: Coordinates | null };
type RadarCluster = { key: string; coordinates: Coordinates; loads: LocatedLoad[] };

const normalizeOutcode = (value: string | null | undefined) => publicPickupOutcode(value ?? '');

const ageMinutes = (value: string | null | undefined) => {
  if (!value) return Number.POSITIVE_INFINITY;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? Math.max(0, (Date.now() - timestamp) / 60_000) : Number.POSITIVE_INFINITY;
};

const markerTone = (loads: LocatedLoad[]) => {
  const freshest = Math.min(...loads.map((load) => ageMinutes(load.postedAt)));
  return freshest <= 10
    ? { stroke: '#1D57D8', fill: '#3B82F6' }
    : { stroke: '#5B21B6', fill: '#7C3AED' };
};

const when = (value: string | null) => value
  ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : 'Not set';

const publicOutcodeFor = (load: MarketplaceLoadMapItem) => normalizeOutcode(load.pickupPostcode) || normalizeOutcode(load.pickupLabel);
const publicDeliveryOutcodeFor = (load: MarketplaceLoadMapItem) => normalizeOutcode(load.deliveryPostcode) || normalizeOutcode(load.deliveryLabel);
const midpoint = (from: Coordinates, to: Coordinates): Coordinates => ({ lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 });
const routeBearing = (from: Coordinates, to: Coordinates) => Math.atan2(to.lng - from.lng, to.lat - from.lat) * (180 / Math.PI);

export default function MarketplaceLoadMap({
  loads,
  onQuote,
  canQuote,
  onDetails,
}: {
  loads: MarketplaceLoadMapItem[];
  onQuote?: (loadId: string) => void;
  canQuote?: (loadId: string) => boolean;
  onDetails?: (loadId: string) => void;
}) {
  const originalSurface=useOriginalWorkspaceSurface();
  const surface=(hercules:string,legacy:string)=>originalSurface?hercules:legacy;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const [selectedClusterKey, setSelectedClusterKey] = useState<string | null>(null);
  const [routeNotice, setRouteNotice] = useState('');

  const outcodes = useMemo(
    () => [...new Set(loads.flatMap((load) => [publicOutcodeFor(load), publicDeliveryOutcodeFor(load)]).filter(Boolean))],
    [loads],
  );

  const {coordinates:coordinateByOutcode,locating,failedCount}=usePublicOutcodeCoordinates(outcodes);
  const providerWarning=failedCount ? failedCount+' public area(s) could not be resolved. List View remains fully available.' : '';

  const locatedLoads = useMemo<LocatedLoad[]>(() => loads.flatMap((load) => {
    const coordinates = coordinateByOutcode[publicOutcodeFor(load)];
    const deliveryCoordinates = coordinateByOutcode[publicDeliveryOutcodeFor(load)] ?? null;
    return coordinates ? [{ ...load, coordinates, deliveryCoordinates }] : [];
  }), [coordinateByOutcode, loads]);

  const clusters = useMemo<RadarCluster[]>(() => {
    const grouped = new Map<string, RadarCluster>();
    for (const load of locatedLoads) {
      const key = `${load.coordinates.lat.toFixed(3)}:${load.coordinates.lng.toFixed(3)}`;
      const current = grouped.get(key);
      if (current) current.loads.push(load);
      else grouped.set(key, { key, coordinates: load.coordinates, loads: [load] });
    }
    return [...grouped.values()];
  }, [locatedLoads]);

  const selectedCluster = useMemo(
    () => clusters.find((cluster) => cluster.key === selectedClusterKey) ?? null,
    [clusters, selectedClusterKey],
  );

  useEffect(() => {
    if (!selectedClusterKey) return;
    if (!clusters.some((cluster) => cluster.key === selectedClusterKey)) setSelectedClusterKey(null);
  }, [clusters, selectedClusterKey]);

  useEffect(() => {
    if (!containerRef.current || clusters.length === 0) return;
    let mounted = true;
    let resizeObserver: ResizeObserver | undefined;

    const initialise = async () => {
      const L = (await import('leaflet')).default;
      if (!mounted || !containerRef.current) return;

      mapRef.current?.remove();
      const first = clusters[0].coordinates;
      const map = L.map(containerRef.current, { center: [first.lat, first.lng], zoom: 7, scrollWheelZoom: true });
      mapRef.current = map;
      if (typeof ResizeObserver !== 'undefined' && containerRef.current) { resizeObserver = new ResizeObserver(()=>map.invalidateSize({pan:false})); resizeObserver.observe(containerRef.current); }

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      for (const load of locatedLoads) {
        if (!load.deliveryCoordinates) continue;
        const from = load.coordinates;
        const to = load.deliveryCoordinates;
        const route = L.polyline([[from.lat, from.lng], [to.lat, to.lng]], {
          color: '#64748b',
          weight: 2,
          opacity: 0.55,
          dashArray: '6 5',
          interactive: true,
        }).addTo(map);
        route.bindTooltip(`${load.pickupLabel} → ${load.deliveryLabel}`);
        const centre = midpoint(from, to);
        const bearing = routeBearing(from, to);
        L.marker([centre.lat, centre.lng], {
          interactive: false,
          icon: L.divIcon({
            className: originalSurface ? 'hercules-map-direction-icon' : 'marketplace-radar-direction-icon',
            html: `<span style="display:block;text-align:center;color:#64748b;transform:rotate(${bearing.toFixed(1)}deg)">➤</span>`,
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
        }).addTo(map);
      }

      for (const cluster of clusters) {
        const tone = markerTone(cluster.loads);
        const radius = cluster.loads.length === 1 ? 8 : Math.min(19, 9 + Math.log2(cluster.loads.length + 1) * 3);
        const marker = L.circleMarker([cluster.coordinates.lat, cluster.coordinates.lng], {
          radius,
          color: tone.stroke,
          fillColor: tone.fill,
          fillOpacity: 0.9,
          weight: 2,
        }).addTo(map);
        marker.bindTooltip(cluster.loads.length === 1
          ? `${cluster.loads[0].pickupLabel} → ${cluster.loads[0].deliveryLabel}`
          : `${cluster.loads.length} loads in this public pickup area`);
        marker.on('click', () => setSelectedClusterKey(cluster.key));
      }

      // Fit the actual job areas, not a continent-wide default view.
      // The road geometry is retrieved only for the selected/single load;
      // never request routing for every marketplace result.
      const focusId = new URLSearchParams(window.location.search).get('load');
      const focusedLoad = locatedLoads.find(load => load.id === focusId)
        ?? (locatedLoads.length === 1 ? locatedLoads[0] : null);
      if (focusedLoad?.deliveryCoordinates) {
        const from = focusedLoad.coordinates;
        const to = focusedLoad.deliveryCoordinates;
        const auth = await readRouteAuthHeader();
        if (!mounted) return;
        if (auth) {
          try {
            const params = new URLSearchParams({
              aLat: String(from.lat), aLng: String(from.lng),
              bLat: String(to.lat), bLng: String(to.lng),
            });
            const response = await fetch('/api/driver/web/public-route?' + params, {
              headers: { Authorization: auth }, cache: 'no-store',
              signal: AbortSignal.timeout(11000),
            });
            if (response.ok) {
              const result = await response.json() as {
                geometry?: { type?: string; coordinates?: number[][] };
                distanceMiles?: number;
              };
              const points = result.geometry?.type === 'LineString'
                ? (result.geometry.coordinates ?? [])
                    .filter(pair => Array.isArray(pair) && pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
                    .map(pair => [pair[1], pair[0]] as [number, number])
                : [];
              if (!mounted) return;
              if (points.length > 1) {
                const road = L.polyline(points, { color: '#1D57D8', weight: 5, opacity: 0.92 }).addTo(map);
                map.fitBounds(road.getBounds(), { padding: [28, 28], maxZoom: 11 });
                setRouteNotice('Driving route between approximate collection and delivery areas.');
                return;
              }
            }
          } catch { /* Keep public area markers as a safe fallback. */ }
        }
        setRouteNotice('Road routing unavailable; showing approximate collection and delivery areas.');
      } else {
        setRouteNotice('');
      }
      const boundsCoordinates = locatedLoads.flatMap((load) => [
        [load.coordinates.lat, load.coordinates.lng] as [number, number],
        ...(load.deliveryCoordinates ? [[load.deliveryCoordinates.lat, load.deliveryCoordinates.lng] as [number, number]] : []),
      ]);
      if (boundsCoordinates.length > 1) {
        map.fitBounds(L.latLngBounds(boundsCoordinates), {
          padding: [28, 28],
          maxZoom: 11,
        });
      }
    };

    void initialise();
    return () => {
      mounted = false;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [clusters, locatedLoads, originalSurface]);

  if (locating && clusters.length === 0) {
    return <div className={surface("rounded-lg border p-6 text-center text-sm text-muted-foreground","marketplace-radar-empty")} role="status">Locating public pickup areas for Freight Radar…</div>;
  }

  if (clusters.length === 0) {
    return <div className={surface("rounded-lg border p-6 text-center text-sm text-muted-foreground","marketplace-radar-empty")} role="status">{providerWarning || 'No public pickup areas could be mapped for this result set. Switch to List View to review the loads.'}</div>;
  }

  return (
    <div className={surface("min-w-0 space-y-3","marketplace-radar-shell")}>
      <div className={surface("flex flex-wrap items-center gap-3 text-xs text-muted-foreground","marketplace-radar-legend")} aria-label="Freight Radar legend">
        <span className={originalSurface?"inline-flex items-center gap-1.5":undefined}><i data-tone="fresh" aria-hidden="true" className={originalSurface?"inline-block size-2.5 rounded-full":undefined} style={originalSurface?{background:"#3B82F6"}:undefined}/> Posted within ~10 minutes</span>
        <span className={originalSurface?"inline-flex items-center gap-1.5":undefined}><i data-tone="older" aria-hidden="true" className={originalSurface?"inline-block size-2.5 rounded-full":undefined} style={originalSurface?{background:"#7C3AED"}:undefined}/> Older load</span>
        <span>Cluster = multiple loads in one public pickup area</span>
        <span>Dashed arrow = pickup → delivery direction using public outcodes</span>
      </div>
      {providerWarning && <div className={surface("rounded-lg border bg-muted/30 p-3 text-sm","marketplace-radar-warning")} role="status">{providerWarning}</div>}
      {routeNotice && <div className={surface("rounded-lg border bg-muted/30 p-3 text-sm","marketplace-radar-warning")} role="status">{routeNotice}</div>}
      <div ref={containerRef} className={surface("w-full min-w-0 overflow-hidden rounded-lg border","marketplace-radar-map")} aria-label="Interactive Freight Radar Map" data-hercules-freight-radar-map={originalSurface||undefined} style={originalSurface?{height:"clamp(340px,55vh,540px)"}:undefined} />

      {selectedCluster && (
        <section className={surface("min-w-0 overflow-hidden rounded-xl border bg-card","marketplace-radar-cluster")} aria-label={`${selectedCluster.loads.length} loads in selected area`}>
          <header className={originalSurface?"flex items-center justify-between gap-2 border-b p-3 text-sm":undefined}>
            <strong>{selectedCluster.loads.length} load{selectedCluster.loads.length === 1 ? '' : 's'} in this area</strong>
            <button type="button" className={originalSurface?"rounded-md border px-3 py-2 text-sm":undefined} onClick={() => setSelectedClusterKey(null)} aria-label="Close selected area">×</button>
          </header>
          <div className={surface("divide-y","marketplace-radar-cluster__list")}>
            {selectedCluster.loads.slice(0, 12).map((load) => (
              <div key={load.id} className={surface("flex flex-wrap items-start justify-between gap-3 p-3 sm:flex-nowrap","marketplace-radar-cluster__row")}>
                <span className={originalSurface?"flex min-w-0 flex-1 flex-col gap-1 break-words text-sm":undefined}>
                  <strong>{load.pickupLabel} → {load.deliveryLabel}</strong>
                  <small>{load.vehicleLabel} · {load.posterName} · Pickup {when(load.pickupAt)}</small>
                </span>
                <span className={surface("flex flex-wrap items-center gap-2","marketplace-radar-cluster__actions")}>
                  {onDetails && <ActionButton tone="secondary" onClick={() => onDetails(load.id)}>Details</ActionButton>}
                  {onQuote && (!canQuote || canQuote(load.id)) && <ActionButton tone="success" onClick={() => onQuote(load.id)}>Quote Now</ActionButton>}
                </span>
              </div>
            ))}
            {selectedCluster.loads.length > 12 && <div className={surface("bg-muted/30 p-3 text-xs text-muted-foreground","marketplace-radar-cluster__more")}>+ {selectedCluster.loads.length - 12} more loads in this area — refine the search or use List View.</div>}
          </div>
        </section>
      )}

      <div className={surface("rounded-lg border p-3 text-xs text-muted-foreground","marketplace-radar-privacy")}>Pre-award radar routes use public pickup and delivery postcode/outcode centroids only. Exact collection/delivery coordinates and private execution details remain protected until authorised award/allocation.</div>
    </div>
  );
}
