'use client';

import { useEffect, useMemo, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { publicPickupOutcode, usePublicOutcodeCoordinates } from '../../components/workspace/usePublicPickupRadius';

type RadarLoad = {
  id: string;
  pickupLabel: string;
  pickupPostcode: string | null;
  deliveryLabel: string;
  deliveryPostcode: string | null;
  vehicleLabel: string;
  posterName: string;
  pickupAt: string | null;
  postedAt: string | null;
};

type Coordinates = { lat: number; lng: number };

type LocatedLoad = RadarLoad & { coordinates: Coordinates; deliveryCoordinates: Coordinates | null };

type RadarCluster = {
  key: string;
  coordinates: Coordinates;
  loads: LocatedLoad[];
};

const normalizeOutcode = (value: string | null | undefined) => publicPickupOutcode(value ?? '');

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
}[character] ?? character));

const ageMinutes = (value: string | null) => {
  if (!value) return Number.POSITIVE_INFINITY;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? Math.max(0, (Date.now() - parsed) / 60_000) : Number.POSITIVE_INFINITY;
};

const markerTone = (loads: LocatedLoad[]) => {
  const freshest = Math.min(...loads.map((load) => ageMinutes(load.postedAt)));
  if (freshest <= 10) return { stroke: '#1D57D8', fill: '#3B82F6' };
  return { stroke: '#5B21B6', fill: '#7C3AED' };
};

const midpoint = (from: Coordinates, to: Coordinates): Coordinates => ({ lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 });
const routeBearing = (from: Coordinates, to: Coordinates) => Math.atan2(to.lng - from.lng, to.lat - from.lat) * (180 / Math.PI);

export default function DriverMarketplaceRadarMap({ loads }: { loads: RadarLoad[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);

  const outcodes = useMemo(
    () => [...new Set(loads.flatMap((load) => [normalizeOutcode(load.pickupPostcode), normalizeOutcode(load.deliveryPostcode)]).filter(Boolean))],
    [loads],
  );

  const {coordinates:coordinateByOutcode,locating,failedCount}=usePublicOutcodeCoordinates(outcodes);
  const providerWarning=failedCount ? failedCount+' public area(s) could not be resolved. List View remains fully available.' : '';

  const locatedLoads = useMemo<LocatedLoad[]>(() => loads.flatMap((load) => {
    const coordinates = coordinateByOutcode[normalizeOutcode(load.pickupPostcode)];
    const deliveryCoordinates = coordinateByOutcode[normalizeOutcode(load.deliveryPostcode)] ?? null;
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
        }).addTo(map);
        route.bindTooltip(`${load.pickupLabel} → ${load.deliveryLabel}`);
        const centre = midpoint(from, to);
        const bearing = routeBearing(from, to);
        L.marker([centre.lat, centre.lng], {
          interactive: false,
          icon: L.divIcon({
            className: 'driver-radar-direction-icon',
            html: `<span style="display:block;text-align:center;color:#64748b;transform:rotate(${bearing.toFixed(1)}deg)">➤</span>`,
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
        }).addTo(map);
      }

      for (const cluster of clusters) {
        const tone = markerTone(cluster.loads);
        const radius = cluster.loads.length === 1 ? 8 : Math.min(18, 9 + Math.log2(cluster.loads.length + 1) * 3);
        const marker = L.circleMarker([cluster.coordinates.lat, cluster.coordinates.lng], {
          radius,
          color: tone.stroke,
          fillColor: tone.fill,
          fillOpacity: 0.88,
          weight: 2,
        }).addTo(map);

        const items = cluster.loads.slice(0, 8).map((load) => {
          const pickup = load.pickupAt
            ? new Date(load.pickupAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
            : 'Not set';
          return `<div style="padding:6px 0;border-bottom:1px solid #e5e7eb"><strong>${escapeHtml(load.pickupLabel)} → ${escapeHtml(load.deliveryLabel)}</strong><br>${escapeHtml(load.vehicleLabel)} · ${escapeHtml(load.posterName)}<br>Pickup: ${escapeHtml(pickup)}<br><a href="/driver/loads/${encodeURIComponent(load.id)}" style="color:#1D57D8;font-weight:700">Open / quote</a></div>`;
        }).join('');
        const extra = cluster.loads.length > 8 ? `<div style="padding-top:6px;color:#64748b">+ ${cluster.loads.length - 8} more loads in this area</div>` : '';
        marker.bindPopup(`<div style="min-width:260px;font-family:Arial,sans-serif;font-size:12px"><strong>${cluster.loads.length} load${cluster.loads.length === 1 ? '' : 's'} in this area</strong>${items}${extra}</div>`, { maxHeight: 320 });
      }

      const boundsCoordinates = locatedLoads.flatMap((load) => [
        [load.coordinates.lat, load.coordinates.lng] as [number, number],
        ...(load.deliveryCoordinates ? [[load.deliveryCoordinates.lat, load.deliveryCoordinates.lng] as [number, number]] : []),
      ]);
      if (boundsCoordinates.length > 1) {
        map.fitBounds(L.latLngBounds(boundsCoordinates), { padding: [28, 28], maxZoom: 11 });
      }
    };

    void initialise();
    return () => {
      mounted = false;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [clusters, locatedLoads]);

  if (locating && clusters.length === 0) {
    return <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground" role="status">Locating public pickup areas for Freight Radar…</div>;
  }

  if (clusters.length === 0) {
    return <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground" role="status">{providerWarning || 'No public pickup areas could be mapped for this result set. Switch to List View to review the loads.'}</div>;
  }

  return (
    <div className="min-w-0 space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground" aria-label="Freight Radar legend">
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{background:"#3B82F6"}}/> Posted within ~10 minutes</span>
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{background:"#7C3AED"}}/> Older load</span>
        <span>Numbered marker = multiple loads in the same public pickup area</span>
        <span>Dashed arrow = pickup → delivery direction using public outcodes</span>
      </div>
      {providerWarning && <div className="rounded-md border bg-muted/30 p-3 text-sm" role="status">{providerWarning}</div>}
      <div ref={containerRef} data-hercules-freight-radar-map className="w-full min-w-0 overflow-hidden rounded-lg border" style={{ height: "clamp(340px, 55vh, 540px)" }} aria-label="Interactive Freight Radar Map" />
      <div className="text-xs text-muted-foreground">Pre-award map routes use public pickup and delivery postcode/outcode centroids only. Exact collection/delivery coordinates remain protected until authorised award/allocation.</div>
    </div>
  );
}
