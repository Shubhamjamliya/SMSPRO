// @native
// Phone codes come from the backend in this app (the web's Firebase SMS path is switched off with
// VITE_FIREBASE_OTP_ENABLED; it needs a browser reCAPTCHA). Same exports as the web file.
export const FIREBASE_OTP_LENGTH = 6;
export const isFirebaseOtpEnabled = () => false;
export const getOtpLength = (fallback = 4) => fallback;
export const getPhoneOtpToken = () => null;
export const sendPhoneOtp = async () => { throw new Error("Phone codes are sent by the server."); };
export const confirmPhoneOtp = async () => { throw new Error("Phone codes are checked by the server."); };
