// Public client configuration (EXPO_PUBLIC_* from .env). No backend secrets here.
function required(name, value) {
  if (!value) throw new Error(`${name} is not set. Add it to mobile-vendor/.env`);
  return value.replace(/\/+$/, "");
}
export const API_BASE_URL = required("EXPO_PUBLIC_API_BASE_URL", process.env.EXPO_PUBLIC_API_BASE_URL);
export const SOCKET_URL = required("EXPO_PUBLIC_SOCKET_URL", process.env.EXPO_PUBLIC_SOCKET_URL);
export const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "";
// Public key id; normally the server sends it with each payment order.
export const RAZORPAY_KEY_ID = process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID || "";
// Relative upload paths ("/uploads/x.jpg") and the website's own images share one host.
export const WEB_ORIGIN = API_BASE_URL.replace(/\/api(\/v\d+)?$/i, "");
export const ASSET_ORIGIN = WEB_ORIGIN;
// Live tracking writes the provider's position here, next to the socket event.
export const FIREBASE_DATABASE_URL = (process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
