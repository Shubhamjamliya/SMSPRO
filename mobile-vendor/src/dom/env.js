// The screens' build-time settings. Public, client-side values only.
import { API_BASE_URL, GOOGLE_MAPS_API_KEY, RAZORPAY_KEY_ID, SOCKET_URL } from "../config";

export const env = {
  DEV: __DEV__,
  PROD: !__DEV__,
  MODE: __DEV__ ? "development" : "production",
  VITE_API_BASE_URL: API_BASE_URL,
  VITE_SOCKET_URL: SOCKET_URL,
  VITE_GOOGLE_MAPS_API_KEY: GOOGLE_MAPS_API_KEY,
  VITE_RAZORPAY_KEY_ID: RAZORPAY_KEY_ID,
  // Phone codes come from the backend, as in the user app.
  VITE_FIREBASE_OTP_ENABLED: "false",
};
