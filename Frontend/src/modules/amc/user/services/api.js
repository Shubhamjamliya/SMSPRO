import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/**
 * Customer-facing AMC API. Plans come from the AMC catalogue; booking, payment and
 * following the site visit run on the shared Construction booking engine, exposed here
 * under /amc so the AMC kill-switch governs them. The method names for the visit
 * and quotation calls match `constructionApi`, which lets the shared pages run on either.
 */
const amcApi = {
  // ---------- The catalogue: Category -> Service -> Plan ----------
  /** Categories for the AMC home screen: Home AMC, Onsite AMC, IT AMC. */
  getCategories: async () => unwrap(await axiosInstance.get('/amc/categories'))?.categories || [],
  /** One category and the services inside it. Takes a slug or an id. */
  getCategory: async (slug) => unwrap(await axiosInstance.get(`/amc/categories/${slug}`)),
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
