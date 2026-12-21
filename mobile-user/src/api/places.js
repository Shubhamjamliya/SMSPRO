// Central location services (Backend core/location): autocomplete, place details,
// reverse geocode, road distance. Shared by every non-Food module.
import api from "./client";

const unwrap = (res) => res?.data ?? res;

// One Google billing session per search -> pick.
export const newSessionToken = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export async function autocompletePlaces(input, { lat, lng, sessionToken } = {}) {
  const q = String(input || "").trim();
  if (q.length < 3) return [];
  const res = await api.get("/location/autocomplete", {
    params: { input: q, sessionToken, ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {}) },
  });
  return unwrap(res)?.suggestions || [];
}

export async function getPlaceDetails(placeId, { sessionToken } = {}) {
  const res = await api.get("/location/place-details", { params: { placeId, sessionToken } });
  return normalizeAddress(unwrap(res)?.address);
}

export async function reverseGeocode(lat, lng) {
  const res = await api.get("/location/reverse-geocode", { params: { lat, lng } });
  return normalizeAddress(unwrap(res)?.address, { lat, lng });
}

export async function roadDistance(from, to) {
  const res = await api.get("/location/road-distance", {
    params: { fromLat: from.lat, fromLng: from.lng, toLat: to.lat, toLng: to.lng },
  });
  return unwrap(res);
}

/** Server address -> the {address, lat, lng, city, area, state, pincode} shape the forms use. */
export function normalizeAddress(a, fallback = {}) {
  if (!a) return null;
  const lat = Number(a.latitude ?? a.lat ?? fallback.lat);
  const lng = Number(a.longitude ?? a.lng ?? fallback.lng);
  return {
    address: a.formattedAddress || a.addressLine || a.description || "",
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    city: a.city || "",
    area: a.area || "",
    state: a.state || "",
    pincode: a.pincode || a.zipCode || "",
    street: a.street || "",
    landmark: a.landmark || "",
    placeId: a.placeId || "",
  };
}
