// Delivery partner endpoints. Web: deliveryAPI in Frontend/src/services/api/index.js and
// requestDeliveryOtp / verifyDeliveryOtp in services/api/auth.js.
import { api } from "./client";
import { UPLOAD_TIMEOUT_MS } from "../config";

const digitsOf = (phone) => String(phone || "").replace(/\D/g, "");
export const last10 = (phone) => digitsOf(phone).slice(-10);

// Bodies are {success, message, data}; unwrap to data.
const data = (res) => res?.data ?? res ?? {};

export const requestOtp = (phone) =>
  api.post("/food/auth/delivery/request-otp", { phone: digitsOf(phone).slice(-15) }, { skipAuthRefresh: true });

/**
 * Resolves to one of (Backend core/auth/auth.service.js verifyDeliveryOtpAndLogin):
 * - {needsRegistration, onboardingOnly, accessToken, user}: new number, onboarding token only
 * - {pendingApproval, onboardingOnly, accessToken, isRejected, documentsRequired, rejectionReason, enrollments, user}
 * - {accessToken, refreshToken, user, enrollments, authorizedServices}: approved partner
 */
export const verifyOtp = async (phone, otp, fcmToken = null) =>
  data(
    await api.post(
      "/food/auth/delivery/verify-otp",
      {
        phone: digitsOf(phone).slice(-15),
        otp: digitsOf(otp).slice(0, 6),
        platform: "mobile",
        ...(fcmToken ? { fcmToken } : {}),
      },
      { skipAuthRefresh: true },
    ),
  );

/** Public status poll used by the verification screen. */
export const getOnboardingStatus = async (phone) =>
  data(await api.get("/food/delivery/onboarding-status", { params: { phone: last10(phone) }, skipAuthRefresh: true }));

export const getMe = async () => data(await api.get("/food/auth/me"));

export const logout = (refreshToken) =>
  refreshToken ? api.post("/food/auth/logout", { refreshToken }, { skipAuthRefresh: true }).catch(() => null) : Promise.resolve(null);

/** key: terms | privacy | refund | shipping | cancellation. */
export const getPage = async (key) => data(await api.get(`/food/pages/${key}`, { params: { role: "delivery" } }));

export const getPublicSettings = async () => data(await api.get("/common/settings/public", { skipAuthRefresh: true }));


// ---------- Onboarding (web modules/common/api/driverOnboarding.js, onboardingFeeAPI) ----------

/** Logged-in config first, falling back to the public one. {modules, documentTypes}. */
export const getOnboardingConfig = async () => {
  try {
    return data(await api.get("/food/delivery/onboarding-config", { skipAuthRefresh: true }));
  } catch {
    return data(await api.get("/common/settings/driver-onboarding-config", { skipAuthRefresh: true }));
  }
};

export const getOnboardingDraft = async () => data(await api.get("/food/delivery/onboarding/draft"));

export const getMyOnboarding = async () => data(await api.get("/food/delivery/onboarding/me"));

export const saveOnboardingDraft = async (form) =>
  data(await api.patch("/food/delivery/onboarding/draft", form, { timeout: UPLOAD_TIMEOUT_MS }));

export const registerPartner = async (form) => data(await api.post("/food/delivery/register", form, { timeout: UPLOAD_TIMEOUT_MS }));

export const resubmitModules = async (form) =>
  data(await api.post("/food/delivery/onboarding/resubmit", form, { timeout: UPLOAD_TIMEOUT_MS }));

export const getOnboardingFees = async () => data(await api.get("/common/onboarding-fees/public", { skipAuthRefresh: true }));

export const createOnboardingFeeOrder = async (body) =>
  data(await api.post("/common/onboarding-fees/public/create-order", body, { skipAuthRefresh: true }));

// ---------- Profile ----------

/** GET /food/auth/me as a profile object (web deliveryAPI.getProfile). */
export const getProfile = async () => {
  const res = await getMe();
  return res?.user ?? res ?? null;
};
export const updateProfileDetails = (payload) => api.patch("/food/delivery/profile/details", payload ?? {});
export const updateProfileMultipart = (form) => api.patch("/food/delivery/profile", form, { timeout: UPLOAD_TIMEOUT_MS });
export const updateBankDetailsMultipart = (form) => api.patch("/food/delivery/profile/bank-details", form, { timeout: UPLOAD_TIMEOUT_MS });
export const deleteAccount = () => api.delete("/food/delivery/profile");
export const getReferralStats = async () => data(await api.get("/food/delivery/referrals/stats"));
export const saveFcmToken = (token) => api.post("/fcm-tokens/mobile/save", { token: String(token), platform: "mobile" });
export const removeFcmToken = (token) =>
  api.delete(`/fcm-tokens/remove/${encodeURIComponent(String(token))}`, { data: { token: String(token), platform: "mobile" } });

