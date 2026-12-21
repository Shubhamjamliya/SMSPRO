/**
 * API layer - auth connected to new backend; rest stubbed for UI compatibility.
 */

import { localStorage, window } from "@/dom/browser";
import apiClient from "@/services/api/axios";
import { API_ENDPOINTS } from "@/services/api/config";
import * as authService from "@/services/api/auth";

export {
  ApiErrorCode,
  normalizeApiError,
  getApiErrorMessage,
  classifyApiError,
  isRetryableApiError,
} from "@/services/api/errors";
export { notifyApiError } from "@/services/api/networkToast";
export {
  isOnline,
  subscribeNetworkStatus,
  installNetworkMonitor,
} from "@/services/api/networkMonitor";

const stub = () =>
  Promise.resolve({
    data: { success: false, message: "Backend not connected", data: null },
    status: 200,
    statusText: "OK",
    headers: {},
    config: {},
  });

/** Search API - unified search for user app */
export const searchAPI = {

};

export default apiClient;
export { API_ENDPOINTS };

// Stub for non-auth endpoints so we don't hit backend for unimplemented routes (avoids 404s and extra calls).
// Auth is done via authAPI/authService which use apiClient directly.
const emptyDataStub = () =>
  Promise.resolve({
    data: { success: false, data: null },
    status: 200,
    statusText: "OK",
    headers: {},
    config: {},
  });

export const api = {
  get: (_url, _config) => emptyDataStub(),
  post: (_url, _data, _config) => emptyDataStub(),
  put: (_url, _data, _config) => emptyDataStub(),
  patch: (_url, _data, _config) => emptyDataStub(),
  delete: (_url, _config) => emptyDataStub(),
};

/** Single in-flight + short cache for user /auth/me - avoids duplicate calls. */
let userMeInFlight = null;
let userMeCached = null;
let userMeCacheTime = 0;
const USER_ME_CACHE_MS = 3000;

const getUserMeOnce = () => {
  const now = Date.now();
  if (userMeCached && now - userMeCacheTime < USER_ME_CACHE_MS) {
    return Promise.resolve(userMeCached);
  }
  if (!userMeInFlight) {
    userMeInFlight = authService
      .getMe("user")
      .then((res) => {
        userMeCached = res;
        userMeCacheTime = Date.now();
        return res;
      })
      .finally(() => {
        userMeInFlight = null;
      });
  }
  return userMeInFlight;
};

/** Auth API - user OTP + admin login via new backend */
export const authAPI = {
  sendOTP: (phone, _purpose = "login", _email = null) => {
    if (!phone) return Promise.reject(new Error("Phone is required"));
    return authService.requestUserOtp(phone);
  },
  verifyOTP: (
    phone,
    otp,
    _purpose,
    _name,
    _email,
    _role,
    _password,
    _referralCode,
    fcmToken = null,
    platform = "web",
  ) => {
    if (!phone || !otp)
      return Promise.reject(new Error("Phone and OTP are required"));
    return authService.verifyUserOtp(
      phone,
      otp,
      _referralCode,
      _name,
      fcmToken,
      platform,
    );
  },
  getCurrentUser: () => getUserMeOnce(),
  refreshToken: (token) => authService.refreshToken(token),
  logout: (refreshToken, fcmToken = null, platform = "web") => {
    const token =
      refreshToken ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem("user_refreshToken")
        : null);
    return authService.logout(token, fcmToken, platform);
  },
  logoutAll: (refreshToken, fcmToken = null, platform = "web") => {
    const token =
      refreshToken ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem("user_refreshToken")
        : null);
    return authService.logoutAll(token, fcmToken, platform);
  },
};

export const notificationAPI = {
  getInbox: (params = {}, config = {}) =>
    apiClient.get("/food/notifications/inbox", {
      params,
      ...config,
    }),
  markAsRead: (id, config = {}) =>
    apiClient.patch(`/food/notifications/${String(id)}/read`, {}, config),
  dismiss: (id, config = {}) =>
    apiClient.delete(`/food/notifications/${String(id)}`, config),
  dismissAll: (config = {}) =>
    apiClient.delete("/food/notifications/inbox/all", config),
};

