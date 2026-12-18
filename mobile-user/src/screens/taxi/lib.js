// Pure helpers for the taxi screens (web modules/taxi/user/utils/* and hooks/useTaxiVehicles.js).
import { Building2, Landmark, MapPin, Plane, ShoppingBag, Store, TrainFront } from "lucide-react-native";

export const ORANGE = "#FF6A00";
export const N = { 50: "#fafafa", 100: "#f5f5f5", 200: "#e5e5e5", 300: "#d4d4d4", 400: "#a1a1a1", 500: "#737373", 600: "#525252", 700: "#404040", 800: "#262626", 900: "#171717", 950: "#0a0a0a" };
export const G = { 50: "#f9fafb", 100: "#f3f4f6", 200: "#e5e7eb", 300: "#d1d5dc", 400: "#99a1af", 500: "#6a7282", 600: "#4a5565", 700: "#364153", 900: "#101828" };
export const EM = { 50: "#ecfdf5", 200: "#a4f4cf", 500: "#00bc7d", 600: "#009966", 700: "#007a55" };

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export const SEARCHING = ["requested", "searching"];
export const ASSIGNED = ["assigned", "arriving", "arrived"];

export function phaseOf(status) {
  const s = String(status || "").toLowerCase();
  if (SEARCHING.includes(s)) return "finding";
  if (ASSIGNED.includes(s)) return "driver";
  if (s === "in_progress") return "trip";
  if (s === "awaiting_payment") return "payment";
  return null;
}

export function toPoint(p) {
  if (!p) return null;
  const lat = Number(p.lat ?? p.latitude ?? p.coordinates?.[1] ?? NaN);
  const lng = Number(p.lng ?? p.longitude ?? p.coordinates?.[0] ?? NaN);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function haversineMeters(a, b) {
  const p = toPoint(a);
  const q = toPoint(b);
  if (!p || !q) return null;
  const rad = (d) => (d * Math.PI) / 180;
  const x = Math.sin(rad(q.lat - p.lat) / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(rad(q.lng - p.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(x)));
}

// Rough minutes at city speed (8 m/s), as on the web.
export const etaMinutes = (meters) => (Number.isFinite(meters) ? Math.max(1, Math.ceil(meters / 8 / 60)) : null);

export function metersLabel(meters) {
  if (meters == null || !Number.isFinite(meters)) return "—";
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function kmLabel(km, fallback) {
  const n = Number(km > 0 ? km : fallback);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 10 ? `${n.toFixed(1)} km` : `${Math.round(n * 10) / 10} km`;
}

export const routeKey = (a, b) => (a && b ? [a.lat, a.lng, b.lat, b.lng].map((n) => n.toFixed(5)).join(",") : "");

/** Rainbow arc between the stops, shown until a driver is assigned (web buildArcPath). */
export function arcPath(from, to, samples = 48) {
  const k = Math.cos((((from.lat + to.lat) / 2) * Math.PI) / 180) || 1;
  const x = (to.lng - from.lng) * k;
  const y = to.lat - from.lat;
  // Bulge towards the top of the map.
  const side = x >= 0 ? 1 : -1;
  return Array.from({ length: samples + 1 }, (_, i) => {
    const t = i / samples;
    const lift = 4 * 0.28 * t * (1 - t);
    return { lat: from.lat + y * t + x * side * lift, lng: from.lng + (x * t - y * side * lift) / k };
  });
}

export const fareOf = (ride, quote) => Number(ride?.fare?.total ?? ride?.fareBreakdown?.total ?? ride?.fareEstimateTotal ?? quote?.fare ?? 0);

/** Rows of a fare breakdown: [label, amount]; zero rows are dropped. */
export function fareRows(ride) {
  const pick = (key) => ride.fareBreakdown?.[key] ?? ride.fare?.[key];
  const waited = Number(ride.fareBreakdown?.waitingMin ?? ride.waitingMin ?? 0);
  const surge = pick("surgeSlotName");
  return [
    ["Base fare", pick("base")],
    ["Distance", pick("distance")],
    [waited > 0 ? `Waiting (${waited} min)` : "Waiting", pick("waiting")],
    [surge ? `${surge} surge` : "Peak surge", pick("timeSlotSurge")],
    ["Platform fee", pick("platformFee")],
  ].filter(([, v]) => v != null && Number(v) !== 0);
}

export const discountOf = (ride) => Number(ride.fareBreakdown?.discount ?? ride.fare?.discount ?? ride.coupon?.discountAmount ?? 0);

const CITY_PLACES = {
  indore: [
    ["Devi Ahilya Airport", "Airport"],
    ["Indore Junction", "Railway"],
    ["Treasure Island Mall", "Mall"],
    ["C21 Mall", "Mall"],
    ["IT Park", "IT Park"],
    ["Rajwada", "Attraction"],
    ["Sarafa Bazaar", "Market"],
  ],
  bhopal: [
    ["Raja Bhoj Airport", "Airport"],
    ["Bhopal Junction", "Railway"],
    ["DB Mall", "Mall"],
    ["Upper Lake", "Attraction"],
  ],
  mumbai: [
    ["CSM International Airport", "Airport"],
    ["CSMT", "Railway"],
    ["Bandra Kurla Complex", "IT Park"],
    ["Gateway of India", "Attraction"],
  ],
  delhi: [
    ["IGI Airport", "Airport"],
    ["New Delhi Railway", "Railway"],
    ["Connaught Place", "Market"],
    ["India Gate", "Attraction"],
  ],
  generic: [
    ["Airport", "Airport"],
    ["Railway Station", "Railway"],
    ["City Mall", "Mall"],
    ["IT Park", "IT Park"],
    ["Main Market", "Market"],
    ["Tourist Spot", "Attraction"],
  ],
};

export function placesFor(city) {
  const key = String(city || "").toLowerCase().split(",")[0].trim();
  const match = key && Object.keys(CITY_PLACES).find((c) => key.includes(c) || c.includes(key));
  return CITY_PLACES[match || "generic"].map(([name, type]) => ({ name, type }));
}

const TYPE_ICON = { Airport: Plane, Railway: TrainFront, Mall: ShoppingBag, "IT Park": Building2, Attraction: Landmark, Market: Store };
export const placeIcon = (type) => TYPE_ICON[type] || MapPin;
