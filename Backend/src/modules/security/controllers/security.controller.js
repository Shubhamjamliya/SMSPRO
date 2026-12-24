import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import * as assets from '../services/asset.service.js';
import * as drivers from '../services/driver.service.js';
import * as family from '../services/family.service.js';
import * as sos from '../services/sos.service.js';
import * as publicScan from '../services/public.service.js';
import * as admin from '../services/admin.service.js';
import * as settings from '../services/settings.service.js';
import * as registrations from '../services/registration.service.js';
import * as batches from '../services/batch.service.js';
import * as orgs from '../services/org.service.js';
import * as radar from '../services/radar.service.js';
import { verifyAccessToken } from '../../../core/auth/token.util.js';
import { isMaskingConfigured } from '../security.config.js';
import { renderSticker } from '../services/sticker.service.js';
import * as v from '../validators/security.validator.js';

/** Known, user-facing errors become 4xx responses; anything else goes to the global handler. */
const wrap = (fn) =>
  asyncHandler(async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      const status = error?.statusCode;
      if (status && status >= 400 && status < 500) return sendError(res, status, error.message);
      if (error?.name === 'ValidationError' && error.errors) {
        const first = Object.values(error.errors)[0];
        return sendError(res, 400, first?.message || 'Invalid data');
      }
      return next(error);
    }
  });

const uid = (req) => req.user.userId;

// ==================== Owner ====================

export const overview = wrap(async (req, res) => {
  await registrations.syncForUser(uid(req));
  const data = await assets.getOverview(uid(req));
  sendResponse(res, 200, 'QR Security', { ...data, selfRequest: await registrations.myLatestRequest(uid(req)) });
});

/** A scanned code, checked before the "link it" form is shown. */
export const claimPreview = wrap(async (req, res) => {
  const preview = await assets.previewClaim(uid(req), v.validateClaimCode(req.params.code));
  delete preview.tagId;
  sendResponse(res, 200, preview.message, preview);
});

export const requestSelf = wrap(async (req, res) =>
  sendResponse(res, 201, 'Request sent to admin', await registrations.requestFromApp(uid(req), v.validateSelfRequest(req.body), req)));

export const listAssets = wrap(async (req, res) => {
  const type = ['vehicle', 'person', 'item'].includes(req.query.type) ? req.query.type : undefined;
  sendResponse(res, 200, 'Assets', { assets: await assets.listAssets(uid(req), { type }) });
});

export const createAsset = wrap(async (req, res) => {
  const asset = await assets.createAsset(uid(req), v.validateCreateAsset(req.body), req.user);
  sendResponse(res, 201, 'QR linked — it is live now', asset);
});

export const getAsset = wrap(async (req, res) =>
  sendResponse(res, 200, 'Asset', await assets.getAsset(uid(req), v.validateObjectId(req.params.id, 'asset id'))));

export const updateAsset = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await assets.updateAsset(uid(req), v.validateObjectId(req.params.id, 'asset id'), v.validateUpdateAsset(req.body), req.user)));

export const archiveAsset = wrap(async (req, res) =>
  sendResponse(res, 200, 'Removed and its QR switched off', await assets.archiveAsset(uid(req), v.validateObjectId(req.params.id, 'asset id'), req.user)));

export const setTagStatus = wrap(async (req, res) => {
  const status = v.validateTagStatus(req.body);
  const tag = await assets.setTagStatus(uid(req), v.validateObjectId(req.params.id, 'asset id'), status, req.user);
  sendResponse(res, 200, status === 'paused' ? 'QR paused' : 'QR active again', tag);
});

export const setLost = wrap(async (req, res) => {
  const body = v.validateLost(req.body);
  const asset = await assets.setLost(uid(req), v.validateObjectId(req.params.id, 'asset id'), body, req.user);
  sendResponse(res, 200, body.on ? 'Marked as lost — scanners will see your message' : 'Lost mode is off', asset);
});

export const rotateTag = wrap(async (req, res) =>
  sendResponse(res, 200, 'New QR issued — the old sticker no longer works', await assets.rotateTag(uid(req), v.validateObjectId(req.params.id, 'asset id'), req.user)));

