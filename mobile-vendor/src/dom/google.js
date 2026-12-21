// The slice of the Google Maps JavaScript API the screens call, on native services: react-native-maps
// draws the map (see maps.js), the backend geocodes, Places (New) and Routes answer searches.
import { API_BASE_URL, GOOGLE_MAPS_API_KEY } from "../config";

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const val = (v) => (typeof v === "function" ? v() : Number(v));
export const point = (p) => ({ lat: val(p.lat), lng: val(p.lng) });
export const region = (p) => { const { lat, lng } = point(p); return { latitude: lat, longitude: lng }; };

async function request(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return await res.json();
  } finally { clearTimeout(timer); }
}

class LatLng {
  constructor(a, b) {
    const p = typeof a === "object" ? point(a) : { lat: Number(a), lng: Number(b) };
    this.lat = () => p.lat;
    this.lng = () => p.lng;
  }
  toJSON() { return { lat: this.lat(), lng: this.lng() }; }
  equals(o) { return o && this.lat() === val(o.lat) && this.lng() === val(o.lng); }
}
class LatLngBounds {
  points = [];
  extend(p) { this.points.push(point(p)); return this; }
  isEmpty() { return !this.points.length; }
  getCenter() {
    const lat = this.points.map((p) => p.lat);
    const lng = this.points.map((p) => p.lng);
    return new LatLng((Math.min(...lat) + Math.max(...lat)) / 2, (Math.min(...lng) + Math.max(...lng)) / 2);
  }
}

const spherical = {
  computeDistanceBetween(a, b) {
    const p = point(a);
    const q = point(b);
    const h = Math.sin(rad(q.lat - p.lat) / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(rad(q.lng - p.lng) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  },
  computeHeading(a, b) {
    const p = point(a);
    const q = point(b);
    const d = rad(q.lng - p.lng);
    const y = Math.sin(d) * Math.cos(rad(q.lat));
    const x = Math.cos(rad(p.lat)) * Math.sin(rad(q.lat)) - Math.sin(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.cos(d);
    return (Math.atan2(y, x) * 180) / Math.PI;
  },
};
const poly = {
  containsLocation(at, polygon) {
    const { lat, lng } = point(at);
    const path = polygon.path;
    let inside = false;
    for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
      const a = path[i];
      const b = path[j];
      if (a.lng > lng !== b.lng > lng && lat < ((b.lat - a.lat) * (lng - a.lng)) / (b.lng - a.lng) + a.lat) inside = !inside;
    }
    return inside;
  },
};

class Observable {
  handlers = {};
  addListener(type, fn) {
    (this.handlers[type] ??= new Set()).add(fn);
    return { remove: () => this.handlers[type].delete(fn) };
  }
  emit(type, e) { this.handlers[type]?.forEach((fn) => fn(e)); }
}
export const clickEvent = (coordinate) => ({ latLng: new LatLng(coordinate.latitude, coordinate.longitude), stop() {} });

// Things drawn on a <MapCanvas>: the canvas re-renders when `touch` is called.
class Shape extends Observable {
  constructor(options = {}) { super(); this.options = { ...options }; this.setMap(options.map); }
  setMap(map) {
    this.map?.shapes.delete(this);
    this.map?.touch();
    this.map = map || null;
    this.map?.shapes.add(this);
    this.map?.touch();
  }
  getMap() { return this.map; }
  setOptions(o) { Object.assign(this.options, o); this.map?.touch(); }
}
class Marker extends Shape {
  kind = "marker";
  getPosition() { return this.options.position ? new LatLng(this.options.position) : null; }
  setPosition(position) { this.setOptions({ position: point(position) }); }
  setDraggable(draggable) { this.setOptions({ draggable }); }
}
class Polygon extends Shape {
  kind = "polygon";
  get path() { return (this.options.paths || this.options.path || []).map(point); }
  getPath() { const path = this.path; return { forEach: (fn) => path.forEach((p) => fn(new LatLng(p))), getLength: () => path.length }; }
}
class Polyline extends Shape {
  kind = "polyline";
  get path() { return (this.options.path || []).map(point); }
}
class InfoWindow {
  constructor(options = {}) { this.options = options; }
  open(a, b) {
    const anchor = b || a?.anchor;
    anchor?.setOptions?.({ info: String(this.options.content || "").replace(/<br\s*\/?>|<\/(div|p|h\d|strong)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n\s*/g, "\n").trim() });
  }
  close() {}
  setContent(content) { this.options.content = content; }
  setPosition() {}
}

/** new google.maps.Map(canvas, options): `canvas` is the ref of a <MapCanvas>. */
class Map extends Observable {
  constructor(canvas, options = {}) {
    super();
    this.shapes = new Set();
    this.options = options;
    this.center = point(options.center || { lat: 20.5937, lng: 78.9629 });
    this.zoom = options.zoom ?? 13;
    this.canvas = canvas;
    canvas?.attach(this);
  }
  touch() { this.canvas?.touch(); }
  getCenter() { return new LatLng(this.center); }
  getZoom() { return this.zoom; }
  animate(camera) { this.canvas?.animate(camera); }
  panTo(p) { this.center = point(p); this.animate({ center: region(p) }); }
  setCenter(p) { this.panTo(p); }
  setZoom(zoom) { this.zoom = zoom; this.animate({ zoom }); }
  setHeading(heading) { this.animate({ heading }); }
  setTilt(pitch) { this.animate({ pitch }); }
  setOptions(o) { Object.assign(this.options, o); this.touch(); }
  fitBounds(bounds, padding) {
    if (!bounds.points.length) return;
    this.center = bounds.getCenter().toJSON();
    this.canvas?.fit(bounds.points.map(region), padding);
  }
}

// ---------- Address services ----------

const components = (a) => [
  ["street_number", a.street], ["sublocality_level_1", a.area], ["locality", a.city], ["administrative_area_level_1", a.state], ["postal_code", a.pincode], ["country", a.country],
].filter(([, v]) => v).map(([type, v]) => ({ long_name: v, short_name: v, types: type === "sublocality_level_1" ? [type, "sublocality"] : [type] }));

class Geocoder {
  geocode({ location, latLng, address }, callback) {
    const at = location || latLng;
    const query = at ? `reverse-geocode?lat=${point(at).lat}&lng=${point(at).lng}` : `geocode?address=${encodeURIComponent(address || "")}`;
    const job = request(`${API_BASE_URL}/location/${query}`).then((json) => {
      const a = json?.data?.address;
      if (!a) return [];
      return [{ formatted_address: a.formattedAddress || "", address_components: components(a), place_id: a.placeId, geometry: { location: new LatLng(a.latitude, a.longitude) } }];
    });
    job.then((results) => callback?.(results, results.length ? "OK" : "ZERO_RESULTS"), () => callback?.([], "ERROR"));
    return job.then((results) => ({ results }));
  }
}

function decode(encoded) {
  const path = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let b;
    do { b = encoded.charCodeAt(i++) - 63; result |= (b & 31) << shift; shift += 5; } while (b >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) { lat += next(); lng += next(); path.push(new LatLng(lat / 1e5, lng / 1e5)); }
  return path;
}
const placesPoint = (p) => ({ location: { latLng: region(p) } });
class DirectionsService {
  // With a callback it reports through it; without one the promise resolves or rejects.
  route(query, callback) {
    if (callback) { this.find(query, callback); return undefined; }
    return new Promise((resolve, reject) => {
      this.find(query, (result, status) => (status === "OK" ? resolve(result) : reject(new Error(status))));
    });
  }
  find({ origin, destination }, callback) {
    request("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline" },
      body: JSON.stringify({ origin: placesPoint(origin), destination: placesPoint(destination), travelMode: "DRIVE" }),
    }).then((json) => {
      const r = json?.routes?.[0];
      if (!r) { callback(null, "ZERO_RESULTS"); return; }
      const seconds = parseInt(r.duration, 10) || 0;
      const min = Math.max(1, Math.round(seconds / 60));
      const text = min < 60 ? `${min} min${min === 1 ? "" : "s"}` : `${Math.floor(min / 60)} hr ${min % 60} min`;
      callback({ routes: [{ overview_path: decode(r.polyline.encodedPolyline), legs: [{ distance: { value: r.distanceMeters, text: r.distanceMeters < 1000 ? `${r.distanceMeters} m` : `${(r.distanceMeters / 1000).toFixed(1)} km` }, duration: { value: seconds, text } }] }] }, "OK");
    }).catch(() => callback(null, "ERROR"));
  }
}