/** Restaurant API - OTP login via new backend; no email/password. */
export const restaurantAPI = {
  sendOTP: (phone, _purpose = "login") => {
    if (!phone) return Promise.reject(new Error("Phone is required"));
    return authService.requestRestaurantOtp(phone);
  },
  verifyOTP: (
    phone,
    otp,
    _purpose,
    _name,
    _email,
    fcmToken = null,
    platform = "web",
  ) => {
    if (!phone || !otp)
      return Promise.reject(new Error("Phone and OTP are required"));
    return authService.verifyRestaurantOtp(phone, otp, fcmToken, platform);
  },
  getMe: () => authService.getMe("restaurant"),
  /** Restaurant dashboard: fetch current restaurant profile (deduped + short-cached). */
  getCurrentRestaurant: () => getRestaurantCurrentOnce(),
  /** Finance dashboard for `hub-finance`. */
  getFinance: (params = {}) =>
    apiClient.get("/food/restaurant/finance", {
      contextModule: "restaurant",
      params: params || {},
    }),

  /** Fetch restaurant by owner (stub for missing backend endpoint). */
  getRestaurantByOwner: () =>
    Promise.resolve({
      data: {
        success: true,
        data: {
          restaurant: {
            name: "Your Restaurant",
            restaurantId: "REST000001",
            address: "Your address",
          },
        },
      },
    }),
  /** Submit a real withdrawal request to the backend. */
  createWithdrawalRequest: (amount) =>
    apiClient.post(
      "/food/restaurant/withdraw",
      { amount: Number(amount) },
      {
        contextModule: "restaurant",
      },
    ),
  /** List withdrawal history for current restaurant. */
  getWithdrawalHistory: () =>
    apiClient.get("/food/restaurant/withdrawals", {
      contextModule: "restaurant",
    }),
  /** Update restaurant profile fields (name/cuisines/location/menuImages). */
  updateProfile: (body) =>
    apiClient
      .patch("/food/restaurant/profile", body ?? {}, {
        contextModule: "restaurant",
      })
      .then((res) => {
        // Keep cache coherent to avoid an immediate refetch storm.
        restaurantCurrentCached = res;
        restaurantCurrentCacheTime = Date.now();
        return res;
      }),
  updateDiningSettings: (body) =>
    apiClient
      .patch("/food/restaurant/dining-settings", body ?? {}, {
        contextModule: "restaurant",
      })
      .then((res) => {
        restaurantCurrentCached = res;
        restaurantCurrentCacheTime = Date.now();
        return res;
      }),
  /** PATCH /food/restaurant/availability. Body: { isAcceptingOrders: boolean } */
  updateAcceptingOrders: (isAcceptingOrders) =>
    apiClient
      .patch(
        "/food/restaurant/availability",
        { isAcceptingOrders: Boolean(isAcceptingOrders) },
        { contextModule: "restaurant" },
      )
      .then((res) => {
        // Keep cache coherent to avoid an immediate refetch storm.
        restaurantCurrentCached = res;
        restaurantCurrentCacheTime = Date.now();
        return res;
      }),

  /** Upload and set restaurant profile image (multipart). Field name: file */
  uploadProfileImage: (file) => {
    if (!file) return Promise.reject(new Error("File is required"));
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.post("/food/restaurant/profile/profile-image", formData, {
      contextModule: "restaurant",
    });
  },
  /** Upload a menu/cover image (multipart). Does not auto-attach; use updateProfile(menuImages) after. */
  uploadMenuImage: (file) => {
    if (!file) return Promise.reject(new Error("File is required"));
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.post("/food/restaurant/profile/menu-image", formData, {
      contextModule: "restaurant",
    });
  },
  uploadCoverImages: (files = []) => {
    const normalizedFiles = Array.from(files || []).filter(Boolean);
    if (normalizedFiles.length === 0) {
      return Promise.reject(new Error("At least one file is required"));
    }
    const formData = new FormData();
    normalizedFiles.forEach((file) => formData.append("files", file));
    return apiClient.post("/food/restaurant/profile/cover-images", formData, {
      contextModule: "restaurant",
    });
  },
  uploadMenuImages: (files = []) => {
    const normalizedFiles = Array.from(files || []).filter(Boolean);
    if (normalizedFiles.length === 0) {
      return Promise.reject(new Error("At least one file is required"));
    }
    const formData = new FormData();
    normalizedFiles.forEach((file) => formData.append("files", file));
    return apiClient.post("/food/restaurant/profile/menu-images", formData, {
      contextModule: "restaurant",
    });
  },
  /** Delete current restaurant account. */
  deleteAccount: () =>
    apiClient.delete("/food/restaurant/delete-account", {
      contextModule: "restaurant",
    }),

  /** Categories (restaurant dashboard) */
  getCategories: (params = {}) =>
    // Compact payload for item creation forms (id + name only).
    apiClient.get("/food/restaurant/categories", {
      params: { compact: true, limit: 1000, ...params },
      contextModule: "restaurant",
    }),
  // For MenuCategoriesPage compatibility
  getAllCategories: (params = {}, config = {}) =>
    apiClient.get("/food/restaurant/categories", {
      params: {
        includeInactive: true,
        withCounts: true,
        limit: 1000,
        ...params,
      },
      contextModule: "restaurant",
      ...config,
    }),
  createCategory: (body) =>
    apiClient.post("/food/restaurant/categories", body ?? {}, {
      contextModule: "restaurant",
    }),
  updateCategory: (id, body) =>
    apiClient.patch(`/food/restaurant/categories/${String(id)}`, body ?? {}, {
      contextModule: "restaurant",
    }),
  deleteCategory: (id) =>
    apiClient.delete(`/food/restaurant/categories/${String(id)}`, {
      contextModule: "restaurant",
    }),
  /** Menu (restaurant dashboard) */
  getMenu: (params = {}) =>
    apiClient.get("/food/restaurant/menu", {
      params,
      contextModule: "restaurant",
    }),

  /** Outlet timings (restaurant dashboard) */
  getOutletTimings: () =>
    apiClient.get("/food/restaurant/outlet-timings", {
      contextModule: "restaurant",
    }),
  saveOutletTimings: (outletTimings) =>
    apiClient.put(
      "/food/restaurant/outlet-timings",
      { outletTimings: outletTimings || {} },
      { contextModule: "restaurant" },
    ),
  /** Foods (restaurant) - stored in food_items collection */
  createFood: (body) =>
    apiClient.post("/food/restaurant/foods", body ?? {}, {
      contextModule: "restaurant",
    }),
  updateFood: (id, body) =>
    apiClient.patch(`/food/restaurant/foods/${String(id)}`, body ?? {}, {
      contextModule: "restaurant",
    }),
  /**
   * Admin's packaging-charge config (public fee summary). Tells the item form
   * whether this restaurant sets packaging charges per menu item.
   */
  getPackagingConfig: () =>
    apiClient.get("/food/fee-settings/public", {
      contextModule: "restaurant",
      cacheTTL: 60 * 1000,
      // This endpoint is served with `Cache-Control: public, max-age=600` for the
      // user cart. Here it decides whether the packaging field is even shown, so
      // an admin flipping the mode must reach restaurants immediately — `no-cache`
      // bypasses both the browser cache and the server-side response cache.
      headers: { "Cache-Control": "no-cache" },
    }),
  /** Orders (restaurant dashboard) */
  getOrders: (() => {
    // Single-flight de-dupe to avoid duplicate GETs in React StrictMode / double-mount.
    let inFlight = null;
    let inFlightKey = "";
    let cache = null;
    let cacheKey = "";
    let cacheAt = 0;
    const CACHE_MS = 800;

    const buildKey = (p = {}) => JSON.stringify({ limit: 50, page: 1, ...p });

    return (params = {}) => {
      const key = buildKey(params);
      const now = Date.now();

      if (cache && cacheKey === key && now - cacheAt < CACHE_MS) {
        return Promise.resolve(cache);
      }

      if (inFlight && inFlightKey === key) return inFlight;

      inFlightKey = key;
      inFlight = apiClient
        .get("/food/restaurant/orders", {
          params: { limit: 50, page: 1, ...params },
          contextModule: "restaurant",
        })
        .then((res) => {
          // Backend paginated shape: { data: { data: [...], meta: {...} } }
          // Normalize to { data: { data: { orders: [...], meta } } } for restaurant UI pages.
          const payload = res?.data?.data || {};
          const rowsRaw = Array.isArray(payload.data) ? payload.data : [];

          // Normalize backend order fields to match existing restaurant UI expectations.
          // UI historically uses: order.status, order.address, order.total, order.paymentMethod
          const normalizeStatus = (s) => {
            const v = String(s || "").toLowerCase();
            // Backend: created -> treat as confirmed/new in UI
            if (v === "created") return "confirmed";
            // Backend: ready_for_pickup -> ready
            if (v === "ready_for_pickup") return "ready";
            // Backend: picked_up -> out_for_delivery (restaurant handed over)
            if (v === "picked_up") return "out_for_delivery";
            if (v.includes("cancel")) return "cancelled";
            return v || "confirmed";
          };

          const rows = rowsRaw.map((o) => {
            const status = normalizeStatus(o.orderStatus || o.status);
            const address = o.deliveryAddress || o.address;
            const total = o.pricing?.total ?? o.total ?? 0;
            const paymentMethod = o.payment?.method || o.paymentMethod || null;
            return { ...o, status, address, total, paymentMethod };
          });
          const meta = payload.meta || {};
          const normalized = {
            ...res,
            data: {
              ...res.data,
              data: { orders: rows, meta },
            },
          };

          cache = normalized;
          cacheKey = key;
          cacheAt = Date.now();
          return normalized;
        })
        .finally(() => {
          inFlight = null;
          inFlightKey = "";
        });

      return inFlight;
    };
  })(),
  updateOrderStatus: (orderId, body) => {
    const raw = body ?? {};
    const outgoing = { ...raw };

    // Translate UI-friendly statuses to backend enum values.
    const normalizeOutgoingStatus = (s) => {
      const v = String(s || "")
        .toLowerCase()
        .trim();
      if (!v) return v;
      if (v === "ready") return "ready_for_pickup";
      if (v === "out_for_delivery") return "picked_up";
      if (v === "cancelled") return "cancelled_by_restaurant";
      return v;
    };

    if (outgoing.orderStatus) {
      outgoing.orderStatus = normalizeOutgoingStatus(outgoing.orderStatus);
    }

    return apiClient.patch(
      `/food/restaurant/orders/${String(orderId)}/status`,
      outgoing,
      { contextModule: "restaurant" },
    );
  },
  /**
   * Accept an incoming order (restaurant).
   * UI expects this to move order into "preparing" bucket.
   * Backend supports PATCH /food/restaurant/orders/:orderId/status with { orderStatus }.
   */
  acceptOrder: (orderId, prepTimeMins = null) => {
    const body = { orderStatus: "preparing" };
    if (prepTimeMins != null && prepTimeMins !== "") {
      const n = Number(prepTimeMins);
      if (Number.isFinite(n)) body.preparationTime = n;
    }
    return restaurantAPI.updateOrderStatus(orderId, body);
  },
  /**
   * Update order preparation time (existing field). Restaurant only.
   */
  updatePreparationTime: (orderId, preparationTime) =>
    apiClient.patch(
      `/food/restaurant/orders/${String(orderId)}/preparation-time`,
      { preparationTime: Number(preparationTime) },
      { contextModule: "restaurant" },
    ),
  /**
   * Reject/cancel order by restaurant.
   * Backend orderStatus enum: cancelled_by_restaurant.
   */
  rejectOrder: (orderId, reason = "") =>
    restaurantAPI.updateOrderStatus(orderId, {
      orderStatus: "cancelled_by_restaurant",
      ...(reason ? { note: String(reason).trim(), reason: String(reason).trim() } : {}),
    }),
  /** Mark order ready (restaurant handoff). */
  markOrderReady: (orderId) =>
    restaurantAPI.updateOrderStatus(orderId, {
      orderStatus: "ready_for_pickup",
    }),
  /**
   * Get a single order by id for restaurant screens.
   * Prefer direct endpoint; fallback to list+filter for backward compatibility.
   */
  getOrderById: async (orderId) => {
    return await apiClient.get(`/food/restaurant/orders/${String(orderId)}`, {
      contextModule: "restaurant",
    });
  },
  /** Add-ons (restaurant) - approval handled by admin */
  getAddons: (params = {}) =>
    apiClient.get("/food/restaurant/addons", {
      // Backend validator enforces limit <= 100
      params: { limit: 100, page: 1, ...params },
      contextModule: "restaurant",
    }),
  addAddon: (body) =>
    apiClient.post("/food/restaurant/addons", body ?? {}, {
      contextModule: "restaurant",
    }),
  updateAddon: (id, body) =>
    apiClient.patch(`/food/restaurant/addons/${String(id)}`, body ?? {}, {
      contextModule: "restaurant",
    }),

  logout: (refreshToken) => {
    restaurantCurrentInFlight = null;
    restaurantCurrentCached = null;
    restaurantCurrentCacheTime = 0;
    const token =
      refreshToken ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem("restaurant_refreshToken")
        : null);
    const fcmToken =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("fcm_web_registered_token_restaurant")
        : null;
    return authService.logout(token, fcmToken, "web");
  },
  logoutAll: (refreshToken) => {
    restaurantCurrentInFlight = null;
    restaurantCurrentCached = null;
    restaurantCurrentCacheTime = 0;
    const token =
      refreshToken ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem("restaurant_refreshToken")
        : null);
    const fcmToken =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("fcm_web_registered_token_restaurant")
        : null;
    return authService.logoutAll(token, fcmToken, "web");
  },
  /** Backend has no email/password login; use phone OTP only. */
  login: (_email, _password) =>
    Promise.reject(new Error("Please use phone number and OTP to sign in.")),
  /**
   * Register a restaurant (multipart FormData).
   * Backend: POST /v1/food/restaurant/register (path relative to baseURL /api/v1)
   */
  register: (formData) => {
    if (!formData || !(formData instanceof FormData)) {
      return Promise.reject(new Error("FormData is required"));
    }
    return apiClient.post("/food/restaurant/register", formData);
  },
  /** Save an onboarding step incrementally (multipart FormData). */
  saveOnboardingStep: (step, formData) => {
    if (!step || !formData || !(formData instanceof FormData)) {
      return Promise.reject(new Error("Step and FormData are required"));
    }
    return apiClient.post(`/food/restaurant/onboarding/step/${step}`, formData);
  },
  /** Fetch in-progress onboarding draft by verified phone. */
  getOnboardingDraft: (phone) => {
    if (!phone) return Promise.reject(new Error("Phone is required"));
    const digits = String(phone).replace(/\D/g, "").slice(-15);
    return apiClient.get("/food/restaurant/onboarding/draft", {
      params: { phone: digits },
    });
  },
  /** After admin approval: exchange phone + claim token for a dashboard session (no re-login). */
  activateSessionAfterApproval: ({ phone, sessionClaimToken } = {}) => {
    if (!phone) return Promise.reject(new Error("Phone is required"));
    return apiClient.post("/food/restaurant/onboarding/activate-session", {
      phone: String(phone).replace(/\D/g, "").slice(-15),
      sessionClaimToken: sessionClaimToken || undefined,
    });
  },
  /** Public: list approved restaurants for user app */
  getRestaurants: (params = {}, config = {}) =>
    getPublicRestaurantsOnce(params, config),

  /** Resend delivery notification (restaurant dashboard) */
  resendDeliveryNotification: (orderId) =>
    apiClient.post(
      `/food/restaurant/orders/${String(orderId)}/resend-notification`,
      {},
      {
        contextModule: "restaurant",
      },
    ),
  /** List restaurant complaints (for current restaurant dashboard) */
  getComplaints: (params = {}) =>
    apiClient.get("/food/restaurant/complaints", {
      params,
      contextModule: "restaurant",
    }),
  /** Restaurant support tickets */
  createSupportTicket: (body = {}) =>
    apiClient.post("/food/restaurant/support/tickets", body ?? {}, {
      contextModule: "restaurant",
    }),
  getSupportTickets: (params = {}) =>
    apiClient.get("/food/restaurant/support/tickets", {
      params,
      contextModule: "restaurant",
    }),
  /** Referral stats and details (restaurant dashboard) */
  getReferralStats: () =>
    apiClient.get("/food/restaurant/referral-stats", {
      contextModule: "restaurant",
    }),
  getReferralDetails: () =>
    apiClient.get("/food/restaurant/referral-details", {
      contextModule: "restaurant",
    }),
  getCoupons: () =>
    apiClient.get("/food/restaurant/coupons", {
      contextModule: "restaurant",
    }),
  createCoupon: (body) =>
    apiClient.post("/food/restaurant/coupons", body ?? {}, {
      contextModule: "restaurant",
    }),
  updateCoupon: (id, body) =>
    apiClient.put(`/food/restaurant/coupons/${String(id)}`, body ?? {}, {
      contextModule: "restaurant",
    }),
  deleteCoupon: (id) =>
    apiClient.delete(`/food/restaurant/coupons/${String(id)}`, {
      contextModule: "restaurant",
    }),
};

