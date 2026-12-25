// Customer Construction API. Mirrors Frontend/src/modules/construction/user/services/api.js.
// Every endpoint needs a logged-in user (construction is a protected service).
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { API_BASE_URL } from "../config";
import api, { getAccessToken } from "./client";
import amcApi from "./amc";
import { postMultipart, toUploadFile } from "./upload";

const unwrap = (res) => res?.data ?? res;

const constructionApi = {
  createPackageRequest: async (body) => unwrap(await api.post("/construction/package-requests", body)),
  getPackageRequestPayment: async (id) => unwrap(await api.post(`/construction/package-requests/${id}/payment`)),
  verifyPackageRequestPayment: async (id, body) =>
    unwrap(await api.post(`/construction/package-requests/${id}/verify-payment`, body))?.request,

  listMySiteVisits: async () => unwrap(await api.get("/construction/package-requests"))?.requests || [],
  getMySiteVisit: async (id) => unwrap(await api.get(`/construction/package-requests/${id}`))?.request,
  regenerateVisitOtp: async (id) => unwrap(await api.post(`/construction/package-requests/${id}/visit-otp`))?.request,
  /** Downloads the quotation PDF (needs the login header) and opens the share sheet to save or send it. */
  downloadSiteVisitQuotation: async (id, filename) => {
    const target = new File(Paths.cache, filename);
    const download = () =>
      File.downloadFileAsync(`${API_BASE_URL}/construction/package-requests/${id}/quotation.pdf`, target, {
        headers: { Authorization: `Bearer ${getAccessToken()}` },
        idempotent: true,
      });
    let file;
    try {
      file = await download();
    } catch {
      // The login may have expired: an ordinary call renews it (or says what is wrong).
      await constructionApi.getMySiteVisit(id);
      file = await download();
    }
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: filename });
  },
  // Video call to the contractor who is visiting the site.
  startVideoCall: async (id) => unwrap(await api.post(`/construction/package-requests/${id}/video-call`)),
  getVideoCall: async (id, callId) => unwrap(await api.get(`/construction/package-requests/${id}/video-call/${callId}`)),
  endVideoCall: async (id, callId) => unwrap(await api.post(`/construction/package-requests/${id}/video-call/${callId}/end`)),
  acceptSiteVisitContract: async (id, note = "") =>
    unwrap(await api.post(`/construction/package-requests/${id}/contract/accept`, { note }))?.request,
  declineSiteVisitContract: async (id, note = "") =>
    unwrap(await api.post(`/construction/package-requests/${id}/contract/decline`, { note }))?.request,

  getBanners: async () => unwrap(await api.get("/construction/banners"))?.banners || [],
  getBudgetServices: async () => unwrap(await api.get("/construction/budget-services"))?.services || [],
  getMaterials: async () => unwrap(await api.get("/construction/materials"))?.materials || [],
  createMaterialRequest: async (body) => unwrap(await api.post("/construction/material-requests", body))?.request,
  listMyMaterialRequests: async () => unwrap(await api.get("/construction/material-requests"))?.requests || [],
  getMyMaterialRequest: async (id) => unwrap(await api.get(`/construction/material-requests/${id}`))?.request,
  acceptMaterialQuotation: async (id, note = "") =>
    unwrap(await api.post(`/construction/material-requests/${id}/quotation/accept`, { note }))?.request,
  rejectMaterialQuotation: async (id, note = "") =>
    unwrap(await api.post(`/construction/material-requests/${id}/quotation/reject`, { note }))?.request,

  getPackages: async (segment) =>
    unwrap(await api.get("/construction/packages", { params: segment ? { segment } : {} }))?.packages || [],
  getSettings: async () => unwrap(await api.get("/construction/settings"))?.settings,

  listProjects: async (params = {}) => {
    const data = unwrap(await api.get("/construction/projects", { params }));
    return { rows: data?.data || [], meta: data?.meta || { total: 0, page: 1, totalPages: 1 } };
  },
  getProject: async (id) => unwrap(await api.get(`/construction/projects/${id}`)),
  /** This week's progress: stages, photos, money and what is next. */
  getProjectWeekly: async (id) => unwrap(await api.get(`/construction/projects/${id}/weekly`)),
  createProjectFundOrder: async (id, amount) => unwrap(await api.post(`/construction/projects/${id}/fund/order`, { amount })),
  verifyProjectFundPayment: async (id, body) => unwrap(await api.post(`/construction/projects/${id}/fund/verify`, body)),
  requestCashPayment: async (id, body) => unwrap(await api.post(`/construction/projects/${id}/cash-fund`, body)),
  listCustomerCashRequests: async () => unwrap(await api.get("/construction/cash-requests"))?.requests || [],
  listAmcCustomerVisits: async (requestId) => unwrap(await api.get("/amc/visits", { params: { requestId } }))?.visits || [],
  regenerateCashOtp: async (requestId) => unwrap(await api.post(`/amc/cash-requests/${requestId}/otp`)),
  cancelCashPayment: async (requestId) => unwrap(await api.post(`/construction/cash-requests/${requestId}/cancel`)),
  confirmHandover: async (id, body) => unwrap(await api.post(`/construction/projects/${id}/handover`, body)),

  listPendingApprovals: async () => unwrap(await api.get("/construction/projects/pending-approvals"))?.stages || [],
  approveStage: async (stageId, note = "") => unwrap(await api.post(`/construction/stages/${stageId}/approve`, { note })),
  rejectStage: async (stageId, reason) => unwrap(await api.post(`/construction/stages/${stageId}/reject`, { reason })),

  listProjectDocuments: async (projectId, params = {}) =>
    unwrap(await api.get(`/construction/projects/${projectId}/documents`, { params })),

  addProjectDocument: async (projectId, body) => unwrap(await api.post(`/construction/projects/${projectId}/documents`, body))?.document,
  projectDocumentHistory: async (projectId, docId) =>
    unwrap(await api.get(`/construction/projects/${projectId}/documents/${docId}/history`))?.versions || [],
  revokeProjectDocument: async (projectId, docId, reason) =>
    unwrap(await api.post(`/construction/projects/${projectId}/documents/${docId}/revoke`, { reason }))?.document,
  /** One picked photo → its hosted URL. */
  uploadImage: async (asset, folder) => {
    const url = unwrap(await postMultipart("/uploads/image", { folder, file: toUploadFile(asset) }))?.url;
    if (!url) throw new Error("Upload succeeded but no URL was returned");
    return url;
  },

  listMessages: async (projectId, params = {}) => unwrap(await api.get(`/construction/projects/${projectId}/messages`, { params })),
  sendMessage: async (projectId, body) => unwrap(await api.post(`/construction/projects/${projectId}/messages`, body))?.message,
  unreadMessages: async (projectId) => unwrap(await api.get(`/construction/projects/${projectId}/messages/unread`))?.unread || 0,
  markMessagesRead: async (projectId) => unwrap(await api.post(`/construction/projects/${projectId}/messages/read`)),
  retractMessage: async (projectId, messageId) =>
    unwrap(await api.post(`/construction/projects/${projectId}/messages/${messageId}/retract`))?.message,

  listDisputes: async (projectId) => unwrap(await api.get(`/construction/projects/${projectId}/disputes`))?.disputes || [],
  raiseDispute: async (projectId, body) => unwrap(await api.post(`/construction/projects/${projectId}/disputes`, body))?.dispute,
  commentOnDispute: async (disputeId, note) => unwrap(await api.post(`/construction/disputes/${disputeId}/comments`, { note }))?.dispute,
  withdrawDispute: async (disputeId, reason) => unwrap(await api.post(`/construction/disputes/${disputeId}/withdraw`, { reason }))?.dispute,
};

