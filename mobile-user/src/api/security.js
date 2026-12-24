// QR Security API. Mirrors Frontend/src/modules/security/services/api.js.
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import api, { getAccessToken } from "./client";
import { postMultipart, toUploadFile } from "./upload";
import { API_BASE_URL } from "../config";

const unwrap = (res) => res?.data ?? res;

export const securityApi = {
  overview: async () => unwrap(await api.get("/security/me")),

  /** A scanned printed QR before it is linked: available, mine, taken, reserved or invalid. */
  claimPreview: async (code) => unwrap(await api.get(`/security/claim/${encodeURIComponent(code)}`)),
  /** Personal QR request; an admin approves it. */
  requestSelf: async (body) => unwrap(await api.post("/security/self/request", body)),
  /** Recovery login (email + password, no OTP) for the anti-theft Live Radar. */
  getRecovery: async () => unwrap(await api.get("/security/recovery")),
  setRecovery: async (body) => unwrap(await api.put("/security/recovery", body)),

  listAssets: async (type) => unwrap(await api.get("/security/assets", { params: type ? { type } : {} }))?.assets || [],
  createAsset: async (body) => unwrap(await api.post("/security/assets", body)),
  getAsset: async (id) => unwrap(await api.get(`/security/assets/${id}`)),
  updateAsset: async (id, body) => unwrap(await api.patch(`/security/assets/${id}`, body)),
  archiveAsset: async (id) => unwrap(await api.delete(`/security/assets/${id}`)),
  setTagStatus: async (id, status) => unwrap(await api.patch(`/security/assets/${id}/tag`, { status })),
  setLost: async (id, body) => unwrap(await api.patch(`/security/assets/${id}/lost`, body)),
  rotateTag: async (id) => unwrap(await api.post(`/security/assets/${id}/tag/rotate`)),

  /** Downloads the sticker PDF (needs the login header) and opens the share sheet to print or save it. */
  downloadSticker: async (id, layout, filename) => {
    const dir = new Directory(Paths.cache, "stickers");
    if (!dir.exists) dir.create({ intermediates: true });
    const target = new File(dir, filename);
    const download = () =>
      File.downloadFileAsync(`${API_BASE_URL}/security/assets/${id}/sticker.pdf?layout=${encodeURIComponent(layout)}`, target, {
        headers: { Authorization: `Bearer ${getAccessToken()}` },
        idempotent: true,
      });
    let file;
    try {
      file = await download();
    } catch {
      // The login may have expired: an ordinary call renews it (or says what is wrong).
      await securityApi.getAsset(id);
      file = await download();
    }
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", dialogTitle: filename });
  },
  /** One picked photo -> its hosted URL. */
  uploadPhoto: async (asset) => {
    const url = unwrap(await postMultipart("/uploads/image", { folder: "security/assets", file: toUploadFile(asset) }))?.url;
    if (!url) throw new Error("Upload failed");
    return url;
  },

  listAlerts: async (params = {}) => unwrap(await api.get("/security/alerts", { params })),
  updateAlert: async (id, status) => unwrap(await api.patch(`/security/alerts/${id}`, { status })),
  markAllSeen: async () => unwrap(await api.post("/security/alerts/seen-all")),

  listDrivers: async () => {
    const data = unwrap(await api.get("/security/drivers"));
    return { drivers: data?.drivers || [], invites: data?.invites || [] };
  },
  lookupDriver: async (code) => unwrap(await api.post("/security/drivers/lookup", { code })),
  requestDriver: async (code, vehicleAssetIds = []) => unwrap(await api.post("/security/drivers/request", { code, vehicleAssetIds })),
  cancelInvite: async (id) => unwrap(await api.delete(`/security/drivers/invites/${id}`)),
  updateDriver: async (linkId, body) => unwrap(await api.patch(`/security/drivers/${linkId}`, body)),
  revokeDriver: async (linkId) => unwrap(await api.delete(`/security/drivers/${linkId}`)),
  driverLive: async (linkId) => unwrap(await api.get(`/security/drivers/${linkId}/live`)),
  driverSessions: async (linkId) => unwrap(await api.get(`/security/drivers/${linkId}/sessions`))?.sessions || [],
  sessionRoute: async (sessionId) => unwrap(await api.get(`/security/sessions/${sessionId}/route`)),

  myLinks: async () => unwrap(await api.get("/security/driver/links")),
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

  // SOS (press a volume button 5 times, or the in-app button)
  sosMe: async () => unwrap(await api.get("/security/sos/me")),
  sosArm: async () => unwrap(await api.post("/security/sos/arm")),
  sosDisarm: async () => unwrap(await api.post("/security/sos/disarm")),
  sosIncoming: async () => unwrap(await api.get("/security/sos/incoming"))?.sos || [],
  sosTrigger: async (body) => unwrap(await api.post("/security/sos", body)),
  sosLocations: async (sosId, points) => unwrap(await api.post("/security/sos/location", { sosId, points })),
  getSos: async (id) => unwrap(await api.get(`/security/sos/${id}`)),
  resolveSos: async (id) => unwrap(await api.post(`/security/sos/${id}/resolve`)),
};

/** "7k2m9xpaq3td" -> "7K2M-9XPA-Q3TD" while typing. */
export const formatCodeInput = (raw) =>
  String(raw || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 12)
    .replace(/(.{4})(?=.)/g, "$1-");

/** The tag code inside a QR: our sticker link (".../scan/7K2M9XPAQ3TD", or ".../s/…" on older stickers) or just the code. "" when it is something else. */
export const codeFromQrText = (text) => {
  const raw = String(text || "").trim();
  const fromUrl = raw.match(/\/(?:scan|s)\/([0-9A-Za-z-]{8,20})(?:[/?#]|$)/);
  const code = (fromUrl ? fromUrl[1] : raw).replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-Z]{12}$/.test(code) ? code : "";
};

export const cleanPlate = (v) => String(v || "").replace(/[\s-]/g, "").toUpperCase();
export const tenDigits = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);
export const isMobile = (phone) => /^[6-9]\d{9}$/.test(phone);

export const tagUnderReview = (tag) => Boolean(tag?.review && tag.review.status !== "approved");

export function timeAgo(date) {
  if (!date) return "";
  const s = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export const formatDateTime = (date) =>
  date ? new Date(date).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
export const formatKm = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m || 0)} m`);
export function formatDuration(from, to) {
  const mins = Math.max(0, Math.round(((to ? new Date(to) : new Date()) - new Date(from)) / 60000));
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

/** What is known about a tag, in one line. */
export const assetSubtitle = (a) => {
  if (a.type === "vehicle") return [a.vehicle?.plateNo, [a.vehicle?.color, a.vehicle?.make, a.vehicle?.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || "Vehicle";
  if (a.type === "person") return [a.person?.firstName, a.person?.relation].filter(Boolean).join(" · ") || "Family member";
  if (a.type === "item") return [a.item?.category ? a.item.category[0].toUpperCase() + a.item.category.slice(1) : null, a.item?.description].filter(Boolean).join(" · ") || "Item";
  return "Personal QR";
};
