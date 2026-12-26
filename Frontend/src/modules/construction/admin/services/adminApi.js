import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

const BASE = '/construction/admin';

const constructionAdminApi = {
  // ---------- Categories (BRD A8) ----------
  getCategories: async (params = {}) => {
    const response = await axiosInstance.get(`${BASE}/categories`, { params });
    return unwrap(response)?.categories || [];
  },
  createCategory: async (body) => {
    const response = await axiosInstance.post(`${BASE}/categories`, body);
    return unwrap(response)?.category;
  },
  updateCategory: async (id, body) => {
    const response = await axiosInstance.patch(`${BASE}/categories/${id}`, body);
    return unwrap(response)?.category;
  },
  setCategoryStatus: async (id, status) => {
    const response = await axiosInstance.patch(`${BASE}/categories/${id}/status`, { status });
    return unwrap(response)?.category;
  },
  deleteCategory: async (id) => {
    const response = await axiosInstance.delete(`${BASE}/categories/${id}`);
    return unwrap(response);
  },

  // ---------- Services (BRD A8) ----------
  getServices: async (params = {}) => {
    const response = await axiosInstance.get(`${BASE}/services`, { params });
    return unwrap(response)?.services || [];
  },
  getService: async (id) => {
    const response = await axiosInstance.get(`${BASE}/services/${id}`);
    return unwrap(response)?.service;
  },
  createService: async (body) => {
    const response = await axiosInstance.post(`${BASE}/services`, body);
    return unwrap(response)?.service;
  },
  updateService: async (id, body) => {
    const response = await axiosInstance.patch(`${BASE}/services/${id}`, body);
    return unwrap(response)?.service;
  },
  setServiceStatus: async (id, status) => {
    const response = await axiosInstance.patch(`${BASE}/services/${id}/status`, { status });
    return unwrap(response)?.service;
  },
  deleteService: async (id) => {
    const response = await axiosInstance.delete(`${BASE}/services/${id}`);
    return unwrap(response);
  },

  // ---------- Residential / Commercial packages ----------
  getPackages: async (params = {}) => {
    const response = await axiosInstance.get(`${BASE}/packages`, { params });
    return unwrap(response)?.packages || [];
  },
  createPackage: async (body) => {
    const response = await axiosInstance.post(`${BASE}/packages`, body);
    return unwrap(response)?.package;
  },
  updatePackage: async (id, body) => {
    const response = await axiosInstance.patch(`${BASE}/packages/${id}`, body);
    return unwrap(response)?.package;
  },
  setPackageStatus: async (id, status) => {
    const response = await axiosInstance.patch(`${BASE}/packages/${id}/status`, { status });
    return unwrap(response)?.package;
  },
  deletePackage: async (id) => {
    const response = await axiosInstance.delete(`${BASE}/packages/${id}`);
    return unwrap(response);
  },
  /** Loads the original packages into an empty segment. Refused if any exist. */
  loadDefaultPackages: async (segment) => {
    const response = await axiosInstance.post(`${BASE}/packages/seed-defaults`, { segment });
    return unwrap(response)?.packages || [];
  },

  /** Construction and AMC bookings in one list. */
  getAllBookings: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/all-bookings`, { params }));
    return {
      rows: data?.rows || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },

  getBooking: async (kind, id) =>
    unwrap(await axiosInstance.get(`${BASE}/all-bookings/${kind}/${id}`))?.booking,

  cancelBooking: async (kind, id, body) =>
    unwrap(await axiosInstance.post(`${BASE}/all-bookings/${kind}/${id}/cancel`, body)),

  // ---------- Package requests (customers selecting a package) ----------
  getPackageRequests: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/package-requests`, { params }));
    return {
      rows: data?.data || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },
  getPackageRequest: async (id) =>
    unwrap(await axiosInstance.get(`${BASE}/package-requests/${id}`))?.request,
  getPackageRequestTimeline: async (id) =>
    unwrap(await axiosInstance.get(`${BASE}/package-requests/${id}/timeline`)),
  updatePackageRequestStatus: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/package-requests/${id}/status`, body))?.request,
  /** Offer a paid request to the next batch of contractors — for when nobody took it. */
  redispatchPackageRequest: async (id) =>
    unwrap(await axiosInstance.post(`${BASE}/package-requests/${id}/redispatch`)),
  /** After the site visit report: send the customer a price and terms to accept. */
  sendPackageContract: async (id, body) =>
    unwrap(await axiosInstance.post(`${BASE}/package-requests/${id}/contract`, body))?.request,
  /** Contractors the office can give a request to — those covering the area come first. */
  getAssignableContractors: async (id) =>
    unwrap(await axiosInstance.get(`${BASE}/package-requests/${id}/contractors`))?.contractors || [],
  /** Put a specific contractor on a paid request (commercial, or a residential one nobody accepted). */
  assignPackageRequest: async (id, contractorId) =>
    unwrap(await axiosInstance.post(`${BASE}/package-requests/${id}/assign`, { contractorId }))?.request,
  /** The office has called a customer whose contractor missed their video calls: clear the flag. */
  resolveVideoSupport: async (id) =>
    unwrap(await axiosInstance.post(`${BASE}/package-requests/${id}/video-support/resolve`))?.request,
  /** Give the visiting fee back as a wallet credit. Needs the payments permission. */
  refundPackageRequest: async (id, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/package-requests/${id}/refund`, { reason }))?.request,

  // ---------- Home screen banners ----------
  getBanners: async (params = {}) => {
    const response = await axiosInstance.get(`${BASE}/banners`, { params });
    return unwrap(response)?.banners || [];
  },
  createBanner: async (body) =>
    unwrap(await axiosInstance.post(`${BASE}/banners`, body))?.banner,
  updateBanner: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/banners/${id}`, body))?.banner,
  setBannerStatus: async (id, status) =>
    unwrap(await axiosInstance.patch(`${BASE}/banners/${id}/status`, { status }))?.banner,
  deleteBanner: async (id) => unwrap(await axiosInstance.delete(`${BASE}/banners/${id}`)),

  // ---------- Budget Friendly services (their own collection) ----------
  getBudgetServices: async (params = {}) => {
    const response = await axiosInstance.get(`${BASE}/budget-services`, { params });
    return unwrap(response)?.services || [];
  },
  createBudgetService: async (body) =>
    unwrap(await axiosInstance.post(`${BASE}/budget-services`, body))?.service,
  updateBudgetService: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/budget-services/${id}`, body))?.service,
  deleteBudgetService: async (id) =>
    unwrap(await axiosInstance.delete(`${BASE}/budget-services/${id}`)),

  // ---------- Materials ----------
  /** Returns the rows plus the categories already in use, for the form's suggestions. */
  getMaterials: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/materials`, { params }));
    return { materials: data?.materials || [], categories: data?.categories || [] };
  },
  createMaterial: async (body) =>
    unwrap(await axiosInstance.post(`${BASE}/materials`, body))?.material,
  updateMaterial: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/materials/${id}`, body))?.material,
  deleteMaterial: async (id) => unwrap(await axiosInstance.delete(`${BASE}/materials/${id}`)),

  // ---------- Brands of materials ----------
  /** `{ status: 'active' }` for the ones that can be picked. Each row carries how many materials use it. */
  getBrands: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/brands`, { params }))?.brands || [],
  createBrand: async (body) => unwrap(await axiosInstance.post(`${BASE}/brands`, body))?.brand,
  updateBrand: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/brands/${id}`, body))?.brand,
  deleteBrand: async (id) => unwrap(await axiosInstance.delete(`${BASE}/brands/${id}`)),

  // ---------- Material suppliers and the company's orders to them ----------
  getSuppliers: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/suppliers`, { params }))?.suppliers || [],
  /** `status`: "waiting" to be checked, or "approved". Answers { on, prices }. */
  getSupplierWithdrawals: async (status) => unwrap(await axiosInstance.get(`${BASE}/supplier-withdrawals`, { params: { status } })),
  checkWithdrawalBank: async (id, bankKey) => unwrap(await axiosInstance.post(`${BASE}/supplier-withdrawals/${id}/check-bank`, { bankKey })),
  approveWithdrawal: async (id) => unwrap(await axiosInstance.post(`${BASE}/supplier-withdrawals/${id}/approve`)),
  payWithdrawal: async (id, reference) => unwrap(await axiosInstance.post(`${BASE}/supplier-withdrawals/${id}/paid`, { reference })),
  rejectWithdrawal: async (id, reason) => unwrap(await axiosInstance.post(`${BASE}/supplier-withdrawals/${id}/reject`, { reason })),
  resolveDeliveryComplaint: async (orderId, body) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${orderId}/complaint`, body)),
  getSupplierPrices: async (status) => unwrap(await axiosInstance.get(`${BASE}/supplier-prices`, { params: { status } })),
  decideSupplierPrices: async (body) => unwrap(await axiosInstance.post(`${BASE}/supplier-prices/decide`, body)),
  stopSupplierPrice: async (id, reason) => unwrap(await axiosInstance.post(`${BASE}/supplier-prices/${id}/stop`, { reason })),
  createSupplier: async (body) => unwrap(await axiosInstance.post(`${BASE}/suppliers`, body))?.supplier,
  updateSupplier: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/suppliers/${id}`, body))?.supplier,
  deleteSupplier: async (id) => unwrap(await axiosInstance.delete(`${BASE}/suppliers/${id}`)),
  /** `source` is "projects" or "material-requests". */
  getSupplyBoard: async (source, id) => unwrap(await axiosInstance.get(`${BASE}/supply/${source}/${id}`)),
  getSupplierChoices: async (source, id) => unwrap(await axiosInstance.get(`${BASE}/supply/${source}/${id}/suppliers`))?.suppliers || [],
  createSupplierOrder: async (source, id, body) => unwrap(await axiosInstance.post(`${BASE}/supply/${source}/${id}/orders`, body))?.order,
  /** The order with its ready-written WhatsApp message. */
  getSupplierOrder: async (id) => unwrap(await axiosInstance.get(`${BASE}/supplier-orders/${id}`)),
  updateSupplierOrder: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/supplier-orders/${id}`, body))?.order,
  downloadSupplierOrderPdf: async (id) =>
    (await axiosInstance.get(`${BASE}/supplier-orders/${id}/order.pdf`, { responseType: 'blob' })).data,
  sendSupplierOrder: async (id) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/send`))?.order,
  confirmSupplierOrder: async (id) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/confirm`))?.order,
  dispatchSupplierOrder: async (id, note) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/dispatch`, { note }))?.order,
  receiveSupplierOrder: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/receive`, body))?.order,
  /** `status` is "rejected" (the supplier said no) or "cancelled" (the office stopped it). */
  stopSupplierOrder: async (id, status, reason) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/stop`, { status, reason }))?.order,
  addSupplierPayment: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/payments`, body))?.order,
  addSupplierBill: async (id, url) => unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/bills`, { url }))?.order,
  voidSupplierPayment: async (id, paymentId, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/supplier-orders/${id}/payments/${paymentId}/void`, { reason }))?.order,
  /** Supplier orders still open, and the value of material already on site, for the cancel dialog. */
  getCancellationMaterial: async (projectId) => unwrap(await axiosInstance.get(`${BASE}/projects/${projectId}/cancellation-material`)),

  // ---------- Quotation rate card and builder ----------
  getQuoteItems: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/quotation/items`, { params }));
    return { items: data?.items || [], groups: data?.groups || [] };
  },
  createQuoteItem: async (body) =>
    unwrap(await axiosInstance.post(`${BASE}/quotation/items`, body))?.item,
  /** `{ created, updated, unchanged }`. All rows are checked first, so a bad list changes nothing. */
  /** `{ saved, kept }`. Always arrives unchecked; a recipe already checked is kept. */
  importRecipes: async (rows) => unwrap(await axiosInstance.post(`${BASE}/quotation/items/recipes`, { rows })),
  importRateList: async (rows) => unwrap(await axiosInstance.post(`${BASE}/quotation/items/import`, { rows })),
  updateQuoteItem: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/quotation/items/${id}`, body))?.item,
  deleteQuoteItem: async (id) => unwrap(await axiosInstance.delete(`${BASE}/quotation/items/${id}`)),
  /** The quotation as a PDF (a Blob). */
  downloadQuotationPdf: async (id) =>
    (await axiosInstance.get(`${BASE}/package-requests/${id}/quotation.pdf`, { responseType: 'blob' })).data,
  /** The rate card for one kind of project plus the admin's defaults (GST, stages, terms…). */
  getQuotationConfig: async (segment = '', requestId = '') => {
    const data = unwrap(await axiosInstance.get(`${BASE}/quotation/config`, { params: { segment, requestId } }));
    return { items: data?.items || [], defaults: data?.defaults || {}, supply: data?.supply };
  },

  // ---------- Material quote requests ----------
  getMaterialRequests: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/material-requests`, { params }));
    return {
      rows: data?.data || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },
  updateMaterialRequestNote: async (id, adminNote) =>
    unwrap(await axiosInstance.patch(`${BASE}/material-requests/${id}/note`, { adminNote }))?.request,
  sendMaterialQuotation: async (id, body) =>
    unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/quotation`, body))?.request,
  /** Suppliers' prices for a booking, best first for each item. */
  getSourcing: async (id) => unwrap(await axiosInstance.get(`${BASE}/material-requests/${id}/sourcing`)),
  offerBookingAgain: async (id) => unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/offer-again`)),
  askSuppliers: async (id) => unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/sourcing/ask`)),
  replyForSupplier: async (enquiryId, body) => unwrap(await axiosInstance.post(`${BASE}/supplier-enquiries/${enquiryId}/reply`, body)),
  addBookingPayment: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/payments`, body))?.request,
  voidBookingPayment: async (id, paymentId, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/payments/${paymentId}/void`, { reason }))?.request,
  dispatchMaterialRequest: async (id, trackingNote = '') =>
    unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/dispatch`, { trackingNote }))?.request,
  deliverMaterialRequest: async (id, trackingNote = '') =>
    unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/deliver`, { trackingNote }))?.request,
  cancelMaterialRequest: async (id, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/material-requests/${id}/cancel`, { reason }))?.request,

  // ---------- Contractors (BRD A2, A3 · Rule 6) ----------
  getContractorStats: async () => {
    const response = await axiosInstance.get(`${BASE}/contractors/stats`);
    return unwrap(response)?.stats;
  },
  getContractors: async (params = {}) => {
    const response = await axiosInstance.get(`${BASE}/contractors`, { params });
    const data = unwrap(response);
    return { rows: data?.data || [], meta: data?.meta || { total: 0, page: 1, totalPages: 1 } };
  },
  /** The full PAN, Aadhaar or account number. Every call is recorded against the admin who made it. */
  revealContractorField: async (id, field) =>
    unwrap(await axiosInstance.post(`${BASE}/contractors/${id}/reveal`, { field })),
  /** A contractor's wallet balance and latest entries. */
  getContractorWallet: async (id) => unwrap(await axiosInstance.get(`${BASE}/contractors/${id}/wallet`)),
  /** Credit or debit a contractor's wallet by hand. `body`: { direction: 'credit' | 'debit', amount, reason }. Recorded. */
  adjustContractorWallet: async (id, body) =>
    unwrap(await axiosInstance.post(`${BASE}/contractors/${id}/wallet/adjust`, body)),
  getContractor: async (id) => {
    const response = await axiosInstance.get(`${BASE}/contractors/${id}`);
    return unwrap(response);
  },
  approveContractor: async (id) => {
    const response = await axiosInstance.patch(`${BASE}/contractors/${id}/approve`);
    return unwrap(response)?.contractor;
  },
  rejectContractor: async (id, reason) => {
    const response = await axiosInstance.patch(`${BASE}/contractors/${id}/reject`, { reason });
    return unwrap(response)?.contractor;
  },
  suspendContractor: async (id, reason) => {
    const response = await axiosInstance.patch(`${BASE}/contractors/${id}/suspend`, { reason });
    return unwrap(response)?.contractor;
  },
  activateContractor: async (id) => {
    const response = await axiosInstance.patch(`${BASE}/contractors/${id}/activate`);
    return unwrap(response)?.contractor;
  },
  verifyDocument: async (documentId) => {
    const response = await axiosInstance.patch(`${BASE}/contractors/documents/${documentId}/verify`);
    return unwrap(response)?.document;
  },
  rejectDocument: async (documentId, reason) => {
    const response = await axiosInstance.patch(`${BASE}/contractors/documents/${documentId}/reject`, { reason });
    return unwrap(response)?.document;
  },

  // ---------- Projects and escrow (BRD A5, A6, A7) ----------
  getProjects: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/projects`, { params }));
    return { rows: data?.data || [], meta: data?.meta || { total: 0, page: 1, totalPages: 1 } };
  },
  getProjectCalls: async (projectId) => unwrap(await axiosInstance.get(`${BASE}/projects/${projectId}/video-calls`)),
  resolveProjectCalls: async (projectId) => unwrap(await axiosInstance.post(`${BASE}/projects/${projectId}/video-calls/resolve`)),
  getDailyBoard: async () => unwrap(await axiosInstance.get(`${BASE}/daily-updates`)),
  showDailyUpdate: async (updateId, shown) => unwrap(await axiosInstance.patch(`${BASE}/daily-updates/${updateId}`, { shown })),
  getDailyUpdates: async (projectId, params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/projects/${projectId}/daily-updates`, { params })),
  getProjectStats: async () =>
    unwrap(await axiosInstance.get(`${BASE}/projects/stats`))?.stats,
  getProject: async (id) => unwrap(await axiosInstance.get(`${BASE}/projects/${id}`)),

  /** BRD A6 — intervention. Hold works even when the module is switched off. */
  holdProject: async (id, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${id}/hold`, { reason }))?.project,
  resumeProject: async (id) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${id}/resume`))?.project,
  /** Returns every rupee still held to the customer. Not reversible. */
  cancelProject: async (id, reason, materialKept) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${id}/cancel`, { reason, materialKept }))?.project,

  /** The customer's payment plan: advance first, then the other installments. */
  setPaymentPlan: async (id, installments) =>
    unwrap(await axiosInstance.put(`${BASE}/projects/${id}/payment-plan`, { installments }))?.paymentSchedule,

  /** BRD A7 — supervisor approval when the customer has gone quiet (Q13). */
  approveStage: async (stageId, note) =>
    unwrap(await axiosInstance.post(`${BASE}/stages/${stageId}/approve`, { note })),

  /** Recompute the money cache from the escrow ledger; the ledger is the truth. */
  reconcileProject: async (id, repair = false) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${id}/reconcile`, { repair })),
  /** The single source of truth for this project's money — every online and cash movement. */
  getProjectLedger: async (id) =>
    unwrap(await axiosInstance.get(`${BASE}/projects/${id}/ledger`))?.entries || [],
  releaseRetention: async (id, force = false) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${id}/release-retention`, { force })),

  // ---------- Disputes (BRD Q15) ----------
  getDisputes: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/disputes`, { params }));
    return { rows: data?.data || [], meta: data?.meta || { total: 0, page: 1, totalPages: 1 } };
  },
  getDisputeStats: async () => unwrap(await axiosInstance.get(`${BASE}/disputes/stats`))?.stats,
  getDispute: async (disputeId) => unwrap(await axiosInstance.get(`${BASE}/disputes/${disputeId}`)),
  startDisputeReview: async (disputeId) =>
    unwrap(await axiosInstance.post(`${BASE}/disputes/${disputeId}/review`))?.dispute,
  commentOnDispute: async (disputeId, note) =>
    unwrap(await axiosInstance.post(`${BASE}/disputes/${disputeId}/comments`, { note }))?.dispute,
  withdrawDispute: async (disputeId, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/disputes/${disputeId}/withdraw`, { reason }))?.dispute,
  /** The only Phase 6 call that moves money. */
  resolveDispute: async (disputeId, body) =>
    unwrap(await axiosInstance.post(`${BASE}/disputes/${disputeId}/resolve`, body)),

  // ---------- Project documents and messages ----------
  getProjectDocuments: async (projectId, params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/projects/${projectId}/documents`, { params })),
  addProjectDocument: async (projectId, body) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${projectId}/documents`, body))?.document,
  getProjectMessages: async (projectId, params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/projects/${projectId}/messages`, { params })),
  sendProjectMessage: async (projectId, body) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${projectId}/messages`, body))?.message,

  // ---------- Trust score (BRD W18) ----------
  recalculateContractorScore: async (contractorId) =>
    unwrap(await axiosInstance.post(`${BASE}/contractors/${contractorId}/score/recalculate`))?.score,
  recalculateAllScores: async () =>
    unwrap(await axiosInstance.post(`${BASE}/scores/recalculate`)),

  // ---------- A1 — the operations dashboard ----------
  getSidebarCounts: async () => unwrap(await axiosInstance.get(`${BASE}/sidebar-counts`))?.counts || {},
  getDashboard: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/dashboard`, { params })),

  // ---------- A7 — payment control ----------
  getPaymentControl: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/payment-control`, { params })),
  listCashPayments: async () =>
    unwrap(await axiosInstance.get('/construction/admin/cash-payments'))?.requests || [],
  /** The office received the customer's cash — it now counts as held for the project. */
  approveCashPayment: async (requestId, receiptReference = '') =>
    unwrap(await axiosInstance.post(`/construction/admin/cash-payments/${requestId}/approve`, { receiptReference })),
  rejectCashPayment: async (requestId, reason) =>
    unwrap(await axiosInstance.post(`/construction/admin/cash-payments/${requestId}/reject`, { reason })),
  /** Record that the contractor was paid by hand for an approved stage. */
  releaseStagePayout: async (stageId, body) =>
    unwrap(await axiosInstance.post(`/construction/admin/stages/${stageId}/payout`, body)),

  // ---------- A9 — reports ----------
  getPeriodReport: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/reports/periods`, { params })),
  getContractorReport: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/reports/contractors`, { params })),
  getDelayReport: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/reports/delays`, { params })),

  // ---------- A10 — the permanent activity record ----------
  getActivity: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/activity`, { params })),
  getProjectActivity: async (projectId, params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/projects/${projectId}/activity`, { params })),

  // ---------- A6 — reassign the contractor ----------
  reassignContractor: async (projectId, contractorId, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/projects/${projectId}/reassign`, {
      contractorId, reason,
    })),

  // ---------- Contractor commission (per project type) ----------
  getCommissionRules: async () => unwrap(await axiosInstance.get(`${BASE}/commission-rules`)),
  setCommissionRules: async (body) => unwrap(await axiosInstance.put(`${BASE}/commission-rules`, body)),

  // ---------- Dev settings ----------
  getDevDataSummary: async () => unwrap(await axiosInstance.get(`${BASE}/dev/summary`)),
  clearAllData: async (confirm) => unwrap(await axiosInstance.post(`${BASE}/dev/clear-data`, { confirm })),

  // ---------- Module settings ----------
  getSettings: async () => {
    const response = await axiosInstance.get(`${BASE}/settings`);
    return unwrap(response)?.settings;
  },
  updateSettings: async (patch) => {
    const response = await axiosInstance.patch(`${BASE}/settings`, patch);
    return unwrap(response)?.settings;
  },
  /** Discount, commission and price-view rules: a separate route because they need the payments permission. */
  updateMaterialSupplyMoney: async (patch) =>
    unwrap(await axiosInstance.patch(`${BASE}/material-supply/money`, patch))?.materialSupply,
};

export default constructionAdminApi;
