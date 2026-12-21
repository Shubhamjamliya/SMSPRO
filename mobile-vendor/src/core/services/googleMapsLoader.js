// @native
// Maps are native (react-native-maps); google.maps helpers are in src/dom/google.js.
import { google } from "@/dom/google";
export const loadGoogleMaps = async () => google.maps;
export const isGoogleMapsLoaded = () => google.maps;
