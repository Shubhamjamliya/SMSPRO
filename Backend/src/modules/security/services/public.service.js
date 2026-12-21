import { logger } from '../../../utils/logger.js';
import { isModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { SecurityTag, isTagApproved } from '../models/securityTag.model.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { SecurityScanEvent } from '../models/securityScanEvent.model.js';
import { SecurityAlert } from '../models/securityAlert.model.js';
import { SecurityDriverLink } from '../models/securityDriverLink.model.js';
import { SecurityDutySession } from '../models/securityDutySession.model.js';
import { SecurityRegistration } from '../models/securityRegistration.model.js';
import { SecurityOrg } from '../models/securityOrg.model.js';
import { SecurityOrgMember } from '../models/securityOrgMember.model.js';
import { SecurityOrgEvent } from '../models/securityOrgEvent.model.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { reverseGeocode } from '../../../core/location/location.service.js';
import { notifyAdminsSafely } from '../../../core/notifications/firebase.service.js';
import { uploadImageBuffer } from '../../../services/cloudinary.service.js';
import sharp from 'sharp';
import { isMaskingConfigured } from '../security.config.js';
import { bridgeCall } from './masking.service.js';
import { normalizeTagCode, isWellFormedTagCode, formatTagCode, hashValue, normalizePhone, phoneVariants } from '../utils/code.util.js';
import { getSettings, reasonsForAssetType, listReasons, nextSequence } from './settings.service.js';
import { dispatchAlert, notifyUser, sendSms, sendWhatsApp } from './notify.service.js';
import { getIO, rooms } from '../../../config/socket.js';

/**
 * The public, unauthenticated surface: what a stranger sees when they scan.
 *
 * The person who scans sees the contact details the owner entered for that QR
 * (name, address, father/mother name, vehicle number) and a Call button on the
 * owner's number. Number masking is planned to replace the real number.
 *
 * Every scan is logged for safety monitoring (time, device, IP, and the exact
 * location when the scanner allows it) and the owner is notified.
 */

const TYPE_TITLES = { self: 'Person', vehicle: 'Vehicle', person: 'Family member', item: 'Item' };
const DEDUPE_WINDOW_MS = 2 * 60 * 1000;
const IP_ALERTS_PER_HOUR = 5;

const fingerprint = (req) => ({
  ipHash: hashValue(req.ip),
  uaHash: hashValue(req.get('user-agent') || ''),
});

/** Inactive, unknown and malformed codes all look the same from outside. */
const INACTIVE = { state: 'inactive' };

/** A QR still waiting for admin approval behaves exactly like an unknown one. */
const resolveTag = async (rawCode) => {
  const code = normalizeTagCode(rawCode);
  if (!isWellFormedTagCode(code)) return null;
  const tag = await SecurityTag.findOne({ code }).lean();
  return tag && isTagApproved(tag) ? tag : null;
};

const VEHICLE_KINDS = { car: 'Car', bike: 'Bike', scooter: 'Scooter', other: 'Vehicle' };
const NOTIFY_DELAY_MS = 20 * 1000; // wait this long for the scanner's location before notifying without it
const LOCATION_WINDOW_MS = 15 * 60 * 1000;
const REPEAT_SCAN_QUIET_MS = 10 * 60 * 1000; // same device rescanning: one notification
const TZ = process.env.SECURITY_STATS_TZ || 'Asia/Kolkata';

/** "Android · Chrome". Good enough to tell devices apart in the admin list. */
const describeDevice = (ua = '') => {
  const os = /Android/i.test(ua) ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua) ? 'iOS'
    : /Windows/i.test(ua) ? 'Windows'
    : /Mac OS X/i.test(ua) ? 'Mac'
    : /Linux/i.test(ua) ? 'Linux' : 'Unknown';
  const browser = /SamsungBrowser/i.test(ua) ? 'Samsung Internet'
    : /Edg\//i.test(ua) ? 'Edge'
    : /OPR\//i.test(ua) ? 'Opera'
    : /CriOS|Chrome\//i.test(ua) ? 'Chrome'
    : /FxiOS|Firefox\//i.test(ua) ? 'Firefox'
    : /Safari\//i.test(ua) ? 'Safari' : 'Browser';
  return `${os} · ${browser}`;
};

/** Rows of what the scanner sees, per kind of QR. Empty values are dropped. */
const publicDetails = (asset, { masked = false } = {}) => {
  const c = asset.contact || {};
  const rows = {
    item: [['Item', asset.label], ['Owner', c.name], ['Address', c.address]],
    person: [['Name', asset.label], ["Father's name", c.fatherName], ["Mother's name", c.motherName], ['Address', c.address]],
    vehicle: [['Vehicle type', VEHICLE_KINDS[asset.vehicle?.kind] || 'Vehicle'], ['Vehicle number', asset.vehicle?.plateNo], ['Owner', c.name], ['Mobile number', c.phone]],
    self: [['Name', c.name || asset.label], ['Address', c.address]],
  }[asset.type] || [];
  return rows
    .filter(([label, value]) => value && !(masked && label === 'Mobile number'))
    .map(([label, value]) => ({ label, value }));
};