export const downloadSticker = wrap(async (req, res) => {
  const layout = v.validateStickerLayout(req.query.layout);
  const { asset, tag } = await assets.getTagForSticker(uid(req), v.validateObjectId(req.params.id, 'asset id'));
  const pdf = await renderSticker({ tag, asset, layout });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="qr-${asset.assetNo}-${layout}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(pdf);
});

export const listScans = wrap(async (req, res) =>
  sendResponse(res, 200, 'Scans', { scans: await assets.listScans(uid(req), v.validateObjectId(req.params.id, 'asset id')) }));

export const listAlerts = wrap(async (req, res) => sendResponse(res, 200, 'Alerts', await assets.listAlerts(uid(req), req.query)));

export const updateAlert = wrap(async (req, res) =>
  sendResponse(res, 200, 'Updated', await assets.updateAlertStatus(uid(req), v.validateObjectId(req.params.id, 'alert id'), v.validateAlertStatus(req.body))));

export const markAllSeen = wrap(async (req, res) => sendResponse(res, 200, 'All caught up', await assets.markAllAlertsSeen(uid(req))));

export const listDrivers = wrap(async (req, res) => sendResponse(res, 200, 'Drivers', await drivers.listDrivers(uid(req))));

export const inviteDriver = wrap(async (req, res) =>
  sendResponse(res, 201, 'Code ready — give it to your driver', await drivers.createInvite(uid(req), v.validateInviteDriver(req.body), req.user)));

export const lookupDriver = wrap(async (req, res) =>
  sendResponse(res, 200, 'Driver', await drivers.lookupDriver(uid(req), v.validateDriverCode(req.body).code)));

export const requestDriver = wrap(async (req, res) =>
  sendResponse(res, 201, 'Request sent — the driver needs to accept', await drivers.requestDriver(uid(req), v.validateDriverRequest(req.body), req.user)));

export const cancelInvite = wrap(async (req, res) =>
  sendResponse(res, 200, 'Code cancelled', await drivers.cancelInvite(uid(req), v.validateObjectId(req.params.id, 'code'), req.user)));

export const updateDriver = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await drivers.updateDriver(uid(req), v.validateObjectId(req.params.linkId, 'driver'), v.validateUpdateDriver(req.body), req.user)));

export const revokeDriver = wrap(async (req, res) =>
  sendResponse(res, 200, 'Driver removed — location sharing stopped', await drivers.revokeDriver(uid(req), v.validateObjectId(req.params.linkId, 'driver'), req.user)));

export const driverLive = wrap(async (req, res) =>
  sendResponse(res, 200, 'Live', await drivers.getDriverLive(uid(req), v.validateObjectId(req.params.linkId, 'driver'))));

export const driverSessions = wrap(async (req, res) =>
  sendResponse(res, 200, 'Trips', { sessions: await drivers.listSessions(uid(req), v.validateObjectId(req.params.linkId, 'driver')) }));

export const sessionRoute = wrap(async (req, res) =>
  sendResponse(res, 200, 'Route', await drivers.getSessionRoute(uid(req), v.validateObjectId(req.params.id, 'trip'))));

// ==================== Driver ====================

export const myLinks = wrap(async (req, res) => sendResponse(res, 200, 'Your employers', await drivers.listMyLinks(uid(req))));

export const acceptLink = wrap(async (req, res) => {
  const { consentVersion } = v.validateAccept(req.body);
  sendResponse(res, 200, 'You are now linked', await drivers.acceptLink(uid(req), v.validateObjectId(req.params.id, 'link'), consentVersion, req.user));
});

export const previewInvite = wrap(async (req, res) =>
  sendResponse(res, 200, 'Invite', await drivers.previewInvite(uid(req), v.validateInviteCode(req.body).code)));

export const redeemInvite = wrap(async (req, res) => {
  const { code, consentVersion } = v.validateInviteCode(req.body);
  sendResponse(res, 200, 'You are now linked', await drivers.redeemInvite(uid(req), code, consentVersion, req.user));
});

