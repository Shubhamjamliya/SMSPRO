import { ValidationError } from '../../../core/auth/errors.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);

/**
 * A contractor's base location as the apps send it: a map pin plus the address that goes with it.
 * Returns the cleaned object, or throws a message the contractor / office can act on.
 */
export const parseBaseLocation = (raw) => {
  if (!raw || typeof raw !== 'object') throw new ValidationError('Pin your base location on the map');
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180
    || (lat === 0 && lng === 0)) {
    throw new ValidationError('Pin your base location on the map');
  }
  const address = text(raw.address, 400);
  if (!address) throw new ValidationError('Add the address of your base location');
  return {
    address,
    city: text(raw.city, 80),
    area: text(raw.area, 120),
    state: text(raw.state, 80),
    pincode: text(raw.pincode, 12),
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
  };
};

const toRad = (deg) => (deg * Math.PI) / 180;

/** Straight-line distance between two map points, in km (great-circle). */
export const distanceKm = (lat1, lng1, lat2, lng2) => {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/** The customer's pin on a request, as { lat, lng }, or null when they booked without one. */
export const pinOfRequest = (request) => {
  const c = request?.site?.location?.coordinates;
  if (Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
    return { lat: c[1], lng: c[0] };
  }
  return null;
};

const placeOf = (loc) => (loc
  ? { address: loc.address || '', city: loc.city || '', area: loc.area || '', lat: loc.lat, lng: loc.lng }
  : null);

const MAX_LOCATION_HISTORY = 100;

/**
 * Remember that a contractor's base location is about to change: when, from where to where, how far,
 * and who did it ('registration' | 'contractor' | 'admin'). Call BEFORE assigning the new location.
 * Returns false (and records nothing) when the place is the same as the one already saved.
 */
export const recordLocationChange = (contractor, next, { source, by = null }) => {
  const prevRaw = contractor.baseLocation?.toObject?.() ?? contractor.baseLocation ?? null;
  const prev = prevRaw && Number.isFinite(prevRaw.lat) ? prevRaw : null;
  const history = contractor.locationHistory || [];
  const same = prev && prev.lat === next.lat && prev.lng === next.lng && prev.address === next.address;
  if (same && (history.length || source !== 'registration')) return false;

  const from = same ? null : placeOf(prev);
  contractor.locationHistory.push({
    at: new Date(),
    source,
    byName: String(by?.name || '').slice(0, 120),
    byRole: String(by?.role || '').slice(0, 40),
    byId: by?.userId || null,
    from,
    to: placeOf(next),
    movedKm: from ? Math.round(distanceKm(from.lat, from.lng, next.lat, next.lng) * 10) / 10 : null,
  });
  if (contractor.locationHistory.length > MAX_LOCATION_HISTORY) {
    contractor.locationHistory.splice(0, contractor.locationHistory.length - MAX_LOCATION_HISTORY);
  }
  return true;
};