/** How the Call button works right now: the real number, or a masked bridge call. */
const callInfo = (phone, settings) => {
  if (!phone) return { callPhone: '', canCall: false, masked: false };
  if (settings.masking?.enabled) return { callPhone: '', canCall: isMaskingConfigured(), masked: true };
  return { callPhone: phone, canCall: true, masked: false };
};

/** Which emergency button the scan page offers, if any. */
const EMERGENCY = {
  person: { key: 'emergency_found_alone', label: 'Child found alone' },
  self: { key: 'emergency_medical', label: 'Medical emergency' },
};

const hasMedical = (asset) => Object.values(asset.medical || {}).some((v) => String(v || '').trim());
const publicMedical = (asset) => {
  const m = asset.medical || {};
  return [
    ['Blood group', m.bloodGroup],
    ['Allergies', m.allergies],
    ['Medical conditions', m.conditions],
    ['Medicines', m.medications],
  ].filter(([, v]) => v).map(([label, value]) => ({ label, value }));
};

const SUSPICIOUS_WINDOW_MS = 30 * 60 * 1000;
const SUSPICIOUS_DEVICES = 4; // distinct devices scanning one QR inside the window
const SUSPICIOUS_DISTANCE_KM = 5; // two located scans this far apart inside an hour

const distanceKm = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

/**
 * A QR scanned by many phones, or from places far apart, in a short time can
 * mean a lost child being moved around or a copied sticker. Flags the scan,
 * and tells the owner and the admins (at most once an hour per QR).
 */
const checkSuspicious = async (scanId) => {
  const scan = await SecurityScanEvent.findById(scanId).lean();
  if (!scan?.assetId || scan.suspicious) return;
  const since = new Date(Date.now() - SUSPICIOUS_WINDOW_MS);
  let reason = '';

  const devices = await SecurityScanEvent.distinct('ipHash', { tagId: scan.tagId, at: { $gte: since } });
  if (devices.length >= SUSPICIOUS_DEVICES) reason = `Scanned by ${devices.length} different phones in 30 minutes`;

  if (!reason && scan.location?.lat != null) {
    const others = await SecurityScanEvent.find({
      tagId: scan.tagId,
      _id: { $ne: scan._id },
      locationStatus: 'shared',
      at: { $gte: new Date(Date.now() - 2 * SUSPICIOUS_WINDOW_MS) },
    }).select('location').lean();
    const far = others.find((o) => distanceKm(o.location, scan.location) >= SUSPICIOUS_DISTANCE_KM);
    if (far) reason = `Scanned ${Math.round(distanceKm(far.location, scan.location))} km apart within an hour`;
  }
  if (!reason) return;

  await SecurityScanEvent.updateOne({ _id: scan._id }, { $set: { suspicious: true, suspiciousReason: reason } });
  const alreadyTold = await SecurityScanEvent.exists({
    _id: { $ne: scan._id },
    tagId: scan.tagId,
    suspicious: true,
    at: { $gte: new Date(Date.now() - 60 * 60 * 1000) },
  });
  if (alreadyTold) return;

  const asset = await SecurityAsset.findById(scan.assetId).select('label type').lean();
  if (!asset) return;
  const title = `⚠️ Unusual activity on "${asset.label}"`;
  await notifyUser({
    userId: scan.ownerId,
    source: 'SECURITY_SCAN',
    title,
    message: `${reason}. Open the app to see where it was scanned.`,
    link: `/security/tags/${asset._id}`,
    event: 'security:scan',
    payload: { assetId: String(asset._id), scanId: String(scan._id), suspicious: 'true' },
  }).catch(() => {});
  notifyAdminsSafely({
    title: `QR Security: ${title}`,
    body: `${reason} (${asset.type}). See Scan monitoring.`,
    data: { link: '/admin/security/scans?suspicious=true', module: 'security' },
  }).catch(() => {});
};

/**
 * A photo from the person who scanned, sent as a data URL. Re-encoded (which
 * also drops EXIF, including any GPS the phone wrote into it) before storing.
 */
const savePhoto = async (dataUrl) => {
  if (!dataUrl) return '';
  const m = String(dataUrl).match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw Object.assign(new Error('That photo could not be read'), { statusCode: 422 });
  const raw = Buffer.from(m[2], 'base64');
  if (raw.length > 1.5 * 1024 * 1024) throw Object.assign(new Error('The photo is too large'), { statusCode: 422 });
  const clean = await sharp(raw).rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  return uploadImageBuffer(clean, 'security/scans');
};

