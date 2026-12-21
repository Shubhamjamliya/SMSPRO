// Location helpers for partner onboarding: the device position with a readable address
// (expo-location's reverse geocoder), and the web's point-in-zone check
// (shared/utils/pointInZone.js; a zone without a polygon accepts every point).
import * as Location from "expo-location";

export async function currentPlace() {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== "granted") throw new Error("Allow location access to pin your shop.");
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const lat = Number(pos.coords.latitude.toFixed(6));
  const lng = Number(pos.coords.longitude.toFixed(6));
  let address = "";
  let city = "";
  try {
    const [p] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (p) {
      address = [p.name, p.street, p.district, p.city, p.region, p.postalCode].filter(Boolean).join(", ");
      city = p.city || p.subregion || "";
    }
  } catch {
    // Coordinates alone are still usable; the partner can type the address.
  }
  return { lat, lng, address, city };
}

export function isPointInZone(lat, lng, polygon = []) {
  const y = Number(lat);
  const x = Number(lng);
  if (!Number.isFinite(y) || !Number.isFinite(x)) return false;
  if (!Array.isArray(polygon) || polygon.length < 3) return true;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = Number(polygon[i]?.longitude ?? polygon[i]?.lng);
    const yi = Number(polygon[i]?.latitude ?? polygon[i]?.lat);
    const xj = Number(polygon[j]?.longitude ?? polygon[j]?.lng);
    const yj = Number(polygon[j]?.latitude ?? polygon[j]?.lat);
    if (![xi, yi, xj, yj].every(Number.isFinite)) continue;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
