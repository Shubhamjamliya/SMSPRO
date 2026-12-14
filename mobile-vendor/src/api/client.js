// The single HTTP client. Mirrors the web axios instance (Frontend/src/core/api/axios.js):
// Bearer auth for the active role, single-flight refresh on 401, one error shape.
import axios from "axios";
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from "../config";
import { KEYS, secure, store } from "../storage";

let activeRole = null;
let accessToken = null;
let refreshToken = null;
let sessionExpiredHandler = null;

export async function setActiveRole(role) {
  activeRole = role;
  accessToken = role ? await secure.get(KEYS.accessToken(role)) : null;
  refreshToken = role ? await secure.get(KEYS.refreshToken(role)) : null;
  await store.set(KEYS.activeRole, role);
  return { accessToken, refreshToken };
}

export const getActiveRole = () => activeRole;
export const getAccessToken = () => accessToken;

export async function setTokens(next) {
  if (!activeRole) return;
  if ("accessToken" in next) {
    accessToken = next.accessToken || null;
    await secure.set(KEYS.accessToken(activeRole), accessToken);
  }
  if ("refreshToken" in next) {
    refreshToken = next.refreshToken || null;
    await secure.set(KEYS.refreshToken(activeRole), refreshToken);
  }
}

export async function clearTokens(role = activeRole) {
  if (!role) return;
  if (role === activeRole) {
    accessToken = null;
    refreshToken = null;
  }
  await secure.remove(KEYS.accessToken(role));
  await secure.remove(KEYS.refreshToken(role));
  await store.remove(KEYS.user(role));
}

export function onSessionExpired(handler) {
  sessionExpiredHandler = handler;
}

export class ApiError extends Error {
  constructor(message, { status, data, isNetworkError } = {}) {
    super(message);
    this.status = status;
    this.data = data;
    this.isNetworkError = Boolean(isNetworkError);
  }
}

function toApiError(err) {
  if (err instanceof ApiError) return err;
  const res = err?.response;
  if (!res) {
    const timedOut = err?.code === "ECONNABORTED";
    return new ApiError(
      timedOut ? "Request timed out. Please try again." : "Unable to connect. Please check your internet connection.",
      { isNetworkError: true },
    );
  }
  const body = res.data || {};
  const message =
    (typeof body.message === "string" && body.message) ||
    (typeof body.error === "string" && body.error) ||
    (res.status === 429 ? "Too many requests. Please try again later." : res.status >= 500 ? "Something went wrong. Please try again." : "Request failed");
  return new ApiError(message, { status: res.status, data: body });
}

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

http.interceptors.request.use((config) => {
  if (typeof FormData !== "undefined" && config.data instanceof FormData) delete config.headers["Content-Type"];
  if (accessToken && !config.headers.Authorization) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshInFlight = null;

// The service provider (home-service) has its own token issuer: its refresh endpoint answers
// {accessToken, refreshToken} at the top level instead of under `data`.
const REFRESH_URL = {
  service_provider: `${API_BASE_URL}/home-service/vendors/auth/refresh-token`,
};

async function refreshAccessToken() {
  if (!refreshToken) throw new ApiError("Session expired", { status: 401 });
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(REFRESH_URL[activeRole] || `${API_BASE_URL}/food/auth/refresh-token`, { refreshToken }, { timeout: 10000 })
      .then(async (res) => {
        const data = res.data?.data?.accessToken ? res.data.data : res.data || {};
        if (!data.accessToken) throw new ApiError("Session expired", { status: 401 });
        await setTokens({ accessToken: data.accessToken, ...(data.refreshToken ? { refreshToken: data.refreshToken } : {}) });
        return data.accessToken;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

http.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err?.config;
    if (err?.response?.status === 401 && original && !original._retry && !original.skipAuthRefresh) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return http(original);
      } catch {
        await clearTokens();
        sessionExpiredHandler?.();
        throw new ApiError("Your session has expired. Please log in again.", { status: 401 });
      }
    }
    throw toApiError(err);
  },
);

const call = async (promise) => (await promise).data;

export const api = {
  get: (url, config) => call(http.get(url, config)),
  post: (url, body, config) => call(http.post(url, body, config)),
  put: (url, body, config) => call(http.put(url, body, config)),
  patch: (url, body, config) => call(http.patch(url, body, config)),
  delete: (url, config) => call(http.delete(url, config)),
};

export default api;
