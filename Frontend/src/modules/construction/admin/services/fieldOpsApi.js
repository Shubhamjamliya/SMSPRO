import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/**
 * Zones and professions, for whichever admin panel asks.
 *
 * The backend mounts one set of handlers under both /construction/admin and
 * /amc/admin, each behind that module's own permission key. This factory picks the
 * prefix so the same screens can be rendered in either panel and the caller's
 * permissions are the ones that apply.
 *
 *   const api = fieldOpsApi('amc');          // -> /amc/admin/zones
 *   const api = fieldOpsApi('construction'); // -> /construction/admin/zones
 */
export const fieldOpsApi = (moduleKey = 'construction') => {
  const BASE = `/${moduleKey === 'amc' ? 'amc' : 'construction'}/admin`;

  return {
    moduleKey,

    // ---------------- zones ----------------
    listZones: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/zones`, { params })),
    getZone: async (id) => unwrap(await axiosInstance.get(`${BASE}/zones/${id}`))?.zone,
    createZone: async (body) => unwrap(await axiosInstance.post(`${BASE}/zones`, body))?.zone,
    updateZone: async (id, body) => unwrap(await axiosInstance.put(`${BASE}/zones/${id}`, body))?.zone,
    deleteZone: async (id) => unwrap(await axiosInstance.delete(`${BASE}/zones/${id}`)),

    // ------------- professions -------------
    listProfessions: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/professions`, { params })),
    getProfession: async (id) => unwrap(await axiosInstance.get(`${BASE}/professions/${id}`))?.profession,
    createProfession: async (body) => unwrap(await axiosInstance.post(`${BASE}/professions`, body))?.profession,
    updateProfession: async (id, body) => unwrap(await axiosInstance.put(`${BASE}/professions/${id}`, body))?.profession,
    deleteProfession: async (id) => unwrap(await axiosInstance.delete(`${BASE}/professions/${id}`)),

    /** A contractor's professions and zones. */
    updateContractorCoverage: async (id, body) =>
      unwrap(await axiosInstance.put(`${BASE}/contractors/${id}/coverage`, body))?.contractor,

    /** Dry run: who would receive a booking for this category at this pin. */
    previewMatch: async (params) => unwrap(await axiosInstance.get(`${BASE}/match-preview`, { params })),

    /**
     * Both category lists, for the pickers. A zone or profession spans the two
     * modules, so the editor always needs both regardless of which panel it is in.
     */
    listAmcCategories: async () =>
      unwrap(await axiosInstance.get('/amc/admin/categories', { params: { limit: 200 } }))?.categories || [],
    /** Every AMC service, plan-only ones included: a profession is picked service by service. */
    listAmcServices: async () =>
      unwrap(await axiosInstance.get('/amc/admin/subcategories'))?.subcategories || [],
    listConstructionCategories: async () =>
      unwrap(await axiosInstance.get('/construction/admin/categories', { params: { limit: 200 } }))?.categories || [],
  };
};

export default fieldOpsApi;