export const exitLink = wrap(async (req, res) =>
  sendResponse(res, 200, 'Done', await drivers.exitLink(uid(req), v.validateObjectId(req.params.id, 'link'), req.user)));

export const startDuty = wrap(async (req, res) =>
  sendResponse(res, 200, 'On duty — location sharing on', await drivers.startDuty(uid(req), v.validateStartDuty(req.body), req.user)));

export const stopDuty = wrap(async (req, res) =>
  sendResponse(res, 200, 'Off duty — location sharing off', await drivers.stopDuty(uid(req), req.user)));

export const locationBatch = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await drivers.recordLocations(uid(req), v.validateLocationBatch(req.body))));

export const myPass = wrap(async (req, res) =>
  sendResponse(res, 200, 'Pass', await drivers.getPass(uid(req), v.validateObjectId(req.params.id, 'link'))));

// ==================== Family ====================

export const listFamily = wrap(async (req, res) => sendResponse(res, 200, 'Family', await family.listFamily(uid(req), v.validateGroup(req.query.group))));

export const lookupFamilyMember = wrap(async (req, res) =>
  sendResponse(res, 200, 'Member', await family.lookupMember(uid(req), v.validateDriverCode(req.body).code, v.validateGroup(req.body?.group))));

export const requestFamilyMember = wrap(async (req, res) =>
  sendResponse(res, 201, 'Request sent — they need to accept', await family.requestMember(uid(req), v.validateFamilyRequest(req.body), req.user)));

export const familyMemberLive = wrap(async (req, res) =>
  sendResponse(res, 200, 'Live', await family.getMemberLive(uid(req), v.validateObjectId(req.params.linkId, 'member'))));

export const updateFamilyMember = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await family.updateMember(uid(req), v.validateObjectId(req.params.linkId, 'member'), v.validateFamilyUpdate(req.body), req.user)));

export const removeFamilyMember = wrap(async (req, res) =>
  sendResponse(res, 200, 'Removed — location sharing stopped', await family.removeMember(uid(req), v.validateObjectId(req.params.linkId, 'member'), req.user)));

export const acceptFamilyRequest = wrap(async (req, res) =>
  sendResponse(res, 200, 'You are now connected', await family.acceptRequest(uid(req), v.validateObjectId(req.params.id, 'request'), v.validateAccept(req.body).consentVersion, req.user)));

export const leaveFamily = wrap(async (req, res) =>
  sendResponse(res, 200, 'Done', await family.leaveFamily(uid(req), v.validateObjectId(req.params.id, 'request'), req.user)));

export const setFamilySharing = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await family.setSharing(uid(req), v.validateObjectId(req.params.id, 'request'), v.validateSharing(req.body))));

export const familyLocation = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await family.recordMemberLocation(uid(req), v.validateLocationBatch(req.body))));

// ==================== SOS ====================

export const sosMe = wrap(async (req, res) => sendResponse(res, 200, 'SOS', await sos.getMySos(uid(req))));
export const sosArm = wrap(async (req, res) => sendResponse(res, 200, 'SOS is on for this phone', await sos.armDevice(uid(req))));
export const sosDisarm = wrap(async (req, res) => sendResponse(res, 200, 'SOS is off', await sos.disarmDevice(uid(req))));
export const sosIncoming = wrap(async (req, res) => sendResponse(res, 200, 'SOS', await sos.listIncomingSos(uid(req))));
export const sosTrigger = wrap(async (req, res) =>
  sendResponse(res, 200, 'SOS sent to your family', await sos.triggerSos(uid(req), v.validateSosTrigger(req.body), req.user)));
export const sosLocations = wrap(async (req, res) => {
  const { sosId, points } = v.validateSosLocations(req.body);
  sendResponse(res, 200, 'OK', await sos.addSosLocations(uid(req), sosId, points));
});
export const sosGet = wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendResponse(res, 200, 'SOS', await sos.getSos(uid(req), v.validateObjectId(req.params.id, 'SOS')));
});
export const sosResolve = wrap(async (req, res) =>
  sendResponse(res, 200, 'Marked safe', await sos.resolveSos(uid(req), v.validateObjectId(req.params.id, 'SOS'), req.user)));

