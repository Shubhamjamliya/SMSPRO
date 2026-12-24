import express from 'express';
import { authMiddleware, checkPermission } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { assertModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import {
  realtimeRateLimiter,
  sensitiveActionRateLimiter,
  securityPublicReadLimiter,
  securityPublicWriteLimiter,
  securityDriverLookupLimiter,
  securitySosDeviceLimiter,
} from '../../../middleware/rateLimit.js';
import * as c from '../controllers/security.controller.js';

const router = express.Router();

const requireModuleEnabled = asyncHandler(async (_req, _res, next) => {
  await assertModuleEnabled('security');
  next();
});

/**
 * Two tiers, same as Construction's kill-switch contract.
 *
 * `ownerCreate` gates NEW things: adding an asset, inviting a driver, starting
 * duty. Switching the module off stops growth.
 *
 * `ownerLive` has no module gate on purpose: with the module off an owner must
 * still be able to see alerts, pause or rotate a tag, and — most importantly —
 * revoke a driver and stop location sharing. Turning a module off must never
 * leave someone unable to switch tracking off.
 */
const ownerLive = [authMiddleware, requireRoles('USER')];
const ownerCreate = [...ownerLive, requireModuleEnabled];
const admin = (key, action) => [authMiddleware, requireRoles('ADMIN', 'EMPLOYEE'), checkPermission(key, action)];

// ---------- Public: what a stranger's phone calls after scanning. No login. ----------
router.get('/public/t/:code', securityPublicReadLimiter, c.publicTag);
router.post('/public/t/:code/alerts', securityPublicWriteLimiter, c.publicAlert);
router.post('/public/t/:code/register/otp', securityPublicWriteLimiter, c.publicRegisterOtp);
router.post('/public/t/:code/register', securityPublicWriteLimiter, c.publicRegister);
router.post('/public/scans/:id/location', securityPublicWriteLimiter, c.publicScanLocation);
router.post('/public/t/:code/call', securityPublicWriteLimiter, c.publicCall);
router.post('/public/t/:code/emergency', securityPublicWriteLimiter, c.publicEmergency);
router.post('/public/emergency/:id/location', securityPublicReadLimiter, c.publicEmergencyLocation);
router.get('/public/d/:token', securityPublicReadLimiter, c.publicVerifyPass);

// Anti-theft radar: the owner signs in from someone else's phone (no OTP).
// The write limiter (per IP) sits on top of the per-owner 5-tries / 15-min lock.
router.post('/public/t/:code/owner-login', securityPublicWriteLimiter, c.publicOwnerLogin);
router.get('/public/radar', securityPublicReadLimiter, c.radarGet);
router.post('/public/radar/ping', securityPublicReadLimiter, c.radarPing);
router.post('/public/radar/lost', securityPublicReadLimiter, c.radarLost);
router.post('/public/radar/share', securityPublicReadLimiter, c.radarShare);
router.get('/public/radar/shared/:token', securityPublicReadLimiter, c.radarShared);

// ---------- Owner ----------
router.get('/me', ...ownerLive, c.overview);
router.get('/claim/:code', ...ownerLive, c.claimPreview);
router.post('/self/request', ...ownerCreate, sensitiveActionRateLimiter, c.requestSelf);
router.get('/recovery', ...ownerLive, c.recoveryGet);
router.put('/recovery', ...ownerLive, sensitiveActionRateLimiter, c.recoverySet);
router.post('/device/telemetry', ...ownerLive, realtimeRateLimiter, c.deviceTelemetry);
router.get('/assets', ...ownerLive, c.listAssets);
router.post('/assets', ...ownerCreate, c.createAsset);
router.get('/assets/:id', ...ownerLive, c.getAsset);
router.patch('/assets/:id', ...ownerLive, c.updateAsset);
router.delete('/assets/:id', ...ownerLive, c.archiveAsset);
router.patch('/assets/:id/tag', ...ownerLive, c.setTagStatus);
router.post('/assets/:id/tag/rotate', ...ownerLive, c.rotateTag);
router.patch('/assets/:id/lost', ...ownerLive, c.setLost);
router.get('/assets/:id/sticker.pdf', ...ownerLive, c.downloadSticker);
router.get('/assets/:id/scans', ...ownerLive, c.listScans);

router.get('/alerts', ...ownerLive, c.listAlerts);
router.post('/alerts/seen-all', ...ownerLive, c.markAllSeen);
router.patch('/alerts/:id', ...ownerLive, c.updateAlert);

router.get('/drivers', ...ownerLive, c.listDrivers);
router.post('/drivers', ...ownerCreate, c.inviteDriver); // issues a one-time code (legacy flow)
router.post('/drivers/lookup', ...ownerLive, securityDriverLookupLimiter, c.lookupDriver);
router.post('/drivers/request', ...ownerCreate, securityDriverLookupLimiter, c.requestDriver);
router.delete('/drivers/invites/:id', ...ownerLive, c.cancelInvite);
router.patch('/drivers/:linkId', ...ownerLive, c.updateDriver);
router.delete('/drivers/:linkId', ...ownerLive, c.revokeDriver);
router.get('/drivers/:linkId/live', ...ownerLive, c.driverLive);
router.get('/drivers/:linkId/sessions', ...ownerLive, c.driverSessions);
router.get('/sessions/:id/route', ...ownerLive, c.sessionRoute);

// ---------- Driver (same user account, capability comes from an active link) ----------
router.get('/driver/links', ...ownerLive, c.myLinks);
// Driver enters the code from their employer. Rate-limited per account so codes can't be guessed.
router.post('/driver/invites/preview', ...ownerLive, sensitiveActionRateLimiter, c.previewInvite);
router.post('/driver/invites/redeem', ...ownerCreate, sensitiveActionRateLimiter, c.redeemInvite);
router.post('/driver/links/:id/accept', ...ownerCreate, c.acceptLink);
router.post('/driver/links/:id/exit', ...ownerLive, c.exitLink);
router.get('/driver/links/:id/pass', ...ownerLive, c.myPass);
router.post('/driver/duty/start', ...ownerCreate, c.startDuty);
router.post('/driver/duty/stop', ...ownerLive, c.stopDuty);
router.post('/driver/location/batch', ...ownerLive, realtimeRateLimiter, c.locationBatch);

// ---------- Family (head scans a member's personal QR; the member accepts) ----------
router.get('/family', ...ownerLive, c.listFamily);
router.post('/family/lookup', ...ownerLive, securityDriverLookupLimiter, c.lookupFamilyMember);
router.post('/family/request', ...ownerCreate, securityDriverLookupLimiter, c.requestFamilyMember);
router.get('/family/members/:linkId', ...ownerLive, c.familyMemberLive);
router.patch('/family/members/:linkId', ...ownerLive, c.updateFamilyMember);
router.delete('/family/members/:linkId', ...ownerLive, c.removeFamilyMember);
router.post('/family/requests/:id/accept', ...ownerCreate, c.acceptFamilyRequest);
router.post('/family/requests/:id/leave', ...ownerLive, c.leaveFamily);
router.patch('/family/requests/:id/sharing', ...ownerLive, c.setFamilySharing);
router.post('/family/location', ...ownerLive, realtimeRateLimiter, c.familyLocation);

// ---------- SOS (no module gate: a disabled module must never block a call for help) ----------
router.get('/sos/me', ...ownerLive, c.sosMe);
router.post('/sos/arm', ...ownerLive, sensitiveActionRateLimiter, c.sosArm);
router.post('/sos/disarm', ...ownerLive, c.sosDisarm);
router.get('/sos/incoming', ...ownerLive, c.sosIncoming);
router.post('/sos', ...ownerLive, c.sosTrigger);
router.post('/sos/location', ...ownerLive, realtimeRateLimiter, c.sosLocations);
// Device-key routes are declared before /sos/:id so "device" is never read as an id.
router.post('/sos/device/trigger', securitySosDeviceLimiter, c.sosDeviceTrigger);
// The background service answering a radar ping has no JWT, only the SOS device key.
router.post('/device/telemetry/key', securitySosDeviceLimiter, c.deviceTelemetryByKey);
router.post('/sos/device/location', securitySosDeviceLimiter, c.sosDeviceLocations);
router.post('/sos/device/resolve', securitySosDeviceLimiter, c.sosDeviceResolve);
router.get('/sos/:id', ...ownerLive, c.sosGet);
router.post('/sos/:id/resolve', ...ownerLive, c.sosResolve);

// ---------- Admin ----------
router.get('/admin/stats', ...admin('security::dashboard', 'view'), c.adminStats);
router.get('/admin/tags', ...admin('security::tags', 'view'), c.adminTags);
router.patch('/admin/tags/:id', ...admin('security::tags', 'edit'), c.adminTagStatus);
router.patch('/admin/tags/:id/review', ...admin('security::tags', 'edit'), c.adminReviewTag);
router.get('/admin/qr-batches', ...admin('security::tags', 'view'), c.adminBatches);
router.post('/admin/qr-batches', ...admin('security::tags', 'create'), c.adminCreateBatch);
router.get('/admin/qr-batches/:id', ...admin('security::tags', 'view'), c.adminGetBatch);
router.get('/admin/qr-batches/:id/download', ...admin('security::tags', 'view'), c.adminDownloadBatch);
router.get('/admin/qr-batches/:id/tags/:tagId/png', ...admin('security::tags', 'view'), c.adminDownloadBatchTag);
router.delete('/admin/qr-batches/:id', ...admin('security::tags', 'delete'), c.adminDeleteBatch);
router.delete('/admin/qr-batches/:id/tags/:tagId', ...admin('security::tags', 'delete'), c.adminDeleteBatchTag);
router.get('/admin/orgs', ...admin('security::orgs', 'view'), c.adminOrgs);
router.post('/admin/orgs', ...admin('security::orgs', 'create'), c.adminCreateOrg);
router.get('/admin/orgs/:id', ...admin('security::orgs', 'view'), c.adminGetOrg);
router.patch('/admin/orgs/:id', ...admin('security::orgs', 'edit'), c.adminUpdateOrg);
router.get('/admin/orgs/:id/members', ...admin('security::orgs', 'view'), c.adminOrgMembers);
router.post('/admin/orgs/:id/members', ...admin('security::orgs', 'create'), c.adminCreateOrgMember);
router.post('/admin/orgs/:id/members/import', ...admin('security::orgs', 'create'), c.adminImportOrgMembers);
router.patch('/admin/orgs/:id/members/:memberId', ...admin('security::orgs', 'edit'), c.adminUpdateOrgMember);
router.post('/admin/orgs/:id/members/:memberId/reissue', ...admin('security::orgs', 'edit'), c.adminReissueOrgQr);
router.post('/admin/orgs/:id/qrs', ...admin('security::orgs', 'create'), c.adminIssueOrgQrs);
router.get('/admin/orgs/:id/cards.pdf', ...admin('security::orgs', 'view'), c.adminOrgCards);
router.get('/admin/registrations', ...admin('security::tags', 'view'), c.adminRegistrations);
router.patch('/admin/registrations/:id/review', ...admin('security::tags', 'edit'), c.adminReviewRegistration);
router.get('/admin/scans', ...admin('security::alerts', 'view'), c.adminScans);
router.get('/admin/scans/map', ...admin('security::alerts', 'view'), c.adminScanMap);
router.get('/admin/alerts', ...admin('security::alerts', 'view'), c.adminAlerts);
router.get('/admin/abuse', ...admin('security::abuse', 'view'), c.adminAbuse);
router.get('/admin/reasons', ...admin('security::settings', 'view'), c.adminReasons);
router.post('/admin/reasons', ...admin('security::settings', 'create'), c.adminCreateReason);
router.patch('/admin/reasons/:id', ...admin('security::settings', 'edit'), c.adminUpdateReason);
router.delete('/admin/reasons/:id', ...admin('security::settings', 'delete'), c.adminDeleteReason);
router.get('/admin/settings', ...admin('security::settings', 'view'), c.adminGetSettings);
router.patch('/admin/settings', ...admin('security::settings', 'edit'), c.adminUpdateSettings);

export default router;