const token = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
export async function suggestPlaces(input, session) {
  const json = await request("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY },
    body: JSON.stringify({ input, includedRegionCodes: ["in"], sessionToken: session }),
  });
  return (json?.suggestions || []).map((s) => s.placePrediction).filter(Boolean).map((p) => ({
    id: p.placeId, title: p.structuredFormat?.mainText?.text || p.text?.text || "", subtitle: p.structuredFormat?.secondaryText?.text || "",
  }));
}
export async function placeDetails(id, session) {
  const p = await request(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?sessionToken=${session}`, {
    headers: { "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": "id,displayName,formattedAddress,location,addressComponents" },
  });
  if (!p?.location) return null;
  return {
    place_id: p.id, name: p.displayName?.text || "", formatted_address: p.formattedAddress || "",
    address_components: (p.addressComponents || []).map((c) => ({ long_name: c.longText, short_name: c.shortText, types: c.types || [] })),
    geometry: { location: new LatLng(p.location.latitude, p.location.longitude) },
  };
}

/** Place suggestions under a text input. `input` is the ref of an <Input>. */
export class Autocomplete extends Observable {
  constructor(input, options) {
    super();
    this.options = options;
    this.session = token();
    this.place = null;
    input?.setSuggestions?.({
      find: (text) => suggestPlaces(text, this.session),
      pick: async (item) => {
        const place = await placeDetails(item.id, this.session).catch(() => null);
        this.session = token();
        this.place = place || { name: item.title };
        this.emit("place_changed");
        return this.place.formatted_address || item.title;
      },
    });
    this.input = input;
  }
  getPlace() { return this.place; }
  bindTo() {}
  setBounds() {}
  release() { this.input?.setSuggestions?.(null); }
}

export const google = {
  maps: {
    Map, Marker, Polygon, Polyline, InfoWindow, LatLng, LatLngBounds, Geocoder, DirectionsService,
    Size: class Size { constructor(width, height) { this.width = width; this.height = height; } },
    Point: class Point { constructor(x, y) { this.x = x; this.y = y; } },
    event: { addListener: (o, t, fn) => o.addListener(t, fn), removeListener: (l) => l?.remove?.(), trigger() {}, clearInstanceListeners(o) { if (o?.release) o.release(); if (o) o.handlers = {}; } },
    geometry: { spherical, poly },
    places: { Autocomplete },
    importLibrary: async () => ({}),
    Animation: { DROP: 2, BOUNCE: 1 },
    SymbolPath: { CIRCLE: 0 },
    MapTypeId: { ROADMAP: "roadmap", SATELLITE: "satellite" },
    MapTypeControlStyle: {}, ControlPosition: {},
    TravelMode: { DRIVING: "DRIVING" },
    DirectionsStatus: { OK: "OK" }, GeocoderStatus: { OK: "OK" },
  },
};
