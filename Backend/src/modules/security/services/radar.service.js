import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthError, ValidationError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { listOwnerTokens, sendPushNotification } from '../../../core/notifications/firebase.service.js';
import { config } from '../../../config/env.js';
import { logger } from '../../../utils/logger.js';
import { SecurityTag } from '../models/securityTag.model.js';
import { SecurityScanEvent } from '../models/securityScanEvent.model.js';
import { SecurityFamilyLink } from '../models/securityFamilyLink.model.js';
import { SecuritySos } from '../models/securitySos.model.js';
import { SecurityDevice, SecurityDeviceTrail } from '../models/securityDevice.model.js';
import { SecurityOwnerCredential, RECOVERY_MAX_ATTEMPTS, RECOVERY_LOCK_MS } from '../models/securityOwnerCredential.model.js';
import { normalizeTagCode, isWellFormedTagCode } from '../utils/code.util.js';
import { notifyUser } from './notify.service.js';

/**
 * Anti-theft radar. The owner's phone is stolen: from any other phone they scan
 * their own QR, sign in with email + password (no OTP — the SIM is in the
 * stolen phone), and see where the phone last reported from. "Ping location"
 * sends a silent push that makes the app report again without showing anything.
 *
 * The radar session is its own short-lived token, signed with a separate key,
 * so it can never be used as a normal app login.
 */

const RADAR_TTL = '2h';
const SHARE_TTL_HOURS = 24;
const ONLINE_WITHIN_MS = 3 * 60 * 1000;
const PING_EVERY_MS = 20 * 1000;
const TRAIL_EVERY_MS = 15 * 1000;
const TRAIL_POINTS = 500;
const MAX_ACCURACY_M = 2000; // a rough network fix still beats no fix for a stolen phone

const radarSecret = () => `${config.jwtAccessSecret}:security-radar`;
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

export const hashPassword = (password) => bcrypt.hash(String(password), 10);

// ---------- Credential (set at registration) ----------

/** The email can sign in only one owner. */
export const assertEmailFree = async (email, userId = null) => {
  const taken = await SecurityOwnerCredential.findOne({ email: String(email).toLowerCase() }).select('userId').lean();
  if (taken && String(taken.userId) !== String(userId || '')) throw new ValidationError('This email is already used by another account.');
};

/** Saves (or replaces) the owner's recovery login. `passwordHash` is already hashed. */
export const saveCredential = async (userId, { email, passwordHash }) => {
  if (!userId || !email || !passwordHash) return null;
  await assertEmailFree(email, userId);
  return SecurityOwnerCredential.findOneAndUpdate(
    { userId },
    { $set: { email: String(email).toLowerCase(), passwordHash, failedAttempts: 0, lockedUntil: null } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
};

export const hasCredential = async (userId) => Boolean(userId && (await SecurityOwnerCredential.exists({ userId })));

/** For the app's settings: is a recovery login set, and with which email. */
export const getMyCredential = async (userId) => {
  const cred = await SecurityOwnerCredential.findOne({ userId }).select('email updatedAt lostMode').lean();
  return { set: Boolean(cred), email: cred?.email || '', updatedAt: cred?.updatedAt || null, lostMode: Boolean(cred?.lostMode?.on) };
};

/** Set or change the recovery login from the app (the user is signed in there). */
export const setMyCredential = async (userId, { email, password }) => {
  await saveCredential(userId, { email, passwordHash: await hashPassword(password) });
  recordAudit({ module: 'security', entityType: 'SecurityOwnerCredential', entityId: userId, action: 'recovery_set', reqUser: { userId } });
  return getMyCredential(userId);
};

// ---------- Recovery login (from the QR page) ----------

const minutesLeft = (until) => Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));