export default constructionApi;

/**
 * Construction and AMC share one booking engine; the pages that follow a booking (site visit,
 * quotation, project) serve both. Web: construction/user/flavor.js.
 */
const FLAVORS = {
  construction: {
    key: "construction",
    module: "construction",
    home: "/construction",
    visits: "/construction/site-visits",
    visitPath: (id) => `/construction/site-visits/${id}`,
    quotes: "/construction/quotations",
    quotePath: (id) => `/construction/quotations/visit/${id}`,
    projects: "/construction/projects",
    projectPath: (id) => `/construction/projects/${id}`,
    api: constructionApi,
    visitNoun: "site visit",
    visitTitle: "Site visit",
    projectsQuery: {},
  },
  amc: {
    key: "amc",
    module: "amc",
    home: "/amc",
    visits: "/amc/visits",
    visitPath: (id) => `/amc/visits/${id}`,
    quotes: "/amc/quotes",
    quotePath: (id) => `/amc/quotes/${id}`,
    projects: "/amc/projects",
    projectPath: (id) => `/amc/projects/${id}`,
    api: {
      ...constructionApi,
      listMySiteVisits: async () => unwrap(await api.get("/amc/package-requests"))?.requests || [],
      getMySiteVisit: async (id) => unwrap(await api.get(`/amc/package-requests/${id}`))?.request,
      regenerateVisitOtp: async (id) => unwrap(await api.post(`/amc/package-requests/${id}/visit-otp`))?.request,
      acceptSiteVisitContract: async (id, note = "") =>
        unwrap(await api.post(`/amc/package-requests/${id}/contract/accept`, { note }))?.request,
      declineSiteVisitContract: async (id, note = "") =>
        unwrap(await api.post(`/amc/package-requests/${id}/contract/decline`, { note }))?.request,
    },
    visitNoun: "inspection visit",
    visitTitle: "Inspection visit",
    projectsQuery: { segment: "amc" },
  },
};

export const flavorByKey = (key) => FLAVORS[key] || FLAVORS.construction;
// Keep the AMC module's own API reachable from here for callers that only import construction.
export { amcApi };

export const PROJECT_STATUS_LABEL = {
  awaiting_funding: "Waiting for payment",
  active: "In progress",
  on_hold: "On hold",
  handover_pending: "Ready for handover",
  completed: "Completed",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const PENDING_CASH = ["pending_admin_approval", "pending_contractor_approval", "pending_otp"];

export const DISPUTE_REASONS = [
  ["work_quality", "Quality of the work"],
  ["work_incomplete", "Work not finished"],
  ["delay", "Delay"],
  ["scope_disagreement", "Disagreement about what was included"],
  ["payment_withheld", "Payment being withheld"],
  ["materials", "Materials"],
  ["site_access", "Site access"],
  ["other", "Something else"],
];

/** Full precision; "not set" reads as a dash, not as a misleading ₹0. */
export const fullMoney = (value) =>
  value == null || !Number.isFinite(Number(value)) ? "—" : `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