const recordScan = async ({ tag, asset = null, ownerId = null, req, scannerUserId }) => {
  const { ipHash, uaHash } = fingerprint(req);
  const userAgent = String(req.get('user-agent') || '').slice(0, 400);
  const scan = await SecurityScanEvent.create({
    tagId: tag._id,
    assetId: asset?._id || null,
    ownerId,
    tagState: tag.status,
    // ID-card QRs carry their organisation and member on the tag itself.
    orgId: tag.orgId || null,
    orgMemberId: tag.orgMemberId || null,
    ipHash,
    uaHash,
    ip: req.ip || '',
    userAgent,
    device: describeDevice(userAgent),
    scannerUserId: scannerUserId || null,
  });
  SecurityTag.updateOne({ _id: tag._id }, { $inc: { scanCount: 1 }, $set: { lastScannedAt: scan.at } }).catch(() => {});
  // Location may never come (denied, closed tab): notify without it after a short wait.
  if (ownerId) {
    setTimeout(() => notifyOwnerOfScan(scan._id).catch((e) => logger.warn(`[security] scan notify failed: ${e.message}`)), NOTIFY_DELAY_MS).unref?.();
    checkSuspicious(scan._id).catch((e) => logger.warn(`[security] suspicious check failed: ${e.message}`));
  }
  return String(scan._id);
};

const mapsUrl = (lat, lng) => `https://maps.google.com/?q=${lat},${lng}`;

/** One notification per scan, sent once: with the location if it arrived in time. */
const notifyOwnerOfScan = async (scanId) => {
  const scan = await SecurityScanEvent.findOneAndUpdate(
    { _id: scanId, ownerNotifiedAt: null, ownerId: { $ne: null } },
    { $set: { ownerNotifiedAt: new Date() } },
    { new: true },
  ).lean();
  if (!scan) return;

  // The same phone rescanning within minutes, with nothing new to say, is not news.
  const recent = await SecurityScanEvent.exists({
    _id: { $ne: scan._id },
    tagId: scan.tagId,
    ipHash: scan.ipHash,
    ownerNotifiedAt: { $gte: new Date(Date.now() - REPEAT_SCAN_QUIET_MS) },
  });
  if (recent && scan.locationStatus !== 'shared') return;

  const asset = await SecurityAsset.findById(scan.assetId).select('label type lost').lean();
  if (!asset) return;
  const when = new Date(scan.at).toLocaleString('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' });
  const loc = scan.location?.lat != null
    ? `Location: ${scan.location.address || mapsUrl(scan.location.lat, scan.location.lng)}`
    : 'The person did not share their location.';
  await notifyUser({
    userId: scan.ownerId,
    source: 'SECURITY_SCAN',
    title: asset.lost?.on ? `🚨 Your lost "${asset.label}" was scanned` : `Your QR "${asset.label}" was scanned`,
    message: `${when} · ${scan.device}. ${loc}`,
    link: `/security/tags/${asset._id}`,
    event: 'security:scan',
    payload: {
      assetId: String(asset._id),
      scanId: String(scan._id),
      at: new Date(scan.at).toISOString(),
      ...(scan.location?.lat != null ? { lat: scan.location.lat, lng: scan.location.lng, mapUrl: mapsUrl(scan.location.lat, scan.location.lng) } : {}),
    },
  });
};

// ---------- School / office ID cards ----------

const ORG_TITLES = { student: 'Student', teacher: 'Teacher', employee: 'Employee' };
const ORG_EMERGENCY = {
  student: { key: 'emergency_found_alone', label: 'Child found alone' },
  teacher: { key: 'emergency_medical', label: 'Medical emergency' },
  employee: { key: 'emergency_medical', label: 'Medical emergency' },
};

/**
 * The card's organisation (active) and member, or null. A member who has left
 * is still found: their tag is paused, and the scan page says so.
 */
const loadOrgCard = async (tag) => {
  const [org, member] = await Promise.all([
    SecurityOrg.findOne({ _id: tag.orgId, status: 'active' }).lean(),
    SecurityOrgMember.findById(tag.orgMemberId).lean(),
  ]);
  return org && member ? { org, member } : null;
};

const orgDetails = (org, member) =>
  (member.kind === 'student'
    ? [['Class', [member.group, member.subGroup].filter(Boolean).join(' - ')], ['School', org.name]]
    : [['Department', member.group], ['Designation', member.subGroup], [org.type === 'school' ? 'School' : 'Company', org.name]]
  ).filter(([, value]) => value).map(([label, value]) => ({ label, value }));

/**
 * Who a scanner can call from an ID card. The school / office number is shown
 * as is (or bridged when masking is on). A parent's number is never shown to a
 * stranger: it is offered only as a masked call.
 */
const orgCalls = (org, member, settings) => {
  const calls = [];
  const school = callInfo(org.phone, settings);
  if (school.canCall) calls.push({ target: 'school', label: org.type === 'school' ? 'Call school' : 'Call office', ...school });
  const parent = member.guardians?.[0];
  if (parent?.phone && settings.masking?.enabled && isMaskingConfigured()) {
    calls.push({ target: 'parent', label: member.kind === 'student' ? 'Call parent' : 'Call emergency contact', callPhone: '', canCall: true, masked: true });
  }
  return calls;
};

