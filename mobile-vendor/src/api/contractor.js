// Construction contractor API. Mirrors Frontend/src/modules/construction/contractor/services/
// contractorApi.js: /construction/contractor/* plus the AMC contractor routes. Responses are
// {success, data}; `unwrap` hands back `data`.
import { api } from "./client";

const BASE = "/construction/contractor";
const unwrap = (res) => res?.data ?? res;

const c = {
  // Auth & availability
  requestOtp: async (phone) => unwrap(await api.post(`${BASE}/auth/request-otp`, { phone }, { skipAuthRefresh: true })),
  verifyOtp: async (body) => unwrap(await api.post(`${BASE}/auth/verify-otp`, body, { skipAuthRefresh: true })),
  getMe: async () => unwrap(await api.get(`${BASE}/auth/me`))?.contractor,
  setAvailability: async (body) => unwrap(await api.patch(`${BASE}/availability`, body))?.contractor,

  // Registration
  getDraft: async () => unwrap(await api.get(`${BASE}/onboarding/draft`)),
  saveDraft: async (patch) => unwrap(await api.patch(`${BASE}/onboarding/draft`, patch)),
  submit: async (body) => unwrap(await api.post(`${BASE}/onboarding/submit`, body)),

  // Own documents & profile
  updateProfile: async (body) => unwrap(await api.patch(`${BASE}/profile`, body))?.contractor,
  listDocuments: async () => unwrap(await api.get(`${BASE}/documents`))?.documents || [],
  addDocument: async (body) => unwrap(await api.post(`${BASE}/documents`, body))?.document,
  deleteDocument: async (id) => unwrap(await api.delete(`${BASE}/documents/${id}`)),
  listPortfolio: async () => unwrap(await api.get(`${BASE}/portfolio`))?.portfolio || [],
  addPortfolio: async (body) => unwrap(await api.post(`${BASE}/portfolio`, body))?.entry,
  deletePortfolio: async (id) => unwrap(await api.delete(`${BASE}/portfolio/${id}`)),

  // Package site-visit requests
  listPackageRequests: async (params = {}) => {
    const d = unwrap(await api.get(`${BASE}/package-requests`, { params }));
    return { rows: d?.data || [], meta: d?.meta || { total: 0 } };
  },
  getPackageRequest: async (id) => unwrap(await api.get(`${BASE}/package-requests/${id}`))?.request,
  acceptPackageRequest: async (id) => unwrap(await api.post(`${BASE}/package-requests/${id}/accept`))?.request,
  declinePackageRequest: async (id, body = {}) => unwrap(await api.post(`${BASE}/package-requests/${id}/decline`, body)),
  startJourney: async (id, location) => unwrap(await api.post(`${BASE}/package-requests/${id}/start-journey`, { location }))?.request,
  confirmArrival: async (id, otp, location) => unwrap(await api.post(`${BASE}/package-requests/${id}/verify-otp`, { otp, location }))?.request,
  saveVisitReport: async (id, report, submit = false) => unwrap(await api.put(`${BASE}/package-requests/${id}/report`, { report, submit }))?.request,
  confirmPackageContract: async (id) => unwrap(await api.post(`${BASE}/package-requests/${id}/contract/confirm`))?.request,
  declinePackageContract: async (id, note = "") => unwrap(await api.post(`${BASE}/package-requests/${id}/contract/decline`, { note }))?.request,
  listPackageVisits: async () => unwrap(await api.get(`${BASE}/package-visits`))?.visits || [],
  getAmcQuote: async (id) => unwrap(await api.get(`/amc/contractor/package-requests/${id}/quote`)),
  saveAmcQuote: async (id, body) => unwrap(await api.put(`/amc/contractor/package-requests/${id}/quote`, body)),

  // Projects & stages
  listProjects: async (params = {}) => {
    const d = unwrap(await api.get(`${BASE}/projects`, { params }));
    return Array.isArray(d) ? d : d?.data || d?.rows || [];
  },
  getProject: async (id) => unwrap(await api.get(`${BASE}/projects/${id}`)),
  updateStageProgress: async (stageId, body) => unwrap(await api.patch(`${BASE}/stages/${stageId}/progress`, body))?.stage,
  submitStage: async (stageId, body) => unwrap(await api.post(`${BASE}/stages/${stageId}/submit`, body)),
  listMessages: async (projectId, params = {}) => unwrap(await api.get(`${BASE}/projects/${projectId}/messages`, { params })),
  sendMessage: async (projectId, body) => unwrap(await api.post(`${BASE}/projects/${projectId}/messages`, body))?.message,
  markMessagesRead: async (projectId) => unwrap(await api.post(`${BASE}/projects/${projectId}/messages/read`)),

  // AMC visits & membership jobs
  listAmcVisits: async (params = {}) => {
    const d = unwrap(await api.get("/amc/contractor/visits", { params }));
    return { visits: d?.visits || [], summary: d?.summary || null };
  },
  startAmcVisit: async (id, otp) => unwrap(await api.post(`/amc/contractor/visits/${id}/start`, { otp })),
  saveAmcVisitProgress: async (id, body) => unwrap(await api.patch(`/amc/contractor/visits/${id}/progress`, body)),
  completeAmcVisit: async (id, body = {}) => unwrap(await api.post(`/amc/contractor/visits/${id}/complete`, body))?.visit,
  getMembershipJobs: async () => unwrap(await api.get("/amc/contractor/membership/jobs")),
  acceptMembershipOffer: async (id, offerId) => unwrap(await api.post(`/amc/contractor/membership/offers/${id}/${offerId}/accept`)),
  rejectMembershipOffer: async (id, offerId) => unwrap(await api.post(`/amc/contractor/membership/offers/${id}/${offerId}/reject`)),
  addMembershipVisitPhoto: async (id, kind, asset) => {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", { uri: asset.uri, name: asset.fileName || `${kind}.jpg`, type: asset.mimeType || "image/jpeg" });
    return unwrap(await api.post(`/amc/contractor/membership/visits/${id}/photos`, form));
  },
  startMembershipVisit: async (id, otp) => unwrap(await api.post(`/amc/contractor/membership/visits/${id}/start`, { otp })),
  getVisitAddons: async (id) => unwrap(await api.get(`/amc/contractor/membership/visits/${id}/addons`)),
  completeMembershipVisit: async (id, note, addons = [], needsOffice = false) =>
    unwrap(await api.post(`/amc/contractor/membership/visits/${id}/complete`, { note, addons, needsOffice })),
  requestZoneChange: async (zoneId, reason) => unwrap(await api.post("/amc/contractor/membership/zone-request", { zoneId, reason })),
  listCashRequests: async () => unwrap(await api.get("/amc/contractor/cash-requests"))?.requests || [],
  confirmCash: async (id, otp) => unwrap(await api.post(`/amc/contractor/cash-requests/${id}/confirm`, { otp })),

  // Money, score, notifications
  getEarnings: async () => unwrap(await api.get(`${BASE}/earnings`)),
  getMyScore: async () => unwrap(await api.get(`${BASE}/score`))?.score,
  getNotifications: async () => unwrap(await api.get(`${BASE}/notifications`)),
  markNotificationsRead: async (id) => unwrap(await api.post(`${BASE}/notifications/read`, id ? { id } : {})),
  clearNotifications: async () => unwrap(await api.delete(`${BASE}/notifications`)),
};

export default c;