function stableStringify(value) {
  if (value === null || value === undefined) return String(value);
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
}

function createInFlightCache({ ttlMs }) {
  const inFlight = new Map();
  const cached = new Map(); // key -> { t, v }

  const getCached = (key) => {
    const hit = cached.get(key);
    if (!hit) return null;
    if (Date.now() - hit.t > ttlMs) {
      cached.delete(key);
      return null;
    }
    return hit.v;
  };

  const getOrCreate = (key, factory) => {
    const cachedValue = getCached(key);
    if (cachedValue) return Promise.resolve(cachedValue);
    if (inFlight.has(key)) return inFlight.get(key);
    const p = Promise.resolve()
      .then(factory)
      .then((res) => {
        cached.set(key, { t: Date.now(), v: res });
        return res;
      })
      .finally(() => {
        inFlight.delete(key);
      });
    inFlight.set(key, p);
    return p;
  };

  return { getOrCreate };
}

// Public user-app endpoints can be called by multiple components/effects on refresh (and React StrictMode in dev).
// A small in-flight + short TTL cache collapses duplicate requests without changing functionality.

// Zone-scoped restaurant lists are small (tens, not thousands). 200 is a generous safety
// ceiling that still caps the worst-case payload ~5x below the old `limit: 1000`. Callers
// can page beyond it by passing an explicit `page`/`limit`.
const PUBLIC_RESTAURANTS_LIMIT = 200;
// Catalog data (restaurant list/detail/menu/timings) changes slowly. A longer client cache
// window makes back-and-forth navigation instant instead of refetching on every mount.
const PUBLIC_CATALOG_TTL_MS = 30000;

