// Location and zones. Web: locationAPI.*, zoneAPI.*, userAPI.getLocation/updateLocation.
import { api } from "./client";

// Public. data.address: {latitude, longitude, formattedAddress, street, area, landmark, city, state, pincode, country}
export function reverseGeocode(latitude, longitude) {
  return api.get("/location/reverse-geocode", {
    params: { lat: latitude, lng: longitude },
    skipAuthRefresh: true,
  });
}

// Public. data: {status: IN_SERVICE | OUT_OF_RADIUS | OUT_OF_ZONE, zoneId, zone}
export function detectZone(lat, lng) {
  return api.get("/food/zones/detect", { params: { lat, lng }, skipAuthRefresh: true });
}

export function getPublicZones(params = {}, config = {}) {
  return api.get("/food/zones/public", { params: params ?? {}, ...config });
}

// Bearer. data.location: null | {latitude, longitude, address, formattedAddress, city, state, area, accuracy, updatedAt}
export function getLocation() {
  return api.get("/food/user/location");
}

// Bearer. Body: {latitude, longitude, address?, formattedAddress?, city?, state?, area?, accuracy?}
export function updateLocation(payload) {
  return api.patch("/food/user/location", payload ?? {});
}
