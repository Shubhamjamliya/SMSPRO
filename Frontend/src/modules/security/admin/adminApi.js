import axiosInstance from "@core/api/axios";

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

export const adminErrorMessage = (error, fallback = "Something went wrong") =>
  error?.response?.data?.message || error?.message || fallback;

/** Downloads a file the API streams (needs the admin login header) and saves it. */
const saveBlob = async (url, params, filename) => {
  const response = await axiosInstance.get(url, { params, responseType: "blob", timeout: 600000 });
  const href = URL.createObjectURL(response.data);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
};

/** QR Security admin API (admin / employee login; gated by `security::*` permissions). */
const securityAdminApi = {
  stats: async () => unwrap(await axiosInstance.get("/security/admin/stats")),
  tags: async (params) => unwrap(await axiosInstance.get("/security/admin/tags", { params })),
  setTagStatus: async (id, status) => unwrap(await axiosInstance.patch(`/security/admin/tags/${id}`, { status })),
  reviewTag: async (id, decision, note) => unwrap(await axiosInstance.patch(`/security/admin/tags/${id}/review`, { decision, note })),
  // Printed QR batches ("Create QR's")
  batches: async (params) => unwrap(await axiosInstance.get("/security/admin/qr-batches", { params })),
  createBatch: async (body) => unwrap(await axiosInstance.post("/security/admin/qr-batches", body)),
  batch: async (id) => unwrap(await axiosInstance.get(`/security/admin/qr-batches/${id}`)),
  downloadBatch: (id, format, filename) => saveBlob(`/security/admin/qr-batches/${id}/download`, { format }, filename),
  downloadBatchTag: (id, tagId, filename) => saveBlob(`/security/admin/qr-batches/${id}/tags/${tagId}/png`, {}, filename),
  deleteBatch: async (id) => unwrap(await axiosInstance.delete(`/security/admin/qr-batches/${id}`)),
  deleteBatchTag: async (id, tagId) => unwrap(await axiosInstance.delete(`/security/admin/qr-batches/${id}/tags/${tagId}`)),
  batchTagBlob: async (id, tagId) =>
    (await axiosInstance.get(`/security/admin/qr-batches/${id}/tags/${tagId}/png`, { responseType: "blob" })).data,
  // Schools & offices
  orgs: async (params) => unwrap(await axiosInstance.get("/security/admin/orgs", { params })),
  createOrg: async (body) => unwrap(await axiosInstance.post("/security/admin/orgs", body)),
  org: async (id) => unwrap(await axiosInstance.get(`/security/admin/orgs/${id}`)),
  updateOrg: async (id, body) => unwrap(await axiosInstance.patch(`/security/admin/orgs/${id}`, body)),
  orgMembers: async (id, params) => unwrap(await axiosInstance.get(`/security/admin/orgs/${id}/members`, { params })),
  createOrgMember: async (id, body) => unwrap(await axiosInstance.post(`/security/admin/orgs/${id}/members`, body)),
  updateOrgMember: async (id, memberId, body) => unwrap(await axiosInstance.patch(`/security/admin/orgs/${id}/members/${memberId}`, body)),
  importOrgMembers: async (id, rows) =>
    unwrap(await axiosInstance.post(`/security/admin/orgs/${id}/members/import`, { rows }, { timeout: 300000 })),
  issueOrgQrs: async (id, body) => unwrap(await axiosInstance.post(`/security/admin/orgs/${id}/qrs`, body, { timeout: 300000 })),
  reissueOrgQr: async (id, memberId) => unwrap(await axiosInstance.post(`/security/admin/orgs/${id}/members/${memberId}/reissue`)),
  downloadOrgCards: (id, params, filename) => saveBlob(`/security/admin/orgs/${id}/cards.pdf`, params, filename),
  uploadImage: async (file, folder = "security/orgs") => {
    const form = new FormData();
    form.append("file", file);
    form.append("folder", folder);
    return unwrap(await axiosInstance.post("/uploads/image", form))?.url;
  },
  // Personal QR requests
  registrations: async (params) => unwrap(await axiosInstance.get("/security/admin/registrations", { params })),
  reviewRegistration: async (id, decision, note) =>
    unwrap(await axiosInstance.patch(`/security/admin/registrations/${id}/review`, { decision, note })),
  // Scan monitoring
  scans: async (params) => unwrap(await axiosInstance.get("/security/admin/scans", { params })),
  scanMap: async (params) => unwrap(await axiosInstance.get("/security/admin/scans/map", { params })),
  alerts: async (params) => unwrap(await axiosInstance.get("/security/admin/alerts", { params })),
  abuse: async () => unwrap(await axiosInstance.get("/security/admin/abuse")),
  reasons: async () => unwrap(await axiosInstance.get("/security/admin/reasons"))?.reasons || [],
  createReason: async (body) => unwrap(await axiosInstance.post("/security/admin/reasons", body)),
  updateReason: async (id, body) => unwrap(await axiosInstance.patch(`/security/admin/reasons/${id}`, body)),
  deleteReason: async (id) => unwrap(await axiosInstance.delete(`/security/admin/reasons/${id}`)),
  settings: async () => unwrap(await axiosInstance.get("/security/admin/settings")),
  saveSettings: async (body) => unwrap(await axiosInstance.patch("/security/admin/settings", body)),
};

export default securityAdminApi;