// The phone's background service: authenticated by the device key from sosArm.
const deviceUser = (req) => sos.userIdFromKey(req.get('x-sos-key'));
export const sosDeviceTrigger = wrap(async (req, res) =>
  sendResponse(res, 200, 'SOS sent to your family', await sos.triggerSos(await deviceUser(req), v.validateSosTrigger(req.body))));
export const sosDeviceLocations = wrap(async (req, res) => {
  const userId = await deviceUser(req);
  const { sosId, points } = v.validateSosLocations(req.body);
  sendResponse(res, 200, 'OK', await sos.addSosLocations(userId, sosId, points));
});
export const sosDeviceResolve = wrap(async (req, res) =>
  sendResponse(res, 200, 'Marked safe', await sos.resolveSos(await deviceUser(req), v.validateSosId(req.body))));

// ==================== Public (no login) ====================

/** The scan page needs no login, but a signed-in customer is recorded as the scanner. */
const optionalScanner = (req) => {
  const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  try {
    const decoded = verifyAccessToken(token);
    return decoded?.role === 'USER' ? decoded.userId : null;
  } catch {
    return null;
  }
};

export const publicTag = wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendResponse(res, 200, 'Tag', await publicScan.getPublicTag(req.params.code, req, { scannerUserId: optionalScanner(req) }));
});

export const publicScanLocation = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await publicScan.recordScanLocation(v.validateObjectId(req.params.id, 'scan'), v.validateScanLocation(req.body), req)));

export const publicCall = wrap(async (req, res) => {
  const result = await publicScan.requestMaskedCall(req.params.code, v.validateCallRequest(req.body), req);
  if (!result.ok) return sendError(res, 422, result.error);
  return sendResponse(res, 200, 'We are calling you now — pick up to be connected', result);
});

export const publicEmergency = wrap(async (req, res) => {
  const result = await publicScan.createEmergency(req.params.code, v.validateEmergency(req.body), req);
  if (result.error) return sendError(res, 422, result.error);
  return sendResponse(res, 200, 'The family has been alerted', result);
});

export const publicEmergencyLocation = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await publicScan.addEmergencyLocation(v.validateObjectId(req.params.id, 'alert'), v.validateTrailPoint(req.body), req)));

export const publicRegisterOtp = wrap(async (req, res) =>
  sendResponse(res, 200, 'OTP sent', await registrations.sendScanOtp(req.params.code, v.validateScanOtp(req.body).phone)));

export const publicRegister = wrap(async (req, res) =>
  sendResponse(res, 201, 'Your registration request has been sent to the admin', await registrations.registerFromScan(req.params.code, v.validateScanRegister(req.body), req)));

export const publicAlert = wrap(async (req, res) => {
  const result = await publicScan.createPublicAlert(req.params.code, v.validatePublicAlert(req.body), req);
  if (result.error) return sendError(res, 422, result.error);
  return sendResponse(res, 200, result.sent ? 'The owner has been alerted' : 'This tag is not active', result);
});

export const publicVerifyPass = wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendResponse(res, 200, 'Verification', await drivers.verifyPass(req.params.token));
});

// ==================== Anti-theft radar ====================

// The radar session travels in its own header, never as the app's Bearer token.
const radarOwner = (req) => radar.readRadarToken(req.get('x-radar-token')).ownerId;
const noStore = (res) => res.setHeader('Cache-Control', 'no-store');

export const publicOwnerLogin = wrap(async (req, res) => {
  noStore(res);
  sendResponse(res, 200, 'Signed in', await radar.ownerLogin(req.params.code, v.validateOwnerLogin(req.body), req));
});

export const radarGet = wrap(async (req, res) => {
  noStore(res);
  sendResponse(res, 200, 'Radar', await radar.radarView(radarOwner(req)));
});

export const radarPing = wrap(async (req, res) =>
  sendResponse(res, 200, 'Ping sent', await radar.pingDevice(radarOwner(req))));

