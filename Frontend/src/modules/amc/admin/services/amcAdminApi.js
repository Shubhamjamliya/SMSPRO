import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

const BASE = '/amc/admin';

/**
 * AMC admin API. The catalogue (services and plans) is AMC's own. Requests and
 * quotations run on the shared booking engine, and the methods for them keep the
 * names `constructionAdminApi` uses so the same request and quotation screens can
 * be driven by either — they are handed this object as their `api`.
 */
const amcAdminApi = {
  // ---------- Catalogue: categories ----------
  getCategories: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/categories`, { params }))?.categories || [],
  getCategory: async (id) => unwrap(await axiosInstance.get(`${BASE}/categories/${id}`))?.category,
  createCategory: async (body) => unwrap(await axiosInstance.post(`${BASE}/categories`, body))?.category,
  updateCategory: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/categories/${id}`, body))?.category,
  setCategoryStatus: async (id, status) =>
    unwrap(await axiosInstance.patch(`${BASE}/categories/${id}/status`, { status }))?.category,
  deleteCategory: async (id) => unwrap(await axiosInstance.delete(`${BASE}/categories/${id}`)),

  // ---------- Catalogue: services inside a category ----------
  getSubcategories: async (params = {}) =>
    unwrap(await axiosInstance.get(`${BASE}/subcategories`, { params }))?.subcategories || [],
  getSubcategory: async (id) => unwrap(await axiosInstance.get(`${BASE}/subcategories/${id}`))?.subcategory,
  createSubcategory: async (body) => unwrap(await axiosInstance.post(`${BASE}/subcategories`, body))?.subcategory,
  updateSubcategory: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/subcategories/${id}`, body))?.subcategory,
  setSubcategoryStatus: async (id, status) =>
    unwrap(await axiosInstance.patch(`${BASE}/subcategories/${id}/status`, { status }))?.subcategory,
  deleteSubcategory: async (id) => unwrap(await axiosInstance.delete(`${BASE}/subcategories/${id}`)),

  // ---------- Catalogue: the sellable plans ----------
  getPlans: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/plans`, { params }))?.plans || [],
  getPlan: async (id) => unwrap(await axiosInstance.get(`${BASE}/plans/${id}`))?.plan,
  createPlan: async (body) => unwrap(await axiosInstance.post(`${BASE}/plans`, body))?.plan,
  updatePlan: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/plans/${id}`, body))?.plan,
  setPlanStatus: async (id, status) =>
    unwrap(await axiosInstance.patch(`${BASE}/plans/${id}/status`, { status }))?.plan,
  deletePlan: async (id) => unwrap(await axiosInstance.delete(`${BASE}/plans/${id}`)),

  // ---------- Services ----------
  getServices: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/services`, { params }))?.services || [],
  createService: async (body) => unwrap(await axiosInstance.post(`${BASE}/services`, body))?.service,
  updateService: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/services/${id}`, body))?.service,
  deleteService: async (id) => unwrap(await axiosInstance.delete(`${BASE}/services/${id}`)),

  // ---------- Plans ----------
  getPackages: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/packages`, { params }))?.packages || [],
  createPackage: async (body) => unwrap(await axiosInstance.post(`${BASE}/packages`, body))?.package,
  updatePackage: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/packages/${id}`, body))?.package,
  deletePackage: async (id) => unwrap(await axiosInstance.delete(`${BASE}/packages/${id}`)),

  // ---------- Requests and quotations (same shapes as constructionAdminApi) ----------
  getPackageRequests: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/requests`, { params }));
    return {
      rows: data?.data || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },
  updatePackageRequestStatus: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/requests/${id}/status`, body))?.request,
  redispatchPackageRequest: async (id) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/redispatch`)),
  sendPackageContract: async (id, body) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/contract`, body))?.request,
  getAssignableContractors: async (id) =>
    unwrap(await axiosInstance.get(`${BASE}/requests/${id}/contractors`))?.contractors || [],
  assignPackageRequest: async (id, contractorId) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/assign`, { contractorId }))?.request,
  refundPackageRequest: async (id, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/refund`, { reason }))?.request,

  // ---------- Room-wise quotation (priced from the rate card) ----------
  getQuote: async (id) => unwrap(await axiosInstance.get(`${BASE}/requests/${id}/quote`)),
  updateQuote: async (id, body) => unwrap(await axiosInstance.put(`${BASE}/requests/${id}/quote`, body)),
  cancelQuote: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/requests/${id}/quote/cancel`, body)),
  approveQuote: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/requests/${id}/quote/approve`, body)),

  // ---------- Contractors (the pool shared with Construction) and the dispatch radius ----------
  getContractors: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/contractors`, { params }));
    return {
      rows: data?.data || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
    };
  },
  getContractor: async (id) => unwrap(await axiosInstance.get(`${BASE}/contractors/${id}`)),
  setContractorLocation: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/contractors/${id}/location`, body))?.contractor,

  // ---------- Dashboard and settings ----------
  getDashboard: async () => unwrap(await axiosInstance.get(`${BASE}/dashboard`)),
  getSettings: async () => unwrap(await axiosInstance.get(`${BASE}/settings`)),
  saveSettings: async (body) => unwrap(await axiosInstance.put(`${BASE}/settings`, body)),

  // ---------- Maintenance visits ----------
  getVisits: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/visits`, { params }));
    return {
      rows: data?.rows || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },
  /** One row per contract: how far its visits have got. `filter`: active | overdue | completed | all. */
  getVisitContracts: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/visits/contracts`, { params }));
    return {
      rows: data?.rows || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },
  rescheduleVisit: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/visits/${id}/reschedule`, body))?.visit,
  completeVisit: async (id, body = {}) => unwrap(await axiosInstance.post(`${BASE}/visits/${id}/complete`, body))?.visit,
  cancelVisit: async (id) => unwrap(await axiosInstance.post(`${BASE}/visits/${id}/cancel`))?.visit,
};

export default amcAdminApi;