/** The first call option also fills the page's main Call button fields. */
const primaryCall = (calls) =>
  calls[0] ? { callPhone: calls[0].callPhone, canCall: calls[0].canCall, masked: calls[0].masked } : { callPhone: '', canCall: false, masked: false };

const orgPublicTag = async ({ tag, ident, brand, settings, req, scannerUserId }) => {
  const card = await loadOrgCard(tag);
  if (!card) return { ...INACTIVE, ...brand };
  const { org, member } = card;
  if (tag.status === 'paused') return { state: 'paused', type: 'org', typeTitle: ORG_TITLES[member.kind], ...brand };

  const scanId = await recordScan({ tag, req, scannerUserId });
  const calls = orgCalls(org, member, settings);
  const kind = ORG_EMERGENCY[member.kind];
  return {
    state: 'active',
    ...ident,
    type: 'org',
    orgType: org.type,
    memberKind: member.kind,
    typeTitle: ORG_TITLES[member.kind],
    label: member.name,
    photoUrl: member.photoUrl || '',
    org: { name: org.name, logoUrl: org.logoUrl || '' },
    details: orgDetails(org, member),
    calls,
    ...primaryCall(calls),
    emergency: kind ? { label: kind.label, hasMedical: Boolean(member.bloodGroup || member.medicalNotes) } : null,
    scanId,
    reasons: [],
    ...brand,
  };
};

const indiaDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: TZ });

const orgEmergencyResponse = (org, member, settings) => {
  const calls = orgCalls(org, member, settings);
  return {
    sent: true,
    medical: [['Blood group', member.bloodGroup], ['Medical notes', member.medicalNotes]]
      .filter(([, v]) => v)
      .map(([label, value]) => ({ label, value })),
    calls,
    ...primaryCall(calls),
  };
};

/**
 * "Child found alone" (or a staff member's medical emergency) from an ID card:
 * the parents and the school's staff hear about it at once, with where the
 * scanner is. Parents without the app get WhatsApp / SMS.
 */
const createOrgEmergency = async (tag, body, req) => {
  const card = await loadOrgCard(tag);
  const kind = card && ORG_EMERGENCY[card.member.kind];
  if (!kind) return { sent: false, error: 'This QR has no emergency option' };
  const { org, member } = card;

  const { ipHash } = fingerprint(req);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [byMember, byDevice] = await Promise.all([
    SecurityOrgEvent.countDocuments({ memberId: member._id, type: 'emergency', at: { $gte: hourAgo } }),
    SecurityOrgEvent.countDocuments({ ipHash, type: 'emergency', at: { $gte: hourAgo } }),
  ]);
  const settings = await getSettings();
  const response = orgEmergencyResponse(org, member, settings);
  if (byMember >= EMERGENCIES_PER_HOUR || byDevice >= EMERGENCIES_PER_HOUR) return { ...response, repeat: true };

  const hasLoc = body.lat != null && body.lng != null;
  const point = hasLoc ? { lat: body.lat, lng: body.lng, accuracy: body.accuracy ?? undefined, at: new Date() } : undefined;
  const event = await SecurityOrgEvent.create({
    orgId: org._id,
    memberId: member._id,
    type: 'emergency',
    day: indiaDay(),
    note: [kind.label, body.note].filter(Boolean).join(' — ').slice(0, 280),
    location: point,
    trail: point ? [point] : [],
    ipHash,
  });
  SecurityTag.updateOne({ _id: tag._id }, { $inc: { alertCount: 1 } }).catch(() => {});
  if (body.scanId) SecurityScanEvent.updateOne({ _id: body.scanId, tagId: tag._id }, { $set: { resultedInAlert: true } }).catch(() => {});

  setImmediate(() => {
    dispatchOrgEmergency({ org, member, kind, event, where: hasLoc ? mapsUrl(body.lat, body.lng) : 'no location shared', settings }).catch((error) =>
      logger.error(`[security] org emergency dispatch failed for ${event._id}: ${error.message}`),
    );
  });
  return { ...response, alertId: String(event._id) };
};