const publicRestaurantsCache = createInFlightCache({ ttlMs: 3000 });

const getPublicRestaurantsOnce = (params = {}, config = {}) => {
  const { noCache, ...axiosConfig } = config || {};
  const normalizedParams = { ...(params || {}) };
  if (!normalizedParams.zoneId && typeof window !== "undefined") {
    const storedZoneId = window.localStorage?.getItem("userZoneId");
    if (storedZoneId) {
      normalizedParams.zoneId = storedZoneId;
    }
  }
  if (noCache) {
    return apiClient.get("/food/restaurant/restaurants", {
      params: { limit: PUBLIC_RESTAURANTS_LIMIT, ...normalizedParams },
      ...axiosConfig,
      noCache: true,
    });
  }
  const keyParams = { limit: PUBLIC_RESTAURANTS_LIMIT, ...normalizedParams };
  // `_ts` is an explicit cache-buster in many call sites; ignore it for dedupe purposes.
  if (keyParams && typeof keyParams === "object") {
    delete keyParams._ts;
  }
  const key = `restaurants:${stableStringify(keyParams)}`;
  return publicRestaurantsCache.getOrCreate(key, () =>
    apiClient.get("/food/restaurant/restaurants", {
      params: { limit: PUBLIC_RESTAURANTS_LIMIT, ...normalizedParams },
      cacheTTL: PUBLIC_CATALOG_TTL_MS,
      ...axiosConfig,
    }),
  );
};