export const ownerLogin = async (rawCode, { email, password }, req) => {
  const code = normalizeTagCode(rawCode);
  const tag = isWellFormedTagCode(code)
    ? await SecurityTag.findOne({ code, status: { $in: ['active', 'paused'] } }).select('_id ownerId').lean()
    : null;
  if (!tag?.ownerId) throw new AuthError('This QR is not linked to an owner.');

  const cred = await SecurityOwnerCredential.findOne({ userId: tag.ownerId }).select('+passwordHash');
  if (!cred) throw new AuthError('Recovery login is not set up for this QR. Set an email and password in the SMSPRO app first.');
  if (cred.lockedUntil && cred.lockedUntil > new Date()) {
    const err = new AuthError(`Too many wrong attempts. Try again in ${minutesLeft(cred.lockedUntil)} min.`);
    err.statusCode = 429;
    throw err;
  }

  const owner = await FoodUser.findById(tag.ownerId).select('name').lean();
  const emailOk = String(email || '').trim().toLowerCase() === cred.email;
  // Compare the password even when the email is wrong, so the reply time does not say which one failed.
  const passwordOk = await bcrypt.compare(String(password || ''), cred.passwordHash);

  if (!emailOk || !passwordOk) {
    cred.failedAttempts += 1;
    const locked = cred.failedAttempts >= RECOVERY_MAX_ATTEMPTS;
    if (locked) {
      cred.lockedUntil = new Date(Date.now() + RECOVERY_LOCK_MS);
      cred.failedAttempts = 0;
    }
    await cred.save();
    recordAudit({ module: 'security', entityType: 'SecurityOwnerCredential', entityId: cred._id, action: locked ? 'radar_login_locked' : 'radar_login_failed', meta: { ip: req?.ip } });
    const left = RECOVERY_MAX_ATTEMPTS - cred.failedAttempts;
    const err = new AuthError(locked ? 'Too many wrong attempts. Try again in 15 min.' : `Wrong email or password. ${left} attempt${left === 1 ? '' : 's'} left.`);
    if (locked) err.statusCode = 429;
    throw err;
  }

  cred.failedAttempts = 0;
  cred.lockedUntil = null;
  cred.lastLoginAt = new Date();
  await cred.save();

  recordAudit({ module: 'security', entityType: 'SecurityOwnerCredential', entityId: cred._id, action: 'radar_login', meta: { ip: req?.ip, tagId: String(tag._id) } });
  // If this was not the owner, they find out on every other device they are signed in on.
  notifyUser({
    userId: tag.ownerId,
    source: 'SECURITY_RADAR',
    title: 'Someone opened your Live Radar',
    message: 'Your QR recovery login was just used. If this was not you, change your recovery password in the app.',
    link: '/security',
    event: 'security:radar-login',
  }).catch(() => {});

  const token = jwt.sign({ purpose: 'security_radar', ownerId: String(tag.ownerId) }, radarSecret(), { expiresIn: RADAR_TTL });
  return { token, name: firstName(owner?.name) };
};

/** Reads a radar token: the owner's session, or a police read-only link. */
export const readRadarToken = (raw, purposes = ['security_radar']) => {
  try {
    const payload = jwt.verify(String(raw || ''), radarSecret());
    if (!purposes.includes(payload?.purpose) || !payload.ownerId) throw new Error('wrong purpose');
    return payload;
  } catch {
    throw new AuthError('Your radar session has ended. Scan your QR and sign in again.');
  }
};

// ---------- What the radar shows ----------

const point = (p, source, label) =>
  p?.lat != null && p?.lng != null ? { lat: p.lat, lng: p.lng, accuracyM: p.accuracyM ?? p.accuracy ?? null, at: p.at, source, label } : null;

export const radarView = async (ownerId, { readOnly = false } = {}) => {
  const [owner, cred, devices, familyFix, sos, scans] = await Promise.all([
    FoodUser.findById(ownerId).select('name').lean(),
    SecurityOwnerCredential.findOne({ userId: ownerId }).select('lostMode').lean(),
    SecurityDevice.find({ userId: ownerId }).sort({ lastSyncAt: -1 }).limit(5).lean(),
    SecurityFamilyLink.findOne({ memberUserId: ownerId, 'lastLocation.lat': { $ne: null } }).sort({ 'lastLocation.at': -1 }).select('lastLocation').lean(),
    SecuritySos.findOne({ userId: ownerId, lastLocation: { $ne: null } }).sort({ updatedAt: -1 }).select('lastLocation').lean(),
    SecurityScanEvent.find({ ownerId }).sort({ at: -1 }).limit(10).select('at device location locationStatus').lean(),
  ]);

  const primary = devices[0] || null;
  const trail = primary
    ? (await SecurityDeviceTrail.find({ deviceRef: primary._id }).sort({ at: -1 }).limit(TRAIL_POINTS).select('lat lng at -_id').lean()).reverse()
    : [];

  // The newest fix we have from any source, for when the phone itself never reported.
  const fallbacks = [
    point(familyFix?.lastLocation, 'family', 'Shared with family'),
    point(sos?.lastLocation, 'sos', 'Last SOS'),
  ].filter(Boolean);
  const deviceFix = primary ? point(primary.lastLocation, primary.lastLocation?.source || 'device', 'Phone') : null;
  const lastKnown = [deviceFix, ...fallbacks].filter(Boolean).sort((a, b) => new Date(b.at) - new Date(a.at))[0] || null;

  return {
    owner: { name: firstName(owner?.name) },
    readOnly,
    lostMode: Boolean(cred?.lostMode?.on),
    lostSince: cred?.lostMode?.since || null,
    lastKnown,
    devices: devices.map((d) => ({
      id: String(d._id),
      model: d.model || 'Phone',
      platform: d.platform,
      battery: d.battery,
      charging: d.charging,
      network: d.network,
      lastSyncAt: d.lastSyncAt,
      lastPingAt: readOnly ? undefined : d.lastPingAt,
      online: Boolean(d.lastSyncAt && Date.now() - new Date(d.lastSyncAt).getTime() < ONLINE_WITHIN_MS),
      location: point(d.lastLocation, d.lastLocation?.source || 'device', 'Phone'),
    })),
    trail,
    // Where their QR was scanned; the finder chose to share these.
    scans: readOnly
      ? []
      : scans.map((s) => ({ at: s.at, device: s.device, location: s.location?.lat != null ? { lat: s.location.lat, lng: s.location.lng, address: s.location.address || '' } : null })),
  };
};