const dispatchOrgEmergency = async ({ org, member, kind, event, where, settings }) => {
  const guardianPhones = [...new Set((member.guardians || []).map((g) => normalizePhone(g.phone)).filter(Boolean))];
  const staff = (org.staff || []).filter((s) => s.role !== 'driver');
  const users = await FoodUser.find({ phone: { $in: [...guardianPhones, ...staff.map((s) => s.phone)].flatMap(phoneVariants) } })
    .select('_id phone')
    .lean();
  const userByPhone = new Map(users.map((u) => [normalizePhone(u.phone), String(u._id)]));
  const payload = { orgEventId: String(event._id), orgId: String(org._id), memberId: String(member._id), severity: 'critical' };
  const title = `🚨 ${kind.label}: ${member.name}`;

  for (const phone of guardianPhones) {
    const userId = userByPhone.get(phone);
    if (userId) {
      await notifyUser({
        userId,
        source: 'SECURITY_ALERT',
        title,
        message: `Someone scanned ${member.name}'s ${org.name} ID card and raised an emergency. ${where}`,
        link: '/security/alerts',
        event: 'security:alert',
        payload,
      });
    }
    // Parents without the app (most of them, at first) still have to hear about it.
    if (settings.channels?.whatsapp) await sendWhatsApp(phone, [member.name, kind.label, where]);
    if (settings.channels?.sms) {
      await sendSms(phone, `Alert from ${settings.publicPage?.brandName || 'QR Security'}: ${member.name} - ${kind.label}. Location: ${where}`);
    }
  }

  const staffIds = new Set(staff.map((s) => (s.userId ? String(s.userId) : userByPhone.get(s.phone))).filter(Boolean));
  for (const userId of staffIds) {
    await notifyUser({
      userId,
      source: 'SECURITY_ALERT',
      title,
      message: `${[member.group, member.subGroup].filter(Boolean).join('-') || org.name} · ID card scanned with an emergency. ${where}`,
      link: '/security/alerts',
      event: 'security:alert',
      payload,
    });
  }

  notifyAdminsSafely({
    title: `🚨 QR Security: ${kind.label}`,
    body: `${member.name} (${org.name}) — ${where}`,
    data: { link: '/admin/security/alerts', module: 'security' },
  }).catch(() => {});
};

export const getPublicTag = async (rawCode, req, { scannerUserId = null } = {}) => {
  const settings = await getSettings();
  const brand = { brandName: settings.publicPage?.brandName, supportText: settings.publicPage?.supportText };

  // A printed sticker must never land on a confusing error; a switched-off
  // module gets a calm "unavailable" page instead.
  if (!(await isModuleEnabled('security'))) return { state: 'unavailable', ...brand };

  const code = normalizeTagCode(rawCode);
  const tag = isWellFormedTagCode(code) ? await SecurityTag.findOne({ code }).lean() : null;
  if (!tag || tag.status === 'revoked') return { ...INACTIVE, ...brand };
  const ident = { code: tag.code, displayCode: formatTagCode(tag.code) };

  // A blank printed QR: the scanner is offered to make it theirs.
  if (tag.status === 'unassigned') {
    const scanId = await recordScan({ tag, req, scannerUserId });
    return { state: 'unclaimed', ...ident, scanId, ...brand };
  }

  // Held for a personal-QR request. Once approved it already works, even before
  // the person has signed up and the QR is moved to their account.
  if (tag.status === 'reserved') {
    const reg = tag.registrationId ? await SecurityRegistration.findById(tag.registrationId).lean() : null;
    const scanId = await recordScan({ tag, req, scannerUserId });
    if (reg?.status !== 'approved') return { state: 'pending', ...ident, scanId, ...brand };
    return {
      state: 'active',
      ...ident,
      type: 'self',
      typeTitle: TYPE_TITLES.self,
      label: reg.name,
      details: [{ label: 'Name', value: reg.name }, { label: 'Address', value: reg.address }],
      ...callInfo(reg.phone, settings),
      reasons: [],
      scanId,
      ...brand,
    };
  }

  if (!isTagApproved(tag)) return { ...INACTIVE, ...brand };
  if (tag.orgMemberId) return orgPublicTag({ tag, ident, brand, settings, req, scannerUserId });

  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).lean();
  if (!asset) return { ...INACTIVE, ...brand };

  if (tag.status === 'paused') {
    return { state: 'paused', type: asset.type, typeTitle: TYPE_TITLES[asset.type], ...brand };
  }

  const scanId = await recordScan({ tag, asset, ownerId: tag.ownerId, req, scannerUserId });
  const reasons = await reasonsForAssetType(asset.type);
  const masked = Boolean(settings.masking?.enabled);
  return {
    state: 'active',
    ...ident,
    type: asset.type,
    typeTitle: TYPE_TITLES[asset.type],
    label: asset.label,
    photoUrl: asset.photoUrl || '',
    details: publicDetails(asset, { masked }),
    // Only a number the owner entered for this QR; tags made before contact
    // details existed show no Call button until the owner adds one.
    ...callInfo(asset.contact?.phone || '', settings),
    lost: asset.lost?.on ? { message: asset.lost.message || '', reward: asset.lost.reward || '', since: asset.lost.since } : null,
    // Medical details are not sent here; only the emergency call below returns them.
    emergency: EMERGENCY[asset.type] ? { label: EMERGENCY[asset.type].label, hasMedical: hasMedical(asset) } : null,
    scanId,
    reasons: reasons.map((r) => ({
      key: r.key,
      label: r.label,
      hint: r.hint,
      emoji: r.emoji,
      severity: r.severity,
      noteRequired: r.noteRequired,
    })),
    ...brand,
  };
};

