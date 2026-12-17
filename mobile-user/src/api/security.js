// QR Security API. Mirrors Frontend/src/modules/security/services/api.js (+ publicApi.js).
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import api, { getAccessToken } from "./client";
import { API_BASE_URL } from "../config";

const unwrap = (res) => res?.data ?? res;

export const securityApi = {
  overview: async () => unwrap(await api.get("/security/me")),

  listAssets: async (type) => unwrap(await api.get("/security/assets", { params: type ? { type } : {} }))?.assets || [],
  createAsset: async (body) => unwrap(await api.post("/security/assets", body)),
  getAsset: async (id) => unwrap(await api.get(`/security/assets/${id}`)),
  updateAsset: async (id, body) => unwrap(await api.patch(`/security/assets/${id}`, body)),
  archiveAsset: async (id) => unwrap(await api.delete(`/security/assets/${id}`)),
  setTagStatus: async (id, status) => unwrap(await api.patch(`/security/assets/${id}/tag`, { status })),
  rotateTag: async (id) => unwrap(await api.post(`/security/assets/${id}/tag/rotate`)),
  listScans: async (id) => unwrap(await api.get(`/security/assets/${id}/scans`))?.scans || [],

  /** Downloads the sticker PDF (needs the login header) and opens the share sheet to print or save it. */
  downloadSticker: async (id, layout, filename) => {
    const dir = new Directory(Paths.cache, "stickers");
    if (!dir.exists) dir.create();
    const target = new File(dir, filename || `qr-${layout}.pdf`);
    if (target.exists) target.delete();
    const file = await File.downloadFileAsync(
      `${API_BASE_URL}/security/assets/${id}/sticker.pdf?layout=${encodeURIComponent(layout)}`,
      target,
      { headers: { Authorization: `Bearer ${getAccessToken()}` } },
    );
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: filename });
    }
    return file.uri;
  },

  listAlerts: async (params = {}) => unwrap(await api.get("/security/alerts", { params })),
  updateAlert: async (id, status) => unwrap(await api.patch(`/security/alerts/${id}`, { status })),
  markAllSeen: async () => unwrap(await api.post("/security/alerts/seen-all")),

  listDrivers: async () => {
    const data = unwrap(await api.get("/security/drivers"));
    return { drivers: data?.drivers || [], invites: data?.invites || [] };
  },
  createInvite: async (body) => unwrap(await api.post("/security/drivers", body)),
  lookupDriver: async (code) => unwrap(await api.post("/security/drivers/lookup", { code })),
  requestDriver: async (code, vehicleAssetIds = []) => unwrap(await api.post("/security/drivers/request", { code, vehicleAssetIds })),
  cancelInvite: async (id) => unwrap(await api.delete(`/security/drivers/invites/${id}`)),
  updateDriver: async (linkId, body) => unwrap(await api.patch(`/security/drivers/${linkId}`, body)),
  revokeDriver: async (linkId) => unwrap(await api.delete(`/security/drivers/${linkId}`)),
  driverLive: async (linkId) => unwrap(await api.get(`/security/drivers/${linkId}/live`)),
  driverSessions: async (linkId) => unwrap(await api.get(`/security/drivers/${linkId}/sessions`))?.sessions || [],
  sessionRoute: async (sessionId) => unwrap(await api.get(`/security/sessions/${sessionId}/route`)),

  myLinks: async () => unwrap(await api.get("/security/driver/links")),
  previewInvite: async (code) => unwrap(await api.post("/security/driver/invites/preview", { code })),
  redeemInvite: async (code, consentVersion) => unwrap(await api.post("/security/driver/invites/redeem", { code, consentVersion })),
  acceptLink: async (id, consentVersion) => unwrap(await api.post(`/security/driver/links/${id}/accept`, { consentVersion })),
  exitLink: async (id) => unwrap(await api.post(`/security/driver/links/${id}/exit`)),
  getPass: async (id) => unwrap(await api.get(`/security/driver/links/${id}/pass`)),
  startDuty: async (linkId, vehicleAssetId) =>
    unwrap(await api.post("/security/driver/duty/start", { linkId, vehicleAssetId: vehicleAssetId || null })),
  stopDuty: async () => unwrap(await api.post("/security/driver/duty/stop")),
  sendLocations: async (points) => unwrap(await api.post("/security/driver/location/batch", { points })),

  listFamily: async (group = "family") => unwrap(await api.get("/security/family", { params: { group } })),
  lookupFamilyMember: async (code, group = "family") => unwrap(await api.post("/security/family/lookup", { code, group })),
  requestFamilyMember: async (body) => unwrap(await api.post("/security/family/request", body)),
  familyMember: async (linkId) => unwrap(await api.get(`/security/family/members/${linkId}`)),
  updateFamilyMember: async (linkId, body) => unwrap(await api.patch(`/security/family/members/${linkId}`, body)),
  removeFamilyMember: async (linkId) => unwrap(await api.delete(`/security/family/members/${linkId}`)),
  acceptFamilyRequest: async (id, consentVersion) => unwrap(await api.post(`/security/family/requests/${id}/accept`, { consentVersion })),
  leaveFamily: async (id) => unwrap(await api.post(`/security/family/requests/${id}/leave`)),
  setFamilySharing: async (id, on) => unwrap(await api.patch(`/security/family/requests/${id}/sharing`, { on })),
  sendFamilyLocation: async (points) => unwrap(await api.post("/security/family/location", { points })),

  // SOS (hold both volume buttons, or the in-app button)
  sosMe: async () => unwrap(await api.get("/security/sos/me")),
  sosArm: async () => unwrap(await api.post("/security/sos/arm")),
  sosDisarm: async () => unwrap(await api.post("/security/sos/disarm")),
  sosIncoming: async () => unwrap(await api.get("/security/sos/incoming"))?.sos || [],
  sosTrigger: async (body) => unwrap(await api.post("/security/sos", body)),
  sosLocations: async (sosId, points) => unwrap(await api.post("/security/sos/location", { sosId, points })),
  getSos: async (id) => unwrap(await api.get(`/security/sos/${id}`)),
  resolveSos: async (id) => unwrap(await api.post(`/security/sos/${id}/resolve`)),
};

/** Public (no login) scan calls — the same ones a stranger's phone browser makes. */
export const publicSecurityApi = {
  getTag: async (code) => unwrap(await api.get(`/security/public/t/${encodeURIComponent(code)}`, { skipAuthRefresh: true })),
  sendAlert: async (code, body) =>
    unwrap(await api.post(`/security/public/t/${encodeURIComponent(code)}/alerts`, body, { skipAuthRefresh: true })),
  verifyPass: async (token) => unwrap(await api.get(`/security/public/d/${encodeURIComponent(token)}`, { skipAuthRefresh: true })),
};

/** "7k2m9xpaq3td" -> "7K2M-9XPA-Q3TD" while typing. */
export const formatCodeInput = (raw) =>
  String(raw || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 12)
    .replace(/(.{4})(?=.)/g, "$1-");

export const tagUnderReview = (tag) => Boolean(tag?.review && tag.review.status !== "approved");

export function timeAgo(value) {
  if (!value) return "";
  const s = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export const formatKm = (m) => `${(Number(m || 0) / 1000).toFixed(1)} km`;
export function formatDuration(from, to) {
  if (!from) return "—";
  const ms = (to ? new Date(to) : new Date()).getTime() - new Date(from).getTime();
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  return h ? `${h} h ${mins % 60} min` : `${mins} min`;
}
