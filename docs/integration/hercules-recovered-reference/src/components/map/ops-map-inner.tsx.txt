import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import type { LatLngExpression } from "leaflet";
import { OSM_TILES } from "@/domain/ports.ts";
import { interpolate } from "@/lib/demo/places.ts";
import { JOB_STATUS, TONE_HEX } from "@/lib/status.ts";
import type { OpsMapProps } from "./ops-map-types.ts";

const UK_CENTER: LatLngExpression = [53.6, -2.2];

function FocusOn({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, 8, { duration: 0.8 });
  }, [map, target]);
  return null;
}

export default function OpsMapInner({
  jobs,
  drivers = [],
  selectedJobId,
  onSelectJob,
  showRoutes = true,
  className,
}: OpsMapProps) {
  const selected = jobs.find((j) => j.id === selectedJobId) ?? null;
  const focus = selected ? interpolate(selected.origin, selected.destination, selected.progress) : null;

  return (
    <MapContainer
      center={UK_CENTER}
      zoom={6}
      scrollWheelZoom
      className={className}
      style={{ background: "#eef2f7" }}
    >
      <TileLayer
        url={OSM_TILES.url}
        attribution={OSM_TILES.attribution}
        maxZoom={OSM_TILES.maxZoom}
        className="[filter:saturate(0.35)_brightness(1.04)]"
      />
      <FocusOn target={focus} />
      {jobs.map((job) => {
        const meta = JOB_STATUS[job.status];
        const color = TONE_HEX[meta.tone];
        const isSel = job.id === selectedJobId;
        const pos = interpolate(job.origin, job.destination, job.progress);
        return (
          <span key={job.id}>
            {showRoutes || isSel ? (
              <Polyline
                positions={[
                  [job.origin.lat, job.origin.lng],
                  [job.destination.lat, job.destination.lng],
                ]}
                pathOptions={{ color, weight: isSel ? 4 : 2, opacity: isSel ? 0.9 : 0.35, dashArray: isSel ? undefined : "4 6" }}
              />
            ) : null}
            {isSel ? (
              <CircleMarker
                center={[job.destination.lat, job.destination.lng]}
                radius={5}
                pathOptions={{ color: "#0f172a", fillColor: "#fff", fillOpacity: 1, weight: 2 }}
              />
            ) : null}
            <CircleMarker
              center={pos}
              radius={isSel ? 10 : 7}
              eventHandlers={{ click: () => onSelectJob?.(job.id) }}
              pathOptions={{ color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                <div className="text-xs">
                  <div className="font-semibold">{job.reference}</div>
                  <div>
                    {job.origin.city} → {job.destination.city}
                  </div>
                  <div style={{ color }}>{meta.label}</div>
                </div>
              </Tooltip>
            </CircleMarker>
          </span>
        );
      })}
      {drivers.map((d) => (
        <CircleMarker
          key={d.id}
          center={[d.location.lat + 0.03, d.location.lng + 0.03]}
          radius={5}
          pathOptions={{ color: TONE_HEX.success, weight: 2, fillColor: "#fff", fillOpacity: 1 }}
        >
          <Tooltip direction="top">
            <div className="text-xs">
              <div className="font-semibold">{d.name}</div>
              <div>Available near {d.location.city}</div>
            </div>
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
