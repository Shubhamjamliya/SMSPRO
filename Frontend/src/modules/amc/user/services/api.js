import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/**
 * The service pin, as query params.
 *
 * The app's location object uses `latitude`/`longitude`; the API takes `lat`/`lng`.
 * Omitted entirely when either is missing — sending `lat=NaN` would be read as a
 * real pin and could filter the catalogue down to nothing.
 */
const pinParams = ({ lat, lng, latitude, longitude } = {}) => {
  const a = Number(lat ?? latitude);
  const b = Number(lng ?? longitude);
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : {};
};

/**
 * Customer-facing AMC API. Plans come from the AMC catalogue; booking, payment and
 * following the site visit run on the shared Construction booking engine, exposed here
 * under /amc so the AMC kill-switch governs them. The method names for the visit
 * and quotation calls match `constructionApi`, which lets the shared pages run on either.
 */
const amcApi = {
  // ---------- The catalogue: Category -> Service -> Plan ----------
  /**
   * Categories for the AMC home screen: Home AMC, Onsite AMC, IT AMC.
   *
   * `pin` is the customer's service address. The server lists only what is sold in
   * the zone containing it; sending none returns the whole catalogue, which is the
   * right fallback before a location has been chosen.
   */
  getCategories: async (pin = {}) =>
    unwrap(await axiosInstance.get('/amc/categories', { params: pinParams(pin) }))?.categories || [],
  /** One category and the services inside it. Takes a slug or an id. */
  getCategory: async (slug, pin = {}) =>
    unwrap(await axiosInstance.get(`/amc/categories/${slug}`, { params: pinParams(pin) })),
  /** One service: what the cover includes, and every plan that can be bought. */
  getService: async (slug, params = {}) =>
    unwrap(await axiosInstance.get(`/amc/services/${slug}`, { params })),
  /** One plan, for the booking screen. */
  getPlan: async (id) => unwrap(await axiosInstance.get(`/amc/plans/${id}`))?.plan,

  /**
   * The wording around the catalogue — banner, trust badges, "how it works", footer note.
   * Admin-editable under AMC Settings; the server resolves saved text over its own defaults.
   */
  getContent: async () => unwrap(await axiosInstance.get('/amc/content'))?.content || null,

  // ---------- Membership plans: the Silver / Gold / Diamond boxes ----------
  /**
   * The boxes for the AMC home screen. Like the categories, narrowed on the server to
   * what is sold at the customer's service address when a pin is sent.
   */
  getMemberships: async (pin = {}) =>
    unwrap(await axiosInstance.get('/amc/memberships', { params: pinParams(pin) }))?.memberships || [],
  /** One box with every service inside it. */
  getMembership: async (id, pin = {}) =>
    unwrap(await axiosInstance.get(`/amc/memberships/${id}`, { params: pinParams(pin) }))?.membership,
  /** Start buying. Resolves to `{ subscription, razorpay }` — `razorpay` is the checkout to open. */
  purchaseMembership: async (body) => unwrap(await axiosInstance.post('/amc/subscriptions', body)),
  /** The customer's own purchases: running, expired and unpaid. */
  getMySubscriptions: async () => unwrap(await axiosInstance.get('/amc/subscriptions'))?.subscriptions || [],
  getMySubscription: async (id) => unwrap(await axiosInstance.get(`/amc/subscriptions/${id}`))?.subscription,
  /** Re-open checkout for a purchase that was started but not paid. */
  getSubscriptionPayment: async (id) => unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/payment`)),
  /** Drop a booking that has not been paid for yet. */
  cancelSubscription: async (id, reason = "") =>
    unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/cancel`, { reason }))?.subscription,
  verifySubscriptionPayment: async (id, body) =>
    unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/verify-payment`, body))?.subscription,

  /** Visits, technicians, balance and refunds of one bought plan. */
  getPlanExtras: async (id) => unwrap(await axiosInstance.get(`/amc/subscriptions/${id}/visits`)),
  getDuePayment: async (id, dueId) => unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/dues/${dueId}/payment`)),
  verifyDuePayment: async (id, dueId, body) =>
    unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/dues/${dueId}/verify-payment`, body)),

  // ---------- Booking one catalogue plan ----------
  getPlanCheckout: async (id, type, pin = {}) =>
    unwrap(await axiosInstance.get(`/amc/plans/${id}/checkout`, { params: { type, ...pinParams(pin) } }))?.plan,
  /** Resolves to `{ subscription, razorpay }`; `razorpay` is null for a free inspection. */
  bookPlan: async (id, body) => unwrap(await axiosInstance.post(`/amc/plans/${id}/book`, body)),
  acceptQuote: async (id) => unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/quote/accept`)),
  declineQuote: async (id) => unwrap(await axiosInstance.post(`/amc/subscriptions/${id}/quote/decline`)),

  /** Legacy catalogue — superseded by the categories above. */
  getPackages: async () => unwrap(await axiosInstance.get('/amc/packages'))?.packages || [],

  /** Book a plan. Resolves to `{ request, razorpay }` — `razorpay` is the visiting-fee checkout, or null for a free visit. */
  createPackageRequest: async (body) => unwrap(await axiosInstance.post('/amc/package-requests', body)),
  getPackageRequestPayment: async (id) =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/payment`)),
  verifyPackageRequestPayment: async (id, body) =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/verify-payment`, body))?.request,

  // ---------- Following a booking (same names as constructionApi) ----------
  listMySiteVisits: async () => unwrap(await axiosInstance.get('/amc/package-requests'))?.requests || [],
  getMySiteVisit: async (id) => unwrap(await axiosInstance.get(`/amc/package-requests/${id}`))?.request,
  regenerateVisitOtp: async (id) =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/visit-otp`))?.request,
  acceptSiteVisitContract: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/contract/accept`, { note }))?.request,
  declineSiteVisitContract: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/contract/decline`, { note }))?.request,
};

export default amcApi;
