// Home-service provider API. Mirrors Frontend/src/modules/homeService/modules/vendor/services/*
// (base /home-service, the provider's own OTP login and token). Unlike the other partner APIs,
// most responses are not wrapped in `data`: each call below hands back the field the screens use.
// Only routes the backend mounts are here (Backend/src/modules/home-service/index.js, phase 1):
// workers, training, subscriptions, support tickets, painting and booking bills are not mounted.
import { api } from "./client";
import { UPLOAD_TIMEOUT_MS } from "../config";

const HS = "/home-service";
const V = `${HS}/vendors`;
const list = (res) => (Array.isArray(res?.data) ? res.data : []);

const sp = {
  // Auth (6-digit OTP). verifyLogin answers one of: {isNewUser, verificationToken} | {isWorker}
  // | {vendor: {adminApproval: "rejected"}} | {vendor, accessToken, refreshToken}.
  sendOtp: (phone) => api.post(`${V}/auth/send-otp`, { phone }, { skipAuthRefresh: true }),
  verifyLogin: (phone, otp) => api.post(`${V}/auth/verify-login`, { phone, otp }, { skipAuthRefresh: true }),
  register: (body) => api.post(`${V}/auth/register`, body, { skipAuthRefresh: true }),
  logout: () => api.post(`${V}/auth/logout`).catch(() => null),
  acceptPrivacyPolicy: (version) => api.post(`${V}/auth/accept-privacy-policy`, { version }),

  // Public
  getProfessions: async () => list(await api.get(`${HS}/public/professions`)),
  getPrivacyPolicy: async () => {
    const res = await api.get(`${HS}/public/vendor-privacy-policy`);
    return res?.show ? res.policy : null;
  },
  getPublicConfig: async () => (await api.get(`${HS}/public/config`))?.settings || {},

  // Profile, documents, availability
  getProfile: async () => (await api.get(`${V}/profile`))?.vendor || null,
  updateProfile: async (body) => (await api.put(`${V}/profile`, body))?.vendor || null,
  submitPoliceVerification: (documentUrl) => api.post(`${V}/verification/police`, { documentUrl }),
  setOnline: (isOnline) => api.put(`${V}/status`, { isOnline }),

  // Dashboard
  getDashboard: async () => (await api.get(`${V}/dashboard/stats`))?.data || {},

  // Bookings
  getPendingAlerts: async () => list(await api.get(`${V}/bookings/pending`)),
  listBookings: async (params = {}) => {
    const res = await api.get(`${V}/bookings`, { params });
    return { rows: list(res), pagination: res?.pagination || null };
  },
  getBooking: async (id) => (await api.get(`${V}/bookings/${id}`))?.data || null,
  acceptBooking: (id) => api.post(`${V}/bookings/${id}/accept`),
  rejectBooking: (id, reason = "") => api.post(`${V}/bookings/${id}/reject`, { reason }),
  // Workers are not mounted, so a provider can only take a job themselves (workerId "SELF").
  assignSelf: (id) => api.post(`${V}/bookings/${id}/assign-worker`, { workerId: "SELF" }),
  requestCancel: (id, reason) => api.post(`${V}/bookings/${id}/request-cancel`, { reason }),
  acceptReschedule: (id) => api.post(`${V}/bookings/${id}/reschedule/accept`),
  rejectReschedule: (id) => api.post(`${V}/bookings/${id}/reschedule/reject`),
  // Self job: start journey → reached (photos; customer gets the visit OTP) → verify visit OTP →
  // [minute timer] → complete (photos; customer gets the payment OTP unless paid online) → cash.
  startSelfJob: (id) => api.post(`${V}/bookings/${id}/self/start`),
  reached: (id, reachedPhotos) => api.post(`${V}/bookings/${id}/self/reached`, { reachedPhotos }),
  verifyVisit: (id, otp, location) => api.post(`${V}/bookings/${id}/self/visit/verify`, { otp, location }),
  startMinuteTimer: (id) => api.post(`${V}/bookings/${id}/self/minute-timer/start`),
  endMinuteTimer: (id) => api.post(`${V}/bookings/${id}/self/minute-timer/end`),
  completeSelfJob: (id, workPhotos) => api.post(`${V}/bookings/${id}/self/complete`, { workPhotos }),
  collectCash: (id, otp, amount) => api.post(`${V}/bookings/${id}/self/payment/collect`, { otp, amount }),
  collectAddonCash: (id) => api.post(`${V}/bookings/${id}/self/addon-payment/collect-cash`),
  getRatings: async (params = {}) => {
    const res = await api.get(`${V}/bookings/ratings`, { params });
    return { rows: list(res), stats: res?.stats || {} };
  },

  // Wallet. Money figures are ₹; `credits` is the separate Credits balance (₹ = credits × creditRate).
  getWallet: async () => (await api.get(`${V}/wallet`))?.data || {},
  listTransactions: async (params = {}) => list(await api.get(`${V}/transactions`, { params })),
  listWithdrawals: async () => list(await api.get(`${V}/wallet/withdrawals`)),
  requestWithdrawal: (body) => api.post(`${V}/withdraw`, body),
  requestSettlement: (body) => api.post(`${V}/wallet/settlement`, body),
  listSettlements: async () => list(await api.get(`${V}/wallet/settlements`)),
  listCreditPackages: async () => list(await api.get(`${V}/credits/packages`)),
  purchaseCredits: async (packageId) => (await api.post(`${V}/credits/purchase`, { packageId }))?.data || {},
  verifyCredits: (body) => api.post(`${V}/credits/verify`, body),

  // Notifications
  listNotifications: async () => list(await api.get(`${HS}/notifications/vendor`, { params: { limit: 50 } })),
  markNotificationRead: (id) => api.put(`${HS}/notifications/${id}/read`),
  markAllNotificationsRead: () => api.put(`${HS}/notifications/read-all`),

  // Uploads: the home-service media endpoint (field "file") answers {imageUrl}.
  uploadImage: async (asset) => {
    const form = new FormData();
    form.append("file", { uri: asset.uri, name: asset.fileName || `upload-${Date.now()}.jpg`, type: asset.mimeType || "image/jpeg" });
    const res = await api.post(`${HS}/image/upload`, form, { timeout: UPLOAD_TIMEOUT_MS });
    if (!res?.imageUrl) throw new Error("Upload succeeded but no link came back.");
    return String(res.imageUrl);
  },
};

export default sp;
