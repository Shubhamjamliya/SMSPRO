// Customer AMC API. Mirrors Frontend/src/modules/amc/user/services/api.js.
// Visits / quotes / projects after a booking run on the Construction engine under /amc
// (see api/construction.js with flavor "amc").
import api from "./client";

const unwrap = (res) => res?.data ?? res;

// The app's location uses latitude/longitude; the API takes lat/lng. Omitted when missing.
const pinParams = ({ lat, lng, latitude, longitude } = {}) => {
  const a = Number(lat ?? latitude);
  const b = Number(lng ?? longitude);
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : {};
};

const amcApi = {
  getCategories: async (pin = {}) => unwrap(await api.get("/amc/categories", { params: pinParams(pin) }))?.categories || [],
  getCategory: async (slug, pin = {}) => unwrap(await api.get(`/amc/categories/${slug}`, { params: pinParams(pin) })),
  getService: async (slug, params = {}) => unwrap(await api.get(`/amc/services/${slug}`, { params })),
  getPlan: async (id) => unwrap(await api.get(`/amc/plans/${id}`))?.plan,
  getContent: async () => unwrap(await api.get("/amc/content"))?.content || null,

  getMemberships: async (pin = {}) => unwrap(await api.get("/amc/memberships", { params: pinParams(pin) }))?.memberships || [],
  getMembership: async (id, pin = {}) => unwrap(await api.get(`/amc/memberships/${id}`, { params: pinParams(pin) }))?.membership,
  purchaseMembership: async (body) => unwrap(await api.post("/amc/subscriptions", body)),
  getMySubscriptions: async () => unwrap(await api.get("/amc/subscriptions"))?.subscriptions || [],
  getMySubscription: async (id) => unwrap(await api.get(`/amc/subscriptions/${id}`))?.subscription,
  getSubscriptionPayment: async (id) => unwrap(await api.post(`/amc/subscriptions/${id}/payment`)),
  verifySubscriptionPayment: async (id, body) => unwrap(await api.post(`/amc/subscriptions/${id}/verify-payment`, body))?.subscription,

  getPlanExtras: async (id) => unwrap(await api.get(`/amc/subscriptions/${id}/visits`)),
  getDuePayment: async (id, dueId) => unwrap(await api.post(`/amc/subscriptions/${id}/dues/${dueId}/payment`)),
  verifyDuePayment: async (id, dueId, body) => unwrap(await api.post(`/amc/subscriptions/${id}/dues/${dueId}/verify-payment`, body)),

  getPlanCheckout: async (id, type, pin = {}) =>
    unwrap(await api.get(`/amc/plans/${id}/checkout`, { params: { type, ...pinParams(pin) } }))?.plan,
  bookPlan: async (id, body) => unwrap(await api.post(`/amc/plans/${id}/book`, body)),
  acceptQuote: async (id) => unwrap(await api.post(`/amc/subscriptions/${id}/quote/accept`)),
  declineQuote: async (id) => unwrap(await api.post(`/amc/subscriptions/${id}/quote/decline`)),

  // Legacy package catalogue (/amc/book/:packageId).
  getPackages: async () => unwrap(await api.get("/amc/packages"))?.packages || [],
  createPackageRequest: async (body) => unwrap(await api.post("/amc/package-requests", body)),
  getPackageRequestPayment: async (id) => unwrap(await api.post(`/amc/package-requests/${id}/payment`)),
  verifyPackageRequestPayment: async (id, body) => unwrap(await api.post(`/amc/package-requests/${id}/verify-payment`, body))?.request,
};

export default amcApi;

/** "12 months" -> "1 year"; anything else stays in months. */
export const durationLabel = (months) => {
  const m = Number(months);
  if (!Number.isFinite(m) || m < 1) return "";
  if (m % 12 === 0) return `${m / 12} year${m === 12 ? "" : "s"}`;
  return `${m} month${m === 1 ? "" : "s"}`;
};

const TIER_LABEL = { silver: "Silver", gold: "Gold", diamond: "Diamond", platinum: "Platinum" };
export const tierLabel = (tier) => TIER_LABEL[tier] || "Plan";

export const AMC_CONTENT_FALLBACK = {
  homeSubtitle: "Yearly cover for your home, office and devices",
  bannerImage: "",
  bannerLink: "",
  stepsTitle: "How it works",
  steps: [
    { title: "Pick a service", text: "Choose what you want covered — RO, AC, laptop." },
    { title: "Choose a plan", text: "Silver, Gold or Diamond. Each includes a set number of visits." },
    { title: "We assign a technician", text: "A verified technician is put on your cover." },
    { title: "Visits are scheduled", text: "Spread across your plan, with a reminder before each one." },
  ],
  serviceFooterNote:
    "Every plan is served by a verified technician. Visits are scheduled across your plan period and you are reminded before each one.",
};