/** Single in-flight + short cache for restaurant /food/restaurant/current - prevents request storms. */
let restaurantCurrentInFlight = null;
let restaurantCurrentCached = null;
let restaurantCurrentCacheTime = 0;
const RESTAURANT_CURRENT_CACHE_MS = 3000;

const getRestaurantCurrentOnce = () => {
  const now = Date.now();
  if (
    restaurantCurrentCached &&
    now - restaurantCurrentCacheTime < RESTAURANT_CURRENT_CACHE_MS
  ) {
    return Promise.resolve(restaurantCurrentCached);
  }
  if (!restaurantCurrentInFlight) {
    restaurantCurrentInFlight = apiClient
      .get("/food/restaurant/current", { contextModule: "restaurant" })
      .then((res) => {
        restaurantCurrentCached = res;
        restaurantCurrentCacheTime = Date.now();
        return res;
      })
      .finally(() => {
        restaurantCurrentInFlight = null;
      });
  }
  return restaurantCurrentInFlight;
};

export const zoneAPI = {

  /** Public: list active zones (for onboarding dropdowns). */
  getPublicZones: (params = {}, config = {}) =>
    apiClient.get("/food/zones/public", { params: params ?? {}, ...config }),
};
export const uploadAPI = {
  /**
   * Upload a single image or media file to the backend.
   * @param {File|Blob} file
   * @param {{ folder?: string, media?: boolean }} options
   */
  uploadMedia: (file, options = {}) => {
    if (!file) {
      return Promise.reject(new Error("File is required for upload"));
    }

    const formData = new FormData();
    formData.append("file", file);
    if (options.folder) {
      formData.append("folder", options.folder);
    }

    const path = options.media ? "/uploads/media" : "/uploads/image";
    return apiClient.post(path, formData, {
      timeout: 300000,
    });
  },
};