// ---------- Owner actions on the radar ----------

const silentToPhones = async (ownerId, data) => {
  const tokens = await listOwnerTokens({ ownerType: 'USER', ownerId, platform: 'mobile' });
  if (!tokens.length) return { sent: 0 };
  try {
    const res = await sendPushNotification(tokens, { silent: true, data });
    return { sent: res.successCount || 0 };
  } catch (error) {
    logger.warn(`[security] radar push failed: ${error.message}`);
    return { sent: 0 };
  }
};

export const pingDevice = async (ownerId) => {
  const recent = await SecurityDevice.exists({ userId: ownerId, lastPingAt: { $gte: new Date(Date.now() - PING_EVERY_MS) } });
  if (recent) throw new ValidationError('A ping was just sent. Give the phone a few seconds to answer.');
  await SecurityDevice.updateMany({ userId: ownerId }, { $set: { lastPingAt: new Date() } });
  const result = await silentToPhones(ownerId, { type: 'security_ping', at: new Date().toISOString() });
  recordAudit({ module: 'security', entityType: 'SecurityDevice', entityId: ownerId, action: 'radar_ping', meta: result });
  return { ...result, pingedAt: new Date() };
};

export const setLostMode = async (ownerId, on) => {
  const cred = await SecurityOwnerCredential.findOneAndUpdate(
    { userId: ownerId },
    { $set: { lostMode: { on, since: on ? new Date() : null } } },
    { new: true },
  ).lean();
  await silentToPhones(ownerId, { type: 'security_lost_mode', on: on ? 'true' : 'false' });
  recordAudit({ module: 'security', entityType: 'SecurityOwnerCredential', entityId: cred?._id, action: on ? 'lost_mode_on' : 'lost_mode_off' });
  return { lostMode: Boolean(cred?.lostMode?.on), lostSince: cred?.lostMode?.since || null };
};

/** A read-only radar link for the police. It ends after 24 hours. */
export const createShareLink = async (ownerId) => {
  const token = jwt.sign({ purpose: 'security_radar_share', ownerId: String(ownerId) }, radarSecret(), { expiresIn: `${SHARE_TTL_HOURS}h` });
  recordAudit({ module: 'security', entityType: 'SecurityDevice', entityId: ownerId, action: 'radar_share_link' });
  return { token, expiresAt: new Date(Date.now() + SHARE_TTL_HOURS * 3600 * 1000) };
};

// ---------- Telemetry from the app ----------

const cleanFix = (b) => {
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (b.lat == null || b.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const accuracyM = b.accuracy == null ? null : Math.round(Number(b.accuracy));
  if (accuracyM != null && accuracyM > MAX_ACCURACY_M) return null;
  const at = b.at ? new Date(b.at) : new Date();
  if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 60_000) return null;
  return { lat, lng, accuracyM, source: b.source || 'unknown', at };
};

/** The app reports battery and (when it has one) a location. Answers with whether Lost Mode is on. */
export const recordTelemetry = async (userId, body) => {
  const fix = cleanFix(body);
  const set = {
    platform: body.platform || 'unknown',
    lastSyncAt: new Date(),
    ...(body.model ? { model: body.model } : {}),
    ...(body.battery != null ? { battery: body.battery } : {}),
    ...(body.charging != null ? { charging: body.charging } : {}),
    ...(body.network ? { network: body.network } : {}),
    ...(fix ? { lastLocation: fix } : {}),
  };
  const before = await SecurityDevice.findOneAndUpdate(
    { userId, deviceId: body.deviceId },
    { $set: set },
    { upsert: true, new: false, setDefaultsOnInsert: true },
  ).lean();

  if (fix) {
    const lastAt = before?.lastLocation?.at ? new Date(before.lastLocation.at).getTime() : 0;
    if (fix.at.getTime() - lastAt >= TRAIL_EVERY_MS) {
      const device = before || (await SecurityDevice.findOne({ userId, deviceId: body.deviceId }).select('_id').lean());
      await SecurityDeviceTrail.create({ deviceRef: device._id, ...fix });
    }
  }
  const cred = await SecurityOwnerCredential.findOne({ userId }).select('lostMode').lean();
  return { lostMode: Boolean(cred?.lostMode?.on) };
};
