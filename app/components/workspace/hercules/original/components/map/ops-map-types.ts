import type { Tone } from "../../lib/status";

/** A job marker exists only when a recorded GPS position for that job exists. */
export type MapJob = {
  id: string;
  reference: string;
  origin: string;
  destination: string;
  lat: number;
  lng: number;
  tone: Tone;
  label: string;
  recordedAt: string | null;
};
export type MapDriver = { id: string; name: string; lat: number; lng: number; stale: boolean; recordedAt: string | null };

export type OpsMapProps = {
  jobs: MapJob[];
  drivers?: MapDriver[];
  selectedJobId?: string | null;
  onSelectJob?: (id: string) => void;
  className?: string;
};
