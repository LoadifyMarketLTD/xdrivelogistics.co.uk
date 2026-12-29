import { estimatedDistance } from "@/domain/ports.ts";
import type { Place } from "@/domain/types.ts";

export const UK_PLACES: Place[] = [
  { city: "London", region: "Greater London", outcode: "EC1", lat: 51.5072, lng: -0.1276 },
  { city: "Birmingham", region: "West Midlands", outcode: "B1", lat: 52.4862, lng: -1.8904 },
  { city: "Manchester", region: "North West", outcode: "M1", lat: 53.4808, lng: -2.2426 },
  { city: "Leeds", region: "Yorkshire", outcode: "LS1", lat: 53.8008, lng: -1.5491 },
  { city: "Liverpool", region: "North West", outcode: "L1", lat: 53.4084, lng: -2.9916 },
  { city: "Bristol", region: "South West", outcode: "BS1", lat: 51.4545, lng: -2.5879 },
  { city: "Glasgow", region: "Scotland", outcode: "G1", lat: 55.8642, lng: -4.2518 },
  { city: "Edinburgh", region: "Scotland", outcode: "EH1", lat: 55.9533, lng: -3.1883 },
  { city: "Newcastle", region: "North East", outcode: "NE1", lat: 54.9783, lng: -1.6178 },
  { city: "Sheffield", region: "Yorkshire", outcode: "S1", lat: 53.3811, lng: -1.4701 },
  { city: "Nottingham", region: "East Midlands", outcode: "NG1", lat: 52.9548, lng: -1.1581 },
  { city: "Leicester", region: "East Midlands", outcode: "LE1", lat: 52.6369, lng: -1.1398 },
  { city: "Southampton", region: "South East", outcode: "SO14", lat: 50.9097, lng: -1.4044 },
  { city: "Cardiff", region: "Wales", outcode: "CF10", lat: 51.4816, lng: -3.1791 },
  { city: "Blackburn", region: "North West", outcode: "BB1", lat: 53.7486, lng: -2.4875 },
  { city: "Preston", region: "North West", outcode: "PR1", lat: 53.7632, lng: -2.7031 },
  { city: "Milton Keynes", region: "South East", outcode: "MK9", lat: 52.0406, lng: -0.7594 },
  { city: "Northampton", region: "East Midlands", outcode: "NN1", lat: 52.2405, lng: -0.9027 },
  { city: "Felixstowe", region: "East of England", outcode: "IP11", lat: 51.9617, lng: 1.3513 },
  { city: "Dover", region: "South East", outcode: "CT16", lat: 51.1279, lng: 1.3134 },
  { city: "Hull", region: "Yorkshire", outcode: "HU1", lat: 53.7676, lng: -0.3274 },
  { city: "Coventry", region: "West Midlands", outcode: "CV1", lat: 52.4068, lng: -1.5197 },
  { city: "Reading", region: "South East", outcode: "RG1", lat: 51.4543, lng: -0.9781 },
  { city: "Peterborough", region: "East of England", outcode: "PE1", lat: 52.5695, lng: -0.2405 },
];

/** Estimated road miles via the DistanceProvider port (straight line x 1.2, never a route). */
export function roadMiles(a: Place, b: Place): number {
  return estimatedDistance.between(a, b).miles;
}

/** Point a fraction of the way between two places, for vehicle positions. */
export function interpolate(a: Place, b: Place, t: number): [number, number] {
  return [a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t];
}
