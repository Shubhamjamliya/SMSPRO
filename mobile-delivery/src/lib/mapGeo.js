// Map geometry used by the live map. The web uses google.maps (DirectionsService, geometry);
// these are small local equivalents, shared in spirit with mobile-user's orders/mapGeo.js.
import { GOOGLE_MAPS_API_KEY } from "../config";

/** Google encoded polyline -> [{lat, lng}] */
export function decodePolyline(encoded) {
  const points = [];
  if (!encoded || typeof encoded !== "string") return points;
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let b;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

export function distanceMeters(a, b) {
  const R = 6378137;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const waypoint = (p) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });

/**
 * Driving route via the Routes API (computeRoutes): {path, encoded, durationSec, distanceMeters}.
 * The legacy Directions API is not enabled for this Maps key, so it can't be used here.
 */
export async function fetchDrivingRoute(origin, destination, waypoints = []) {
  if (!GOOGLE_MAPS_API_KEY || !origin || !destination) return null;
  const via = waypoints.filter(Boolean);
  try {
    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
      },
      body: JSON.stringify({
        origin: waypoint(origin),
        destination: waypoint(destination),
        ...(via.length ? { intermediates: via.map(waypoint) } : {}),
        travelMode: "DRIVE",
      }),
    });
    const route = (await res.json())?.routes?.[0];
    const encoded = route?.polyline?.encodedPolyline;
    if (!encoded) return null;
    return {
      path: decodePolyline(encoded),
      encoded,
      durationSec: parseInt(route.duration, 10) || 0,
      distanceMeters: route.distanceMeters || 0,
    };
  } catch {
    return null;
  }
}

export const toLatLng = (p) => ({ latitude: p.lat, longitude: p.lng });

export function parsePoint(raw) {
  if (!raw) return null;
  const lat = parseFloat(raw.lat ?? raw.latitude);
  const lng = parseFloat(raw.lng ?? raw.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}