/**
 * The scanner's browser reports where they are (or that they said no). Accepted
 * once per scan, from the same device, within a few minutes of the scan.
 */
export const recordScanLocation = async (scanId, body, req) => {
  const { ipHash } = fingerprint(req);
  const filter = { _id: scanId, ipHash, locationStatus: 'pending', at: { $gte: new Date(Date.now() - LOCATION_WINDOW_MS) } };
  if (body.status !== 'shared') {
    const scan = await SecurityScanEvent.findOneAndUpdate(filter, { $set: { locationStatus: body.status } }, { new: true }).lean();
    // Nothing more is coming, so the owner need not wait for the fallback timer.
    if (scan?.ownerId) notifyOwnerOfScan(scan._id).catch((e) => logger.warn(`[security] scan notify failed: ${e.message}`));
    return { saved: Boolean(scan) };
  }
  const scan = await SecurityScanEvent.findOneAndUpdate(
    filter,
    { $set: { locationStatus: 'shared', location: { lat: body.lat, lng: body.lng, accuracy: body.accuracy ?? undefined, at: new Date() } } },
    { new: true },
  ).lean();
  if (!scan) return { saved: false };

  // A street address reads better in the notification; the map link is the fallback.
  const address = await Promise.race([
    reverseGeocode(body.lat, body.lng).then((a) => a?.formattedAddress || '').catch(() => ''),
    new Promise((resolve) => setTimeout(() => resolve(''), 4000)),
  ]);
  if (address) await SecurityScanEvent.updateOne({ _id: scan._id }, { $set: { 'location.address': address } });

  if (scan.ownerId) {
    notifyOwnerOfScan(scan._id).catch((e) => logger.warn(`[security] scan notify failed: ${e.message}`));
    checkSuspicious(scan._id).catch((e) => logger.warn(`[security] suspicious check failed: ${e.message}`));
  }
  return { saved: true };
};

export const createPublicAlert = async (rawCode, body, req) => {
  // Honeypot: a hidden field only bots fill in. Pretend it worked.
  if (body.website) return { sent: true };

  if (!(await isModuleEnabled('security'))) return { sent: false, state: 'unavailable' };

  const tag = await resolveTag(rawCode);
  if (!tag || tag.status !== 'active') return { sent: false, state: tag?.status === 'paused' ? 'paused' : 'inactive' };

  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).lean();
  if (!asset) return { sent: false, state: 'inactive' };

  const reason = (await listReasons()).find((r) => r.key === body.reasonKey && r.assetTypes.includes(asset.type));
  if (!reason) return { sent: false, error: 'Please choose a reason' };
  const note = String(body.note || '').trim();
  if (reason.noteRequired && note.length < 3) return { sent: false, error: 'Please add a short note' };

  const { ipHash } = fingerprint(req);
  const settings = await getSettings();

  // Idempotent retry: same key → same answer, no second alert.
  if (body.idemKey) {
    const existing = await SecurityAlert.findOne({ tagId: tag._id, idemKey: body.idemKey }).select('_id').lean();
    if (existing) return { sent: true };
  }

  // Same tag, same reason, same scanner within two minutes = one alert.
  const duplicate = await SecurityAlert.exists({
    tagId: tag._id,
    reasonKey: reason.key,
    ipHash,
    createdAt: { $gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
  });
  if (duplicate) return { sent: true };

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [tagAlertsLastHour, ipAlertsLastHour] = await Promise.all([
    SecurityAlert.countDocuments({ tagId: tag._id, createdAt: { $gte: hourAgo } }),
    SecurityAlert.countDocuments({ ipHash, createdAt: { $gte: hourAgo } }),
  ]);
  if (tagAlertsLastHour >= settings.limits.maxAlertsPerTagPerHour) {
    return { sent: false, error: 'The owner has already been alerted several times. Please try again later.' };
  }
  if (ipAlertsLastHour >= IP_ALERTS_PER_HOUR) {
    return { sent: false, error: 'Too many alerts from this device. Please try again later.' };
  }

  let photoUrl = '';
  try {
    photoUrl = await savePhoto(body.photo);
  } catch (error) {
    return { sent: false, error: error.message || 'That photo could not be uploaded' };
  }

  let alert;
  try {
    alert = await SecurityAlert.create({
      alertNo: await nextSequence('security_alert', 'ALT'),
      tagId: tag._id,
      assetId: asset._id,
      ownerId: tag.ownerId,
      reasonKey: reason.key,
      reasonLabel: reason.label,
      severity: reason.severity,
      note: note.slice(0, 280),
      photoUrl,
      location: body.lat != null && body.lng != null ? { lat: body.lat, lng: body.lng, accuracy: body.accuracy ?? undefined, at: new Date() } : undefined,
      ipHash,
      idemKey: body.idemKey || undefined,
    });
  } catch (error) {
    if (error?.code === 11000) return { sent: true }; // concurrent retry with the same key
    throw error;
  }

  SecurityTag.updateOne({ _id: tag._id }, { $inc: { alertCount: 1 } }).catch(() => {});
  SecurityScanEvent.findOneAndUpdate(
    { tagId: tag._id, ipHash, resultedInAlert: false },
    { $set: { resultedInAlert: true } },
    { sort: { at: -1 } },
  ).catch(() => {});

  // Vehicles: also tell whoever is driving it right now.
  let onDutyDriverIds = [];
  if (asset.type === 'vehicle' && asset.alertPrefs?.notifyOnDutyDriver !== false) {
    const sessions = await SecurityDutySession.find({ vehicleAssetId: asset._id, endedAt: null }).select('driverUserId linkId').lean();
    const activeLinks = await SecurityDriverLink.find({ _id: { $in: sessions.map((s) => s.linkId) }, status: 'active' }).select('_id').lean();
    const ok = new Set(activeLinks.map((l) => String(l._id)));
    onDutyDriverIds = sessions.filter((s) => ok.has(String(s.linkId))).map((s) => String(s.driverUserId));
  }

  // Fan-out runs after we answer, so a slow SMS gateway never delays the scanner.
  setImmediate(() => {
    dispatchAlert({ alert: alert.toObject(), asset, onDutyDriverIds }).catch((error) =>
      logger.error(`[security] alert dispatch failed for ${alert.alertNo}: ${error.message}`),
    );
  });

  return { sent: true, severity: reason.severity };
};

