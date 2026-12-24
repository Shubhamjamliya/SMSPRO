/**
 * Public (no login) QR Security calls, kept apart from the app's axios client so
 * the scan page bundle stays small.
 */
// Plain fetch keeps the scan page small: it must open fast on a weak 3G signal.

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1").replace(/\/+$/, "");

// A signed-in customer is recorded as the scanner (safety monitoring). Read straight
// from storage so this page does not pull in the app's auth bundle.
const customerToken = () => {
  try {
    return localStorage.getItem("user_accessToken") || localStorage.getItem("auth_customer") || "";
  } catch {
    return "";
  }
};

const publicFetch = async (path, options = {}) => {
  const token = customerToken();
  const response = await fetch(`${API_BASE}/security/public${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!response.ok) {
    const err = new Error(body?.message || "Could not reach the server. Check your connection and try again.");
    err.status = response.status;
    throw err;
  }
  return body?.data;
};

/** The Live Radar session (owner recovery login). Kept for this tab only. */
export const RADAR_TOKEN_KEY = "shuzox_radar_token";

const radarFetch = (path, token, options = {}) =>
  publicFetch(path, { ...options, headers: { "x-radar-token": token, ...(options.headers || {}) } });

export const publicApi = {
  ownerLogin: (code, body) => publicFetch(`/t/${encodeURIComponent(code)}/owner-login`, { method: "POST", body: JSON.stringify(body) }),
  radar: (token) => radarFetch("/radar", token),
  radarPing: (token) => radarFetch("/radar/ping", token, { method: "POST", body: "{}" }),
  radarLost: (token, on) => radarFetch("/radar/lost", token, { method: "POST", body: JSON.stringify({ on }) }),
  radarShare: (token) => radarFetch("/radar/share", token, { method: "POST", body: "{}" }),
  radarShared: (shareToken) => publicFetch(`/radar/shared/${encodeURIComponent(shareToken)}`),
  getTag: (code) => publicFetch(`/t/${encodeURIComponent(code)}`),
  sendAlert: (code, body) => publicFetch(`/t/${encodeURIComponent(code)}/alerts`, { method: "POST", body: JSON.stringify(body) }),
  verifyPass: (token) => publicFetch(`/d/${encodeURIComponent(token)}`),
  call: (code, body) => publicFetch(`/t/${encodeURIComponent(code)}/call`, { method: "POST", body: JSON.stringify(body) }),
  emergency: (code, body) => publicFetch(`/t/${encodeURIComponent(code)}/emergency`, { method: "POST", body: JSON.stringify(body) }),
  emergencyLocation: (alertId, body) =>
    publicFetch(`/emergency/${encodeURIComponent(alertId)}/location`, { method: "POST", body: JSON.stringify(body) }),
  sendLocation: (scanId, body) =>
    publicFetch(`/scans/${encodeURIComponent(scanId)}/location`, { method: "POST", body: JSON.stringify(body) }),
  registerOtp: (code, phone) =>
    publicFetch(`/t/${encodeURIComponent(code)}/register/otp`, { method: "POST", body: JSON.stringify({ phone }) }),
  register: (code, body) => publicFetch(`/t/${encodeURIComponent(code)}/register`, { method: "POST", body: JSON.stringify(body) }),
};
