import * as Location from "expo-location";
import { reverseGeocode } from "../api/places";

/** The device's position with its address. Throws when permission is refused. */
export async function locateMe() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") throw new Error("Allow location access to use your current location.");
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const point = { lat: coords.latitude, lng: coords.longitude };
  const place = await reverseGeocode(point.lat, point.lng).catch(() => null);
  return { ...point, address: place?.address || "Current location" };
}
