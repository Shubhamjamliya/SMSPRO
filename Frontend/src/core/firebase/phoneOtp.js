import { initializeApp, getApps } from "firebase/app";
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber, signOut } from "firebase/auth";

/*
 * Phone OTP through Firebase Authentication, for every phone login in the platform.
 *
 * Uses its own Firebase project (VITE_FIREBASE_OTP_*), kept apart from the push /
 * realtime project in core/firebase/client.js. Flow:
 *   1. sendPhoneOtp(phone)       Firebase sends the SMS (invisible reCAPTCHA).
 *   2. confirmPhoneOtp(phone, code)  checks the 6-digit code, returns a Firebase ID token.
 *   3. The service layer posts that token to our backend as `firebaseToken`; the backend
 *      verifies it (Backend/src/core/otp/firebasePhoneOtp.js) and signs the person in.
 * The Firebase session itself is signed out straight away; our own JWTs stay the session.
 */

const APP_NAME = "otp";
const RECAPTCHA_ID = "firebase-otp-recaptcha";
export const FIREBASE_OTP_LENGTH = 6;

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_OTP_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_OTP_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_OTP_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_OTP_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_OTP_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_OTP_APP_ID,
};

// On/off switch: VITE_FIREBASE_OTP_ENABLED=true (keep it in step with FIREBASE_OTP_ENABLED in Backend/.env).
export const isFirebaseOtpEnabled = () =>
  import.meta.env.VITE_FIREBASE_OTP_ENABLED === "true" && Boolean(config.apiKey && config.projectId);

/** OTP length the login screens should ask for. */
export const getOtpLength = (fallback = 4) => (isFirebaseOtpEnabled() ? FIREBASE_OTP_LENGTH : fallback);

let auth = null;
let verifier = null;
// One pending SMS per phone (last 10 digits) and the token it produced.
const confirmations = new Map();
const tokens = new Map();

const last10 = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);
const toE164 = (phone) => {
  const raw = String(phone || "").trim();
  if (raw.startsWith("+")) return `+${raw.replace(/\D/g, "")}`;
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? `+${digits}` : `+91${digits}`;
};

const getOtpAuth = () => {
  if (auth) return auth;
  const app = getApps().find((a) => a.name === APP_NAME) || initializeApp(config, APP_NAME);
  auth = getAuth(app);
  auth.useDeviceLanguage();
  return auth;
};

const getVerifier = () => {
  if (verifier) return verifier;
  let el = document.getElementById(RECAPTCHA_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = RECAPTCHA_ID;
    document.body.appendChild(el);
  }
  verifier = new RecaptchaVerifier(getOtpAuth(), el, { size: "invisible" });
  return verifier;
};

const resetVerifier = () => {
  try {
    verifier?.clear();
  } catch {
    /* already cleared */
  }
  verifier = null;
  document.getElementById(RECAPTCHA_ID)?.remove();
};

const FRIENDLY_ERRORS = {
  "auth/invalid-phone-number": "Enter a valid mobile number.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
  "auth/quota-exceeded": "OTP service is busy right now. Please try again shortly.",
  "auth/invalid-verification-code": "Wrong OTP. Check the code and try again.",
  "auth/code-expired": "This OTP has expired. Request a new one.",
  "auth/captcha-check-failed": "Verification failed. Refresh the page and try again.",
  "auth/network-request-failed": "No internet connection. Check your network and try again.",
  "auth/operation-not-allowed": "Phone OTP is not enabled for this app yet. Contact support.",
  "auth/unauthorized-domain": "OTP is not allowed on this website address yet. Contact support.",
};

const toFriendlyError = (error, fallback) => {
  const err = new Error(FRIENDLY_ERRORS[error?.code] || fallback);
  err.code = error?.code;
  // Matches the shape callers already read from API errors.
  err.response = { data: { message: err.message } };
  return err;
};

/** Sends the OTP SMS through Firebase. */
export async function sendPhoneOtp(phone) {
  const key = last10(phone);
  tokens.delete(key);
  try {
    const confirmation = await signInWithPhoneNumber(getOtpAuth(), toE164(phone), getVerifier());
    confirmations.set(key, confirmation);
  } catch (error) {
    // A used or expired reCAPTCHA cannot be reused; start fresh next time.
    resetVerifier();
    throw toFriendlyError(error, "Could not send the OTP. Please try again.");
  }
}

/**
 * Checks the typed code with Firebase and returns the ID token for the backend.
 * Calling it again for the same phone returns the same token (several of our flows
 * post the OTP to more than one endpoint).
 */
export async function confirmPhoneOtp(phone, code) {
  const key = last10(phone);
  if (tokens.has(key)) return tokens.get(key);
  const confirmation = confirmations.get(key);
  if (!confirmation) {
    throw toFriendlyError(null, "Request an OTP first.");
  }
  try {
    const credential = await confirmation.confirm(String(code || "").trim());
    const token = await credential.user.getIdToken();
    tokens.set(key, token);
    confirmations.delete(key);
    signOut(getOtpAuth()).catch(() => {});
    return token;
  } catch (error) {
    throw toFriendlyError(error, "Could not verify the OTP. Please try again.");
  }
}

/** The token already produced for this phone, if any (for follow-up calls). */
export const getPhoneOtpToken = (phone) => tokens.get(last10(phone)) || null;
