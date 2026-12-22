import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { LatLngExpression } from "leaflet";
import { formatDateTime } from "../../lib/format";
import { TONE_HEX } from "../../lib/status";
import type { OpsMapProps } from "./ops-map-types";

const UK_CENTER: LatLngExpression = [53.6, -2.2];
const OSM_TILES = {
  url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
};

function FocusOn({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) map.flyTo([lat, lng], 8, { duration: 0.8 });
  }, [map, lat, lng]);
  return null;
}

const recorded = (at: string | null) => (at && Number.isFinite(Date.parse(at)) ? `Recorded ${formatDateTime(at)}` : "Recording time not available");

/** The original map drew simulated routes. XDrive jobs carry no route coordinates, so only recorded GPS is plotted. */
export default function OpsMapInner({ jobs, drivers = [], selectedJobId, onSelectJob, className }: OpsMapProps) {
  const selected = jobs.find((j) => j.id === selectedJobId);
  return (
    <MapContainer center={UK_CENTER} zoom={6} scrollWheelZoom className={className} style={{ background: "#eef2f7" }}>
      <TileLayer
        url={OSM_TILES.url}
        attribution={OSM_TILES.attribution}
        maxZoom={OSM_TILES.maxZoom}
        className="[filter:saturate(0.35)_brightness(1.04)]"
      />
      <FocusOn lat={selected?.lat} lng={selected?.lng} />
      {jobs.map((job) => {
        const color = TONE_HEX[job.tone];
        return (
          <CircleMarker
            key={job.id}
            center={[job.lat, job.lng]}
            radius={job.id === selectedJobId ? 10 : 7}
            eventHandlers={{ click: () => onSelectJob?.(job.id) }}
            pathOptions={{ color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              <div className="text-xs">
                <div className="font-semibold">{job.reference}</div>
                <div>
                  {job.origin} → {job.destination}
                </div>
                <div style={{ color }}>{job.label}</div>
                <div>{recorded(job.recordedAt)}</div>
              </div>
            </Tooltip>
          </CircleMarker>
        );
      })}
      {drivers.map((d) => (
        <CircleMarker
          key={d.id}
          center={[d.lat, d.lng]}
          radius={5}
          pathOptions={{ color: d.stale ? TONE_HEX.warning : TONE_HEX.success, weight: 2, fillColor: "#fff", fillOpacity: 1 }}
        >
          <Tooltip direction="top">
            <div className="text-xs">
              <div className="font-semibold">{d.name}</div>
              <div>{d.stale ? "Available · stale position" : "Available"}</div>
              <div>{recorded(d.recordedAt)}</div>
            </div>
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
