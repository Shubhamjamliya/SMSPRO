// Food restaurant partner API. Mirrors Frontend restaurantAPI (services/api/index.js) and the
// core auth routes; backend: /api/v1/food/restaurant and /api/v1/food/auth/restaurant. Responses
// are {success, message, data}; `d` hands back `data`.
import { api } from "./client";

const R = "/food/restaurant";
const d = (res) => res?.data ?? res;
const multipart = { headers: { "Content-Type": "multipart/form-data" } };

// UI-friendly statuses to the backend enum (web updateOrderStatus).
const outgoing = (s) => {
  const v = String(s || "").toLowerCase().trim();
  if (v === "ready") return "ready_for_pickup";
  if (v === "cancelled") return "cancelled_by_restaurant";
  return v;
};

const restaurant = {
  // Auth: verify returns {accessToken, refreshToken, user} or {needsRegistration, resumeStep}
  // or {isRejected, rejectionReason}.
  requestOtp: (phone) => api.post("/food/auth/restaurant/request-otp", { phone }, { skipAuthRefresh: true }),
  verifyOtp: async (phone, otp) => d(await api.post("/food/auth/restaurant/verify-otp", { phone, otp, platform: "mobile" }, { skipAuthRefresh: true })),

  // Onboarding (works before login, keyed by phone)
  getZones: async () => d(await api.get("/food/zones/public")),
  getOnboardingDraft: async (phone) => d(await api.get(`${R}/onboarding/draft`, { params: { phone } })),
  saveOnboardingStep: async (step, form) => d(await api.post(`${R}/onboarding/step/${step}`, form, multipart)),
  register: async (form) => d(await api.post(`${R}/register`, form, multipart)),
  activateSession: async (body) => d(await api.post(`${R}/onboarding/activate-session`, body, { skipAuthRefresh: true })),

  // Profile & outlet
  getCurrent: async () => d(await api.get(`${R}/current`))?.restaurant,
  updateProfile: async (body) => d(await api.patch(`${R}/profile`, body))?.restaurant,
  setAcceptingOrders: async (isAcceptingOrders) => d(await api.patch(`${R}/availability`, { isAcceptingOrders: Boolean(isAcceptingOrders) })),
  getOutletTimings: async () => d(await api.get(`${R}/outlet-timings`))?.outletTimings || null,
  saveOutletTimings: (outletTimings) => api.put(`${R}/outlet-timings`, { outletTimings }),
  uploadProfileImage: (asset) => {
    const form = new FormData();
    form.append("file", { uri: asset.uri, name: asset.fileName || "profile.jpg", type: asset.mimeType || "image/jpeg" });
    return api.post(`${R}/profile/profile-image`, form, multipart);
  },
  deleteAccount: () => api.delete(`${R}/delete-account`),

  // Orders
  getOrders: async (params = {}) => d(await api.get(`${R}/orders`, { params: { limit: 50, page: 1, ...params } }))?.orders || [],
  getOrder: async (id) => d(await api.get(`${R}/orders/${id}`))?.order,
  updateOrderStatus: (id, body) => api.patch(`${R}/orders/${id}/status`, { ...body, ...(body.orderStatus ? { orderStatus: outgoing(body.orderStatus) } : {}) }),
  acceptOrder: (id, prepMins) => restaurant.updateOrderStatus(id, { orderStatus: "preparing", ...(Number.isFinite(Number(prepMins)) && prepMins !== "" ? { preparationTime: Number(prepMins) } : {}) }),
  rejectOrder: (id, reason = "") => restaurant.updateOrderStatus(id, { orderStatus: "cancelled_by_restaurant", ...(reason ? { note: reason, reason } : {}) }),
  markReady: (id) => restaurant.updateOrderStatus(id, { orderStatus: "ready_for_pickup" }),
  updatePrepTime: (id, minutes) => api.patch(`${R}/orders/${id}/preparation-time`, { preparationTime: Number(minutes) }),
  resendDeliveryNotification: (id) => api.post(`${R}/orders/${id}/resend-notification`),

  // Menu
  getCategories: async () => d(await api.get(`${R}/categories`, { params: { limit: 100 } })),
  createCategory: (body) => api.post(`${R}/categories`, body),
  updateCategory: (id, body) => api.patch(`${R}/categories/${id}`, body),
  deleteCategory: (id) => api.delete(`${R}/categories/${id}`),
  getMenuItems: async (params = {}) => d(await api.get(`${R}/menu/items`, { params: { limit: 100, page: 1, ...params } })),
  createFood: (body) => api.post(`${R}/foods`, body),
  updateFood: (id, body) => api.patch(`${R}/foods/${id}`, body),
  getAddons: async () => d(await api.get(`${R}/addons`, { params: { limit: 100, page: 1 } })),
  addAddon: (body) => api.post(`${R}/addons`, body),
  updateAddon: (id, body) => api.patch(`${R}/addons/${id}`, body),
  deleteAddon: (id) => api.delete(`${R}/addons/${id}`),

  // Money
  getFinance: async (params = {}) => d(await api.get(`${R}/finance`, { params })),
  requestWithdrawal: (amount) => api.post(`${R}/withdraw`, { amount: Number(amount) }),
  getWithdrawals: async () => d(await api.get(`${R}/withdrawals`)),

  // Coupons, complaints, support, referrals
  getCoupons: async () => d(await api.get(`${R}/coupons`)) || [],
  createCoupon: (body) => api.post(`${R}/coupons`, body),
  updateCoupon: (id, body) => api.put(`${R}/coupons/${id}`, body),
  deleteCoupon: (id) => api.delete(`${R}/coupons/${id}`),
  getComplaints: async (params = {}) => d(await api.get(`${R}/complaints`, { params })),
  createTicket: (body) => api.post(`${R}/support/tickets`, body),
  getTickets: async (params = {}) => d(await api.get(`${R}/support/tickets`, { params: { limit: 100, page: 1, ...params } }))?.tickets || [],
  getReferralDetails: async () => d(await api.get(`${R}/referral-details`)),
};

export default restaurant;