const DINING_BOOKINGS_STORAGE_KEY = "food_dining_bookings_v1";

const safeJsonParse = (value, fallback) => {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const getStoredBookings = () => {
  if (typeof localStorage === "undefined") return [];
  const parsed = safeJsonParse(
    localStorage.getItem(DINING_BOOKINGS_STORAGE_KEY) || "[]",
    [],
  );
  return Array.isArray(parsed) ? parsed : [];
};

const saveStoredBookings = (bookings) => {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(
    DINING_BOOKINGS_STORAGE_KEY,
    JSON.stringify(Array.isArray(bookings) ? bookings : []),
  );
};

const getStoredModuleUser = (module) => {
  if (typeof localStorage === "undefined") return null;
  const parsed = safeJsonParse(
    localStorage.getItem(`${module}_user`) || "null",
    null,
  );
  return parsed && typeof parsed === "object" ? parsed : null;
};

const collectRestaurantBookingKeys = (restaurantCandidate) => {
  if (!restaurantCandidate) return [];

  const raw =
    typeof restaurantCandidate === "object"
      ? restaurantCandidate
      : {
          _id: restaurantCandidate,
          id: restaurantCandidate,
          restaurantId: restaurantCandidate,
        };

  const values = [
    raw?._id,
    raw?.id,
    raw?.restaurantId,
    raw?.slug,
    raw?.restaurantNameNormalized,
    raw?.restaurant?._id,
    raw?.restaurant?.id,
    raw?.restaurant?.restaurantId,
    raw?.restaurant?.slug,
    raw?.restaurant?.restaurantNameNormalized,
  ];

  return Array.from(
    new Set(values.map((value) => String(value || "").trim()).filter(Boolean)),
  );
};

const getCurrentUserForBookings = async () => {
  const storedUser = getStoredModuleUser("user");
  if (storedUser) return storedUser;

  try {
    const me = await getUserMeOnce();
    return me?.data?.data?.user || me?.data?.user || me?.data?.data || null;
  } catch {
    return null;
  }
};

const byLatest = (a, b) =>
  new Date(b?.createdAt || b?.date || 0).getTime() -
  new Date(a?.createdAt || a?.date || 0).getTime();

export const diningAPI = {
  getCategories: (params = {}) =>
    apiClient.get("/food/dining/categories/public", { params }),
  getRestaurants: (params = {}) => {
    const normalizedParams = { ...(params || {}) };
    if (!normalizedParams.zoneId && typeof window !== "undefined") {
      const storedZoneId = window.localStorage?.getItem("userZoneId");
      if (storedZoneId) {
        normalizedParams.zoneId = storedZoneId;
      }
    }
    return apiClient.get("/food/dining/restaurants/public", {
      params: normalizedParams,
    });
  },

  getBookings: async () => {
    const bookings = getStoredBookings();
    const user = await getCurrentUserForBookings();

    const userId = user?._id || user?.id || null;
    const userPhone = String(user?.phone || "").trim();
    const userEmail = String(user?.email || "")
      .trim()
      .toLowerCase();

    const filtered = bookings
      .filter((booking) => {
        if (userId) {
          return (
            String(booking?.userId || "") === String(userId) ||
            String(booking?.user?._id || booking?.user?.id || "") ===
              String(userId)
          );
        }

        if (userPhone) {
          return String(booking?.user?.phone || "").trim() === userPhone;
        }

        if (userEmail) {
          return (
            String(booking?.user?.email || "")
              .trim()
              .toLowerCase() === userEmail
          );
        }

        return false;
      })
      .sort(byLatest);

    return Promise.resolve({ data: { success: true, data: filtered } });
  },
  getRestaurantBookings: (restaurantRef) => {
    const keys = collectRestaurantBookingKeys(restaurantRef);
    const bookings = getStoredBookings();

    const filtered = bookings
      .filter((booking) => {
        if (keys.length === 0) return false;
        const bookingKeys = collectRestaurantBookingKeys({
          restaurantId: booking?.restaurantId,
          ...(booking?.restaurant && typeof booking.restaurant === "object"
            ? booking.restaurant
            : {}),
        });
        return bookingKeys.some((value) => keys.includes(value));
      })
      .sort(byLatest);

    return Promise.resolve({ data: { success: true, data: filtered } });
  },
  updateBookingStatusRestaurant: (bookingId, status) => {
    const id = String(bookingId || "").trim();
    const nextStatus = String(status || "")
      .trim()
      .toLowerCase();
    const bookings = getStoredBookings();

    const next = bookings.map((booking) => {
      const bookingKey = String(booking?._id || booking?.id || "");
      if (bookingKey !== id) return booking;
      return {
        ...booking,
        status: nextStatus || booking?.status || "confirmed",
        updatedAt: new Date().toISOString(),
      };
    });

    saveStoredBookings(next);
    const updated =
      next.find(
        (booking) => String(booking?._id || booking?.id || "") === id,
      ) || null;

    return Promise.resolve({
      data: { success: Boolean(updated), data: updated },
    });
  },

};
export const mediaAPI = {
  getSharedMedia: (params = {}) =>
    apiClient.get("/media/shared", { params, contextModule: "restaurant" }),
};

export const onboardingFeeAPI = {
  getPublicFees: () => apiClient.get("/common/onboarding-fees/public"),
  createOrder: (body) =>
    apiClient.post("/common/onboarding-fees/public/create-order", body ?? {}),

};