export const radarLost = wrap(async (req, res) =>
  sendResponse(res, 200, 'Lost Mode updated', await radar.setLostMode(radarOwner(req), v.validateLostMode(req.body).on)));

export const radarShare = wrap(async (req, res) =>
  sendResponse(res, 201, 'Link created', await radar.createShareLink(radarOwner(req))));

export const radarShared = wrap(async (req, res) => {
  noStore(res);
  const { ownerId } = radar.readRadarToken(req.params.token, ['security_radar_share']);
  sendResponse(res, 200, 'Radar', await radar.radarView(ownerId, { readOnly: true }));
});

export const recoveryGet = wrap(async (req, res) => sendResponse(res, 200, 'Recovery login', await radar.getMyCredential(uid(req))));
export const recoverySet = wrap(async (req, res) =>
  sendResponse(res, 200, 'Recovery login saved', await radar.setMyCredential(uid(req), v.validateRecoveryCredential(req.body))));

export const deviceTelemetry = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await radar.recordTelemetry(uid(req), v.validateTelemetry(req.body))));
export const deviceTelemetryByKey = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await radar.recordTelemetry(await deviceUser(req), v.validateTelemetry(req.body))));

// ==================== Admin ====================

export const adminStats = wrap(async (_req, res) => sendResponse(res, 200, 'Stats', await admin.getStats()));
export const adminTags = wrap(async (req, res) => sendResponse(res, 200, 'Tags', await admin.listTags(req.query)));
export const adminTagStatus = wrap(async (req, res) =>
  sendResponse(res, 200, 'Tag updated', await admin.adminSetTagStatus(v.validateObjectId(req.params.id, 'tag'), v.validateAdminTagStatus(req.body), req.user)));
export const adminReviewTag = wrap(async (req, res) =>
  sendResponse(res, 200, 'Review saved', await admin.adminReviewTag(v.validateObjectId(req.params.id, 'tag'), v.validateTagReview(req.body), req.user)));
export const adminScans = wrap(async (req, res) => sendResponse(res, 200, 'Scans', await admin.listScans(req.query)));
export const adminScanMap = wrap(async (req, res) => sendResponse(res, 200, 'Scan map', await admin.scanMap(req.query)));

export const adminBatches = wrap(async (req, res) => sendResponse(res, 200, 'QR batches', await batches.listBatches(req.query)));
export const adminCreateBatch = wrap(async (req, res) => {
  const batch = await batches.createBatch(v.validateBatch(req.body), req.user);
  sendResponse(res, 201, `${batch.count} QRs created`, batch);
});
export const adminGetBatch = wrap(async (req, res) =>
  sendResponse(res, 200, 'QR batch', await batches.getBatch(v.validateObjectId(req.params.id, 'batch'))));

const sendFile = (res, { buffer, contentType, filename }) => {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(buffer);
};
export const adminDownloadBatch = wrap(async (req, res) =>
  sendFile(res, await batches.downloadBatch(v.validateObjectId(req.params.id, 'batch'), v.validateBatchFormat(req.query.format))));
export const adminDownloadBatchTag = wrap(async (req, res) =>
  sendFile(res, await batches.downloadBatchTag(v.validateObjectId(req.params.id, 'batch'), v.validateObjectId(req.params.tagId, 'QR'))));

export const adminDeleteBatchTag = wrap(async (req, res) =>
  sendResponse(res, 200, 'QR deleted', await batches.deleteBatchTag(v.validateObjectId(req.params.id, 'batch'), v.validateObjectId(req.params.tagId, 'QR'), req.user)));
export const adminDeleteBatch = wrap(async (req, res) => {
  const r = await batches.deleteBatch(v.validateObjectId(req.params.id, 'batch'), req.user);
  sendResponse(res, 200, r.batchDeleted ? 'Batch deleted' : `${r.deleted} blank QRs deleted · ${r.remaining} linked QRs kept`, r);
});

