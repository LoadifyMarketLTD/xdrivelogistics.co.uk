'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { buttonVariants } from '../../components/workspace/hercules/original/components/ui/button';

export type OperationalDriverPin = {
  id: string;
  name: string;
  status: 'online' | 'busy' | 'offline' | 'sold';
  vehicle: { registration: string; label: string } | null;
  location: { lat: number | null; lng: number | null; heading: number | null; speed_mph: number | null; recorded_at: string | null; source?: string | null } | null;
};

export type OperationalJobPin = {
  id: string;
  short_id: string;
  client: string;
  status: string;
  pickup: string;
  delivery: string;
  eta: { eta_at: string | null; remaining_minutes: number | null; late_by_minutes: number | null } | null;
  map: { pickup_lat: number | null; pickup_lng: number | null; delivery_lat: number | null; delivery_lng: number | null };
};

const COLORS = {
  blue: '#1D57D8',
  green: '#1F7A3D',
  yellow: '#F59E0B',
  red: '#C62828',
  grey: '#4B5563',
  white: '#FFFFFF',
  shadow: '0px 2px 6px rgba(0,0,0,0.08)',
} as const;

function driverOperationalColor(pin: OperationalDriverPin) {
  if (pin.status === 'offline') return COLORS.red;
  if ((pin.location?.speed_mph ?? 0) > 3) return COLORS.green;
  return COLORS.yellow;
}