// ---------- Masked call ----------

const CALLS_PER_DEVICE_PER_HOUR = 3;
const CALLS_PER_TAG_PER_HOUR = 8;

/**
 * Number masking is on: the scanner gives their number, the provider rings
 * them and connects them to the owner. Neither sees the other's number.
 */
export const requestMaskedCall = async (rawCode, { phone, scanId, target = 'owner' }, req) => {
  const settings = await getSettings();
  if (!settings.masking?.enabled) return { ok: false, error: 'Calling through us is switched off.' };
  if (!isMaskingConfigured()) return { ok: false, error: 'Calling is unavailable right now. Please send a message instead.' };

  const tag = await resolveTag(rawCode);
  let ownerPhone = '';
  if (tag?.status === 'active' && tag.orgMemberId) {
    const card = await loadOrgCard(tag);
    if (card && target === 'parent') ownerPhone = normalizePhone(card.member.guardians?.[0]?.phone);
    else if (card) ownerPhone = card.org.phone || '';
  } else if (tag?.status === 'active') {
    const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).select('contact').lean();
    ownerPhone = asset?.contact?.phone || '';
  } else if (tag?.status === 'reserved' && tag.registrationId) {
    const reg = await SecurityRegistration.findById(tag.registrationId).select('status phone').lean();
    if (reg?.status === 'approved') ownerPhone = reg.phone;
  }
  if (!ownerPhone) return { ok: false, error: 'The owner cannot take calls on this QR.' };
  if (ownerPhone === phone) return { ok: false, error: 'That is the owner\'s own number.' };

  const { ipHash } = fingerprint(req);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [byDevice, byTag] = await Promise.all([
    SecurityScanEvent.countDocuments({ ipHash, 'callRequests.at': { $gte: hourAgo } }),
    SecurityScanEvent.countDocuments({ tagId: tag._id, 'callRequests.at': { $gte: hourAgo } }),
  ]);
  if (byDevice >= CALLS_PER_DEVICE_PER_HOUR || byTag >= CALLS_PER_TAG_PER_HOUR) {
    return { ok: false, error: 'Too many call requests. Please send a message instead, or try later.' };
  }

  const result = await bridgeCall({ from: phone, to: ownerPhone });
  const entry = { phone, status: result.ok ? 'placed' : result.reason, providerId: result.providerId || '', at: new Date() };
  const linked = scanId
    ? await SecurityScanEvent.updateOne({ _id: scanId, tagId: tag._id, ipHash }, { $push: { callRequests: entry } })
    : { matchedCount: 0 };
  if (!linked.matchedCount) {
    // No scan to attach it to (old tab): keep a record anyway for monitoring and limits.
    await SecurityScanEvent.create({ tagId: tag._id, assetId: tag.assetId, ownerId: tag.ownerId, tagState: tag.status, ipHash, ip: req.ip || '', userAgent: String(req.get('user-agent') || '').slice(0, 400), device: describeDevice(req.get('user-agent') || ''), locationStatus: 'unavailable', ownerNotifiedAt: new Date(), callRequests: [entry] });
  }
  return result.ok ? { ok: true } : { ok: false, error: 'Could not connect the call. Please try again or send a message.' };
};