export const adminRegistrations = wrap(async (req, res) => sendResponse(res, 200, 'Registrations', await registrations.adminList(req.query)));
export const adminReviewRegistration = wrap(async (req, res) => {
  const reg = await registrations.adminReview(v.validateObjectId(req.params.id, 'request'), v.validateRegistrationReview(req.body), req.user);
  sendResponse(res, 200, reg.status === 'approved' ? 'Approved — the personal QR is live' : 'Request rejected', reg);
});

export const adminAlerts = wrap(async (req, res) => sendResponse(res, 200, 'Alerts', await admin.listAllAlerts(req.query)));
export const adminAbuse = wrap(async (_req, res) => sendResponse(res, 200, 'Abuse', await admin.getAbuse()));
export const adminReasons = wrap(async (_req, res) =>
  sendResponse(res, 200, 'Reasons', { reasons: await settings.listReasons({ includeInactive: true }) }));
export const adminCreateReason = wrap(async (req, res) =>
  sendResponse(res, 201, 'Reason added', await settings.createReason(v.validateCreateReason(req.body))));
export const adminUpdateReason = wrap(async (req, res) =>
  sendResponse(res, 200, 'Reason saved', await settings.updateReason(v.validateObjectId(req.params.id, 'reason'), v.validateUpdateReason(req.body))));
export const adminDeleteReason = wrap(async (req, res) =>
  sendResponse(res, 200, 'Reason deleted', await settings.deleteReason(v.validateObjectId(req.params.id, 'reason'))));
const withProviders = (s) => ({ ...s, providers: { masking: isMaskingConfigured() } });
export const adminGetSettings = wrap(async (_req, res) => sendResponse(res, 200, 'Settings', withProviders(await settings.getSettings(true))));
export const adminUpdateSettings = wrap(async (req, res) =>
  sendResponse(res, 200, 'Settings saved', withProviders(await settings.updateSettings(v.validateSettings(req.body)))));

// ---------- Schools & offices ----------

const orgId = (req) => v.validateObjectId(req.params.id, 'organisation');
export const adminOrgs = wrap(async (req, res) => sendResponse(res, 200, 'Organisations', await orgs.listOrgs(req.query)));
export const adminCreateOrg = wrap(async (req, res) => sendResponse(res, 201, 'Organisation created', await orgs.createOrg(v.validateCreateOrg(req.body), req.user)));
export const adminGetOrg = wrap(async (req, res) => sendResponse(res, 200, 'Organisation', await orgs.getOrg(orgId(req))));
export const adminUpdateOrg = wrap(async (req, res) => sendResponse(res, 200, 'Saved', await orgs.updateOrg(orgId(req), v.validateUpdateOrg(req.body), req.user)));
export const adminOrgMembers = wrap(async (req, res) => sendResponse(res, 200, 'Members', await orgs.listMembers(orgId(req), req.query)));
export const adminCreateOrgMember = wrap(async (req, res) =>
  sendResponse(res, 201, 'Member added', await orgs.createMember(orgId(req), v.validateMember(req.body), req.user)));
export const adminUpdateOrgMember = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await orgs.updateMember(orgId(req), v.validateObjectId(req.params.memberId, 'member'), v.validateMemberUpdate(req.body), req.user)));
export const adminImportOrgMembers = wrap(async (req, res) => {
  const r = await orgs.importMembers(orgId(req), v.validateImport(req.body), v.parseMemberRow, req.user);
  sendResponse(res, 200, `${r.created} added · ${r.updated} updated${r.failed ? ` · ${r.failed} rows need fixing` : ''}`, r);
});
export const adminIssueOrgQrs = wrap(async (req, res) => {
  const r = await orgs.issueQrs(orgId(req), v.validateIssueQrs(req.body), req.user);
  sendResponse(res, 200, r.message, r);
});
export const adminReissueOrgQr = wrap(async (req, res) =>
  sendResponse(res, 200, 'New QR issued — the old card no longer works', await orgs.reissueQr(orgId(req), v.validateObjectId(req.params.memberId, 'member'), req.user)));
export const adminOrgCards = wrap(async (req, res) => sendFile(res, await orgs.idCardsPdf(orgId(req), v.validateCardsQuery(req.query))));