export default function SuperAdminOperationalMap({ drivers, jobs, routes, height }: {
  drivers: OperationalDriverPin[];
  jobs: OperationalJobPin[];
  routes: OperationalJobPin[];
  height?: number;
}) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);

  useEffect(() => {
    if (!nodeRef.current) return;
    let mounted = true;

    const render = async () => {
      const L = (await import('leaflet')).default;
      if (!mounted || !nodeRef.current) return;
      mapRef.current?.remove();

      const validDrivers = drivers.filter((pin) => Number.isFinite(pin.location?.lat) && Number.isFinite(pin.location?.lng));
      const points: Array<[number, number]> = validDrivers.map((pin) => [Number(pin.location!.lat), Number(pin.location!.lng)]);
      for (const job of jobs) {
        if (Number.isFinite(job.map.pickup_lat) && Number.isFinite(job.map.pickup_lng)) points.push([Number(job.map.pickup_lat), Number(job.map.pickup_lng)]);
        if (Number.isFinite(job.map.delivery_lat) && Number.isFinite(job.map.delivery_lng)) points.push([Number(job.map.delivery_lat), Number(job.map.delivery_lng)]);
      }

      const map = L.map(nodeRef.current, { center: [53.3, -4.2], zoom: 5, scrollWheelZoom: true });
      mapRef.current = map;
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const markerIcon = (color: string, label: string) => L.divIcon({
        className: '',
        html: `<div style="width:24px;height:24px;border-radius:8px;background:${color};border:2px solid ${COLORS.white};box-shadow:${COLORS.shadow};display:grid;place-items:center;color:${color === COLORS.yellow ? '#0A234F' : COLORS.white};font:600 12px/16px Inter,sans-serif">${label}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const popup = (title: string, lines: string[]) => {
        const root = document.createElement('div');
        root.style.minWidth = '180px';
        root.style.fontFamily = 'Inter, sans-serif';
        root.style.color = COLORS.grey;
        root.style.background = COLORS.white;
        const heading = document.createElement('strong');
        heading.textContent = title;
        heading.style.color = COLORS.blue;
        heading.style.fontSize = '16px';
        heading.style.fontWeight = '600';
        heading.style.lineHeight = '24px';
        root.appendChild(heading);
        for (const line of lines) {
          const item = document.createElement('div');
          item.textContent = line;
          item.style.fontSize = '14px';
          item.style.lineHeight = '20px';
          item.style.marginTop = '6px';
          item.style.color = COLORS.grey;
          root.appendChild(item);
        }
        return root;
      };

      for (const pin of validDrivers) {
        const moving = (pin.location?.speed_mph ?? 0) > 3;
        const state = pin.status === 'offline' ? 'OFFLINE' : pin.status === 'busy' ? 'BUSY' : 'AVAILABLE';
        const sourceLabel = pin.location?.source === 'availability_presence' ? 'Availability presence' : 'Execution tracking';
        const lines = [
          `${state}${pin.location?.speed_mph != null ? ` · ${Math.round(pin.location.speed_mph)} mph` : ''}`,
          pin.vehicle ? `${pin.vehicle.registration} · ${pin.vehicle.label}` : 'No assigned vehicle',
          sourceLabel,
          pin.location?.recorded_at ? `Last fix: ${new Date(pin.location.recorded_at).toLocaleString('en-GB')}` : 'Last fix unavailable',
        ];
        L.marker([Number(pin.location!.lat), Number(pin.location!.lng)], { icon: markerIcon(driverOperationalColor(pin), moving ? 'V' : 'V') })
          .addTo(map)
          .bindPopup(popup(pin.name, lines));
      }

      for (const job of jobs) {
        const eta = job.eta?.eta_at ? `ETA ${new Date(job.eta.eta_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'ETA unavailable';
        if (Number.isFinite(job.map.pickup_lat) && Number.isFinite(job.map.pickup_lng)) {
          L.marker([Number(job.map.pickup_lat), Number(job.map.pickup_lng)], { icon: markerIcon(COLORS.blue, 'J') })
            .addTo(map)
            .bindPopup(popup(`Job ${job.short_id}`, [job.client, `Pickup: ${job.pickup}`, eta]));
        }
      }

      for (const job of routes) {
        // Guard nullable coordinates before Number(null) would turn them into a false 0,0 route.
        if (!Number.isFinite(job.map.pickup_lat) || !Number.isFinite(job.map.pickup_lng)
          || !Number.isFinite(job.map.delivery_lat) || !Number.isFinite(job.map.delivery_lng)) continue;
        const a: [number, number] = [Number(job.map.pickup_lat), Number(job.map.pickup_lng)];
        const b: [number, number] = [Number(job.map.delivery_lat), Number(job.map.delivery_lng)];
        if (![...a, ...b].every(Number.isFinite)) continue;
        L.polyline([a, b], { color: COLORS.blue, weight: 3, opacity: 0.8, dashArray: '8 6' }).addTo(map);
      }

      if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 11 });
      else if (points.length === 1) map.setView(points[0], 10);
      else map.fitBounds(L.latLngBounds([[49.8, -10.8], [59.1, 2.2]]), { padding: [24, 24] });

      const regions = [
        { label: 'London', lat: 51.5074, lng: -0.1278, zoom: 9 },
        { label: 'Midlands', lat: 52.4862, lng: -1.8904, zoom: 8 },
        { label: 'North', lat: 53.8008, lng: -1.5491, zoom: 7 },
        { label: 'UK', lat: 54.1, lng: -2.4, zoom: 6 },
      ];
      const control = new L.Control({ position: 'topright' });
      control.onAdd = () => {
        const wrap = L.DomUtil.create('div');
        wrap.className = "grid grid-cols-2 gap-2 rounded-xl border bg-card p-2";
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', 'Map region presets');
        L.DomEvent.disableClickPropagation(wrap);
        for (const region of regions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = region.label;
          button.className = buttonVariants({ variant: "secondary", size: "lg", className: "min-h-11" });
          button.onclick = () => map.setView([region.lat, region.lng], region.zoom, { animate: false });
          wrap.appendChild(button);
        }
        return wrap;
      };
      control.addTo(map);
    };

    void render();
    return () => {
      mounted = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [drivers, jobs, routes]);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => mapRef.current?.invalidateSize({ pan: false, animate: false }));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-w-0" style={{ containerType: "inline-size" }}>
      <div className="flex flex-wrap items-center gap-3 pb-3 text-sm text-muted-foreground" aria-label="Map legend">
        {[{label:'Moving',color:COLORS.green},{label:'Idle',color:COLORS.yellow},{label:'Offline',color:COLORS.red},{label:'Active job',color:COLORS.blue}].map(item=><span key={item.label} className="inline-flex items-center gap-2"><i className="size-2.5 shrink-0 rounded-full" style={{background:item.color}} aria-hidden="true"/>{item.label}</span>)}
        {routes.some(job=>Number.isFinite(job.map.pickup_lat)&&Number.isFinite(job.map.pickup_lng)&&Number.isFinite(job.map.delivery_lat)&&Number.isFinite(job.map.delivery_lng))?<span className="inline-flex items-center gap-2"><i className="w-5 border-t-2 border-dashed border-primary" aria-hidden="true"/>Pickup to delivery connection (not a road route)</span>:null}
      </div>
      <div ref={nodeRef} role="region" aria-label="Live operational map UK and Ireland" className="w-full overflow-hidden rounded-xl border bg-card" style={{ height: height ?? "clamp(320px, 50cqw, 540px)" }}/>
    </div>
  );
}