// Public client configuration (EXPO_PUBLIC_* from .env). No backend secrets here.
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || "https://smsproventure.tech/api/v1").replace(/\/+$/, "");
export const SOCKET_URL = (process.env.EXPO_PUBLIC_SOCKET_URL || "https://smsproventure.tech").replace(/\/+$/, "");
export const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "";
// Host serving relative upload paths such as "/uploads/x.jpg".
export const ASSET_ORIGIN = API_BASE_URL.replace(/\/api(\/v\d+)?$/i, "");
export const REQUEST_TIMEOUT_MS = 30000;
export const UPLOAD_TIMEOUT_MS = 300000;
export const ROLES = "restaurant,seller,service_provider,contractor".split(",");
