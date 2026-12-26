import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/**
 * Customer-facing construction API.
 *
 * Every endpoint here requires a logged-in user — BRD Rule 5 makes construction a
 * protected service, so unlike Food or Home Services there is no anonymous
 * browsing of the catalogue at all.
 */
const constructionApi = {
  /**
   * Books a package. Sends WHICH package and the site details only — the server works
   * out the price, the estimate and the visiting fee. Resolves to `{ request, razorpay }`:
   * `razorpay` is the checkout to open when the plan has a visiting fee (the request is
   * held back until it is paid), and null when the visit is free.
   */
  createPackageRequest: async (body) =>
    unwrap(await axiosInstance.post('/construction/package-requests', body)),

  /** Re-open the checkout for a booking that was saved but not paid for. */
  getPackageRequestPayment: async (id) =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/payment`)),

  /** After Razorpay checkout: the server verifies the payment, then sends the request to contractors. */
  verifyPackageRequestPayment: async (id, body) =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/verify-payment`, body))?.request,

  // ---------- Following a booked site visit ----------
  listMySiteVisits: async () =>
    unwrap(await axiosInstance.get('/construction/package-requests'))?.requests || [],
  getMySiteVisit: async (id) =>
    unwrap(await axiosInstance.get(`/construction/package-requests/${id}`))?.request,
  /** The quotation as a PDF (a Blob). */
  downloadSiteVisitQuotation: async (id) =>
    (await axiosInstance.get(`/construction/package-requests/${id}/quotation.pdf`, { responseType: 'blob' })).data,
  /** A fresh visit OTP — for when it was lost or the contractor used up their attempts. */
  regenerateVisitOtp: async (id) =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/visit-otp`))?.request,
  // Video call to the contractor who is visiting the site.
  startVideoCall: async (id) =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/video-call`)),
  getVideoCall: async (id, callId) =>
    unwrap(await axiosInstance.get(`/construction/package-requests/${id}/video-call/${callId}`)),
  endVideoCall: async (id, callId) =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/video-call/${callId}/end`)),
  acceptSiteVisitContract: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/contract/accept`, { note }))?.request,
  declineSiteVisitContract: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/construction/package-requests/${id}/contract/decline`, { note }))?.request,

  /** Approved contractors who work in the given city/area, best match first. */
  getNearbyContractors: async ({ city = '', area = '', limit = 10 } = {}) => {
    const response = await axiosInstance.get('/construction/nearby-contractors', { params: { city, area, limit } });
    return unwrap(response)?.contractors || [];
  },

  /** Home screen banners that are live right now (the server applies the schedule). */
  getBanners: async () => {
    const response = await axiosInstance.get('/construction/banners');
    return unwrap(response)?.banners || [];
  },

  /** Budget Friendly offerings, active only — booked directly, the same as a package. */
  getBudgetServices: async () => {
    const response = await axiosInstance.get('/construction/budget-services');
    return unwrap(response)?.services || [];
  },

  /** Materials on sale, active ones only. Prices are list rates. */
  getMaterials: async () => {
    const response = await axiosInstance.get('/construction/materials');
    return unwrap(response)?.materials || [];
  },

  /**
   * Asks for a quote on a basket of materials. Only ids and quantities are
   * trusted — the server looks up names and prices itself.
   */
  /** { fixedPrice, total }: can this basket be booked at a fixed price for this address? */
  checkBasket: async (body) => unwrap(await axiosInstance.post('/construction/material-requests/check', body)),
  createMaterialRequest: async (body) =>
    unwrap(await axiosInstance.post('/construction/material-requests', body))?.request,

  // ---------- Following a material request ----------
  listMyMaterialRequests: async () =>
    unwrap(await axiosInstance.get('/construction/material-requests'))?.requests || [],
  getDeliveries: async (id) => unwrap(await axiosInstance.get(`/construction/material-requests/${id}/deliveries`))?.deliveries || [],
  newDeliveryCode: async (id, orderId) => unwrap(await axiosInstance.post(`/construction/material-requests/${id}/deliveries/${orderId}/code`))?.deliveries || [],
  complainAboutDelivery: async (id, orderId, text) => unwrap(await axiosInstance.post(`/construction/material-requests/${id}/deliveries/${orderId}/complaint`, { text }))?.deliveries || [],
  openMaterialPayment: async (id) => unwrap(await axiosInstance.post(`/construction/material-requests/${id}/pay`)),
  confirmMaterialPayment: async (id, body) => unwrap(await axiosInstance.post(`/construction/material-requests/${id}/pay/confirm`, body))?.request,
  getMyMaterialRequest: async (id) =>
    unwrap(await axiosInstance.get(`/construction/material-requests/${id}`))?.request,
  acceptMaterialQuotation: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/construction/material-requests/${id}/quotation/accept`, { note }))?.request,
  rejectMaterialQuotation: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/construction/material-requests/${id}/quotation/reject`, { note }))?.request,

  /** Admin-managed Residential / Commercial packages. Active ones only. */
  getPackages: async (segment) => {
    const response = await axiosInstance.get('/construction/packages', {
      params: segment ? { segment } : {},
    });
    return unwrap(response)?.packages || [];
  },

  /** The subset of module settings the customer app is allowed to see. */
  getSettings: async () => {
    const response = await axiosInstance.get('/construction/settings');
    return unwrap(response)?.settings;
  },

  // ---------- Projects and staged payment (BRD C14–C17, C21–C23) ----------
  listProjects: async (params = {}) => {
    const data = unwrap(await axiosInstance.get('/construction/projects', { params }));
    return { rows: data?.data || [], meta: data?.meta || { total: 0, page: 1, totalPages: 1 } };
  },
  getProject: async (id) => unwrap(await axiosInstance.get(`/construction/projects/${id}`)),
  /** The payment schedule: what is held, what is paid, what is still to come. */
  getProjectMoney: async (id) => unwrap(await axiosInstance.get(`/construction/projects/${id}/money`)),
  /** This week's progress: stages, photos, money and what is next. */
  getProjectWeekly: async (id) => unwrap(await axiosInstance.get(`/construction/projects/${id}/weekly`)),
  // Video calls on a running project.
  getCalls: async (id) => unwrap(await axiosInstance.get(`/construction/projects/${id}/video-calls`)),
  startCall: async (id, stageId) => unwrap(await axiosInstance.post(`/construction/projects/${id}/video-calls`, { stageId })),
  getCall: async (id, callId) => unwrap(await axiosInstance.get(`/construction/projects/${id}/video-calls/${callId}`)),
  endCall: async (id, callId) => unwrap(await axiosInstance.post(`/construction/projects/${id}/video-calls/${callId}/end`)),
  // The contractor's call, ringing on the customer's side.
  getIncomingCall: async () => unwrap(await axiosInstance.get('/construction/video-calls/incoming')),
  acceptCall: async (callId) => unwrap(await axiosInstance.post(`/construction/video-calls/${callId}/accept`)),
  declineCall: async (callId) => unwrap(await axiosInstance.post(`/construction/video-calls/${callId}/decline`)),
  finishCall: async (callId) => unwrap(await axiosInstance.post(`/construction/video-calls/${callId}/end`)),
  /** What the contractor sent from site, day by day: { updates, more }. */
  getDailyUpdates: async (id, params = {}) => unwrap(await axiosInstance.get(`/construction/projects/${id}/daily-updates`, { params })),
  /** Every payment on this project, online or cash — the same record the office sees. */
  getProjectLedger: async (id) =>
    unwrap(await axiosInstance.get(`/construction/projects/${id}/ledger`))?.entries || [],
  /** BRD C22 — money moves into escrow, not to the contractor. */
  fundProject: async (id, amount) =>
    unwrap(await axiosInstance.post(`/construction/projects/${id}/fund`, { amount })),
  /** "Pay Online" — get the Razorpay order to open checkout with. */
  createProjectFundOrder: async (id, amount) =>
    unwrap(await axiosInstance.post(`/construction/projects/${id}/fund/order`, { amount })),
  /** After Razorpay checkout: the server verifies the payment, then holds it for the project. */
  verifyProjectFundPayment: async (id, body) =>
    unwrap(await axiosInstance.post(`/construction/projects/${id}/fund/verify`, body)),
  requestCashPayment: async (id, body) =>
    unwrap(await axiosInstance.post(`/construction/projects/${id}/cash-fund`, body)),
  listCustomerCashRequests: async () =>
    unwrap(await axiosInstance.get('/construction/cash-requests'))?.requests || [],
  /** AMC cash: a fresh OTP to read out to the contractor. */
  /** The customer's AMC visits for one booking, with the OTP of a visit that is due. */
  listAmcCustomerVisits: async (requestId) =>
    unwrap(await axiosInstance.get('/amc/visits', { params: { requestId } }))?.visits || [],
  regenerateCashOtp: async (requestId) =>
    unwrap(await axiosInstance.post(`/amc/cash-requests/${requestId}/otp`)),
  cancelCashPayment: async (requestId) =>
    unwrap(await axiosInstance.post(`/construction/cash-requests/${requestId}/cancel`)),
  confirmHandover: async (id, body) =>
    unwrap(await axiosInstance.post(`/construction/projects/${id}/handover`, body)),

  listPendingApprovals: async () =>
    unwrap(await axiosInstance.get('/construction/projects/pending-approvals'))?.stages || [],
  getStage: async (stageId) => unwrap(await axiosInstance.get(`/construction/stages/${stageId}`)),
  /** BRD C17 — approving accepts the work; the office then pays the contractor. */
  approveStage: async (stageId, note = '') =>
    unwrap(await axiosInstance.post(`/construction/stages/${stageId}/approve`, { note })),
  rejectStage: async (stageId, reason) =>
    unwrap(await axiosInstance.post(`/construction/stages/${stageId}/reject`, { reason })),

  // ---------- Documents (BRD C19) ----------
  listProjectDocuments: async (projectId, params = {}) =>
    unwrap(await axiosInstance.get(`/construction/projects/${projectId}/documents`, { params })),
  addProjectDocument: async (projectId, body) =>
    unwrap(await axiosInstance.post(`/construction/projects/${projectId}/documents`, body))?.document,
  projectDocumentHistory: async (projectId, documentId) =>
    unwrap(await axiosInstance.get(`/construction/projects/${projectId}/documents/${documentId}/history`)),
  revokeProjectDocument: async (projectId, documentId, reason) =>
    unwrap(await axiosInstance.post(`/construction/projects/${projectId}/documents/${documentId}/revoke`, { reason }))?.document,
  documentReadiness: async (projectId) =>
    unwrap(await axiosInstance.get(`/construction/projects/${projectId}/documents/readiness`)),

  // ---------- Messages (BRD C20) ----------
  listMessages: async (projectId, params = {}) =>
    unwrap(await axiosInstance.get(`/construction/projects/${projectId}/messages`, { params })),
  sendMessage: async (projectId, body) =>
    unwrap(await axiosInstance.post(`/construction/projects/${projectId}/messages`, body))?.message,
  unreadMessages: async (projectId) =>
    unwrap(await axiosInstance.get(`/construction/projects/${projectId}/messages/unread`))?.unread || 0,
  markMessagesRead: async (projectId) =>
    unwrap(await axiosInstance.post(`/construction/projects/${projectId}/messages/read`)),
  retractMessage: async (projectId, messageId) =>
    unwrap(await axiosInstance.post(`/construction/projects/${projectId}/messages/${messageId}/retract`))?.message,

  // ---------- Disputes (BRD Q15) ----------
  listDisputes: async (projectId) =>
    unwrap(await axiosInstance.get(`/construction/projects/${projectId}/disputes`))?.disputes || [],
  raiseDispute: async (projectId, body) =>
    unwrap(await axiosInstance.post(`/construction/projects/${projectId}/disputes`, body))?.dispute,
  getDispute: async (disputeId) =>
    unwrap(await axiosInstance.get(`/construction/disputes/${disputeId}`)),
  commentOnDispute: async (disputeId, note) =>
    unwrap(await axiosInstance.post(`/construction/disputes/${disputeId}/comments`, { note }))?.dispute,
  withdrawDispute: async (disputeId, reason) =>
    unwrap(await axiosInstance.post(`/construction/disputes/${disputeId}/withdraw`, { reason }))?.dispute,

};

export default constructionApi;
