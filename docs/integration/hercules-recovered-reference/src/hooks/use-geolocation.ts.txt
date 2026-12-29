import { useState } from "react";
import type { PodLocation } from "@/domain/types.ts";

type GeoState = { location: PodLocation; busy: boolean };

/**
 * Requests a single device position at the point of use (never on load).
 * Reports denied or unavailable honestly instead of inventing a fix.
 */
export function useGeolocation() {
  const [state, setState] = useState<GeoState>({ location: { status: "not_requested" }, busy: false });

  const request = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setState({ location: { status: "unavailable" }, busy: false });
      return;
    }
    setState((s) => ({ ...s, busy: true }));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setState({
          busy: false,
          location: { status: "captured", fix: { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy), at: new Date(p.timestamp).toISOString() } },
        }),
      (err) => setState({ busy: false, location: { status: err.code === err.PERMISSION_DENIED ? "denied" : "unavailable" } }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  };

  const reset = () => setState({ location: { status: "not_requested" }, busy: false });
  return { ...state, request, reset };
}