// ---------- Support ----------

export const getSupportTickets = async () => data(await api.get("/food/delivery/support-tickets"));
export const createSupportTicket = (body) => api.post("/food/delivery/support-tickets", body ?? {});
export const getSupportTicket = async (id) => data(await api.get(`/food/delivery/support-tickets/${id}`));
export const getEmergencyHelp = async () => data(await api.get("/food/delivery/emergency-help"));

// ---------- Notifications inbox (web notificationAPI with contextModule "delivery") ----------

export const getInbox = async (params = {}) => data(await api.get("/food/notifications/inbox", { params: { page: 1, limit: 100, ...params } }));
export const markNotificationRead = (id) => api.patch(`/food/notifications/${String(id)}/read`, {});
export const dismissNotification = (id) => api.delete(`/food/notifications/${String(id)}`);
export const dismissAllNotifications = () => api.delete("/food/notifications/inbox/all");

// ---------- Availability & orders ----------

/** PATCH /availability: online/offline, optionally with the current position. */
export const updateAvailability = (isOnline, extras = {}) =>
  api.patch("/food/delivery/availability", { status: isOnline ? "online" : "offline", ...extras });
export const updateLocation = (latitude, longitude, isOnline, extras = {}) =>
  api.patch("/food/delivery/availability", { status: isOnline ? "online" : "offline", latitude, longitude, ...extras });
export const getAvailableOrders = async (params = {}) => data(await api.get("/food/delivery/orders/available", { params: { limit: 50, page: 1, ...params } }));
export const getCurrentOrder = async () => data(await api.get("/food/delivery/orders/current"));
export const getOrderDetails = async (orderId) => data(await api.get(`/food/delivery/orders/${String(orderId)}`));
export const acceptOrder = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/accept`, body));
export const rejectOrder = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/reject`, body));
export const reachedPickup = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/reached-pickup`, body));
export const confirmPickup = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/confirm-pickup`, body));
export const reachedDrop = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/reached-drop`, body));
export const verifyDropOtp = async (orderId, otp) => data(await api.post(`/food/delivery/orders/${String(orderId)}/verify-drop-otp`, { otp: String(otp) }));
export const completeDelivery = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/complete`, body));
export const updateOrderStatus = async (orderId, body = {}) => data(await api.patch(`/food/delivery/orders/${String(orderId)}/status`, body));
export const createCollectQr = async (orderId, body = {}) => data(await api.post(`/food/delivery/orders/${String(orderId)}/collect/qr`, body));
export const getPaymentStatus = async (orderId) => data(await api.get(`/food/delivery/orders/${String(orderId)}/payment-status`));
export const getActiveEarningAddons = async () => data(await api.get("/food/delivery/earning-addons/active"));
export const getZonesInRadius = async (lat, lng, radius = 10) => data(await api.get("/food/zones/nearby", { params: { lat, lng, radius } }));

// ---------- Pocket / wallet ----------

export const getWallet = async (params) => data(await api.get("/food/delivery/wallet", { params: params ?? {} }));
export const getEarnings = async (params) => data(await api.get("/food/delivery/earnings", { params: params ?? {} }));
export const getTripHistory = async (params) => data(await api.get("/food/delivery/trip-history", { params: params ?? {} }));
export const getPocketDetails = async (params) => data(await api.get("/food/delivery/pocket-details", { params: params ?? {} }));
export const getCashLimit = async () => data(await api.get("/food/delivery/cash-limit"));
export const createWithdrawal = async (body) => data(await api.post("/food/delivery/wallet/withdraw", body ?? {}));
export const createDepositOrder = async (amount) => data(await api.post("/food/delivery/wallet/deposit/order", { amount }));
export const verifyDeposit = async (body) => data(await api.post("/food/delivery/wallet/deposit/verify", body ?? {}));
export const createTopupOrder = async (amount) => data(await api.post("/food/delivery/wallet/topup/order", { amount }));
export const verifyTopup = async (body) => data(await api.post("/food/delivery/wallet/topup/verify", body ?? {}));
export const submitManualDeposit = async (form) => data(await api.post("/food/delivery/wallet/deposit/manual", form, { timeout: UPLOAD_TIMEOUT_MS }));
export const getDepositSettings = async () => data(await api.get("/food/delivery/wallet/deposit/settings"));

// ---------- Misc ----------

export const getRoadDistance = async (from, to) =>
  data(await api.get("/location/road-distance", { params: { fromLat: from.lat, fromLng: from.lng, toLat: to.lat, toLng: to.lng } }));
export const getSubscriptionEligibility = async () => data(await api.get("/food/subscriptions/eligibility"));