// ---------- Emergency (child found alone, medical emergency) ----------

const EMERGENCIES_PER_HOUR = 3;
const EMERGENCY_TRAIL_MS = 30 * 60 * 1000;

/**
 * The emergency button. The family gets an urgent alert with where this phone
 * is (push, WhatsApp and SMS); the page gets the medical details and keeps
 * sending its location for a while.
 */
export const createEmergency = async (rawCode, body, req) => {
  if (body.website) return { sent: true };
  const tag = await resolveTag(rawCode);
  if (!tag || tag.status !== 'active') return { sent: false, error: 'This QR is not active' };
  if (tag.orgMemberId) return createOrgEmergency(tag, body, req);
  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).lean();
  const kind = asset && EMERGENCY[asset.type];
  if (!kind) return { sent: false, error: 'This QR has no emergency option' };

  const { ipHash } = fingerprint(req);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [byTag, byDevice] = await Promise.all([
    SecurityAlert.countDocuments({ tagId: tag._id, kind: 'emergency', createdAt: { $gte: hourAgo } }),
    SecurityAlert.countDocuments({ ipHash, kind: 'emergency', createdAt: { $gte: hourAgo } }),
  ]);
  const settings = await getSettings();
  const response = {
    sent: true,
    medical: publicMedical(asset),
    ...callInfo(asset.contact?.phone || '', settings),
  };
  if (byTag >= EMERGENCIES_PER_HOUR || byDevice >= EMERGENCIES_PER_HOUR) return { ...response, repeat: true };

  let photoUrl = '';
  try {
    photoUrl = await savePhoto(body.photo);
  } catch {
    photoUrl = '';
  }
  const hasLoc = body.lat != null && body.lng != null;
  const parts = [];
  if (hasLoc) parts.push(`Location: ${mapsUrl(body.lat, body.lng)}`);
  if (body.note) parts.push(body.note);
  const alert = await SecurityAlert.create({
    alertNo: await nextSequence('security_alert', 'ALT'),
    tagId: tag._id,
    assetId: asset._id,
    ownerId: tag.ownerId,
    scanEventId: body.scanId || null,
    kind: 'emergency',
    reasonKey: kind.key,
    reasonLabel: kind.label,
    severity: 'critical',
    note: parts.join(' — ').slice(0, 280),
    photoUrl,
    location: hasLoc ? { lat: body.lat, lng: body.lng, accuracy: body.accuracy ?? undefined, at: new Date() } : undefined,
    trail: hasLoc ? [{ lat: body.lat, lng: body.lng, accuracy: body.accuracy ?? undefined, at: new Date() }] : [],
    ipHash,
  });
  SecurityTag.updateOne({ _id: tag._id }, { $inc: { alertCount: 1 } }).catch(() => {});
  if (body.scanId) SecurityScanEvent.updateOne({ _id: body.scanId, tagId: tag._id }, { $set: { resultedInAlert: true } }).catch(() => {});

  setImmediate(() => {
    dispatchAlert({ alert: alert.toObject(), asset }).catch((error) =>
      logger.error(`[security] emergency dispatch failed for ${alert.alertNo}: ${error.message}`),
    );
    notifyAdminsSafely({
      title: `🚨 QR Security: ${kind.label}`,
      body: `${asset.label} — ${hasLoc ? mapsUrl(body.lat, body.lng) : 'no location'}`,
      data: { link: '/admin/security/alerts', module: 'security' },
    }).catch(() => {});
  });

  return { ...response, alertId: String(alert._id) };
};

/** Live location from the page that pressed the emergency button, for half an hour. */
export const addEmergencyLocation = async (alertId, body, req) => {
  const { ipHash } = fingerprint(req);
  const point = { lat: body.lat, lng: body.lng, accuracy: body.accuracy ?? undefined, at: new Date() };
  const alert = await SecurityAlert.findOneAndUpdate(
    { _id: alertId, ipHash, kind: 'emergency', createdAt: { $gte: new Date(Date.now() - EMERGENCY_TRAIL_MS) } },
    { $set: { location: point }, $push: { trail: { $each: [point], $slice: -300 } } },
    { new: true },
  ).select('ownerId').lean();
  if (!alert) {
    // An ID-card emergency lives on the organisation's event log instead.
    const orgEvent = await SecurityOrgEvent.updateOne(
      { _id: alertId, ipHash, type: 'emergency', at: { $gte: new Date(Date.now() - EMERGENCY_TRAIL_MS) } },
      { $set: { location: point }, $push: { trail: { $each: [point], $slice: -300 } } },
    );
    return { saved: orgEvent.modifiedCount > 0 };
  }
  try {
    getIO()?.to(rooms.user(alert.ownerId)).emit('security:emergency-location', { alertId: String(alertId), ...point, mapUrl: mapsUrl(point.lat, point.lng) });
  } catch {
    /* socket optional */
  }
  return { saved: true };
};
