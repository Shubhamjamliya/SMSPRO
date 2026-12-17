import crypto from 'crypto';
import { AuthError, NotFoundError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { getIO, rooms } from '../../../config/socket.js';
import { logger } from '../../../utils/logger.js';
import { securityConfig } from '../security.config.js';
import { SecurityFamilyLink } from '../models/securityFamilyLink.model.js';
import { SecuritySos, SecuritySosKey, SOS_TRAIL_MAX } from '../models/securitySos.model.js';
import { getSettings } from './settings.service.js';
import { notifyUser, sendSms, sendWhatsApp } from './notify.service.js';

/**
 * SOS fan-out. Recipients are every active *family* link the user is part of,
 * in both directions: the people they added, and the people who added them.
 * The SOS is the user's own choice to share, so it does not depend on the
 * per-link "sharing" switch (that one governs everyday tracking).
 */

const MAX_ACCURACY_M = 500; // SOS takes a rough fix over no fix
const FAMILY = { $in: ['family', null] };

const hashKey = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
const mapsLink = (p) => (p ? `https://maps.google.com/?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}` : '');

const emit = (userId, payload) => {
  try {
    getIO()?.to(rooms.user(userId)).emit('security:sos', payload);
  } catch (error) {
    logger.warn(`[security] sos emit failed: ${error.message}`);
  }
};

const cleanPoints = (rawPoints = []) =>
  rawPoints
    .map((p) => ({
      lat: Number(p.lat),
      lng: Number(p.lng),
      accuracyM: p.accuracy == null ? null : Math.round(Number(p.accuracy)),
      at: p.at ? new Date(p.at) : new Date(),
    }))
    .filter(
      (p) =>
        Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
        Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 &&
        (p.accuracyM == null || p.accuracyM <= MAX_ACCURACY_M) &&
        !Number.isNaN(p.at.getTime()) && p.at.getTime() <= Date.now() + 60_000,
    )
    .sort((a, b) => a.at - b.at);

/** Family links in both directions, with the name each side gave the other. */
const familyLinks = async (userId) => {
  const [asHead, asMember] = await Promise.all([
    SecurityFamilyLink.find({ headId: userId, group: FAMILY, status: 'active' }).select('memberUserId name relation').lean(),
    SecurityFamilyLink.find({ memberUserId: userId, group: FAMILY, status: 'active' }).select('headId').lean(),
  ]);
  const heads = await FoodUser.find({ _id: { $in: asMember.map((l) => l.headId) } }).select('name').lean();
  const headName = new Map(heads.map((h) => [String(h._id), h.name]));
  const byId = new Map();
  for (const l of asHead) byId.set(String(l.memberUserId), { userId: String(l.memberUserId), name: l.name, relation: l.relation });
  for (const l of asMember) {
    const id = String(l.headId);
    if (!byId.has(id)) byId.set(id, { userId: id, name: headName.get(id) || 'Family member', relation: 'added you' });
  }
  return [...byId.values()];
};

// ---------- Device key (lets the background service call without a JWT) ----------

export const armDevice = async (userId) => {
  const raw = crypto.randomBytes(32).toString('base64url');
  await SecuritySosKey.findOneAndUpdate(
    { userId },
    { $set: { keyHash: hashKey(raw), lastUsedAt: null } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { key: raw, recipients: (await familyLinks(userId)).length };
};

export const disarmDevice = async (userId) => {
  await SecuritySosKey.deleteOne({ userId });
  return { armed: false };
};

export const userIdFromKey = async (rawKey) => {
  const key = String(rawKey || '');
  if (key.length < 20) throw new AuthError('SOS is not set up on this phone');
  const row = await SecuritySosKey.findOneAndUpdate({ keyHash: hashKey(key) }, { $set: { lastUsedAt: new Date() } }).select('userId').lean();
  if (!row) throw new AuthError('SOS is not set up on this phone');
  return String(row.userId);
};

// ---------- Serialisers ----------

const serialize = (sos, person, viewerId) => {
  const mine = String(sos.userId) === String(viewerId);
  return {
    id: String(sos._id),
    mine,
    status: sos.status,
    trigger: sos.trigger,
    person: person
      ? { name: person.name || 'Family member', phone: mine ? undefined : person.phone || '', photoUrl: person.profileImage || '' }
      : null,
    lastLocation: sos.lastLocation || null,
    mapsLink: mapsLink(sos.lastLocation),
    trail: (sos.trail || []).map((p) => ({ lat: p.lat, lng: p.lng, at: p.at })),
    recipients: sos.recipientIds?.length || 0,
    startedAt: sos.createdAt,
    resolvedAt: sos.resolvedAt,
  };
};

// ---------- Fan-out ----------

const sendTexts = async (sos, person, recipients) => {
  const settings = await getSettings();
  const link = mapsLink(sos.lastLocation) || 'open the SMSPRO app';
  const name = person?.name || 'A family member';
  const phones = await FoodUser.find({ _id: { $in: recipients } }).select('phone').lean();
  for (const r of phones) {
    if (settings.channels?.whatsapp !== false) {
      const res = await sendWhatsApp(r.phone, [name, link], securityConfig.whatsapp.sosTemplate);
      if (res.status === 'failed') logger.warn(`[security] sos whatsapp failed: ${res.reason}`);
    }
    if (settings.channels?.sms !== false) {
      const res = await sendSms(r.phone, `SOS from ${name}: they need help. Location: ${link} - SMSPRO`, securityConfig.sms.sosTemplateId);
      if (res.status === 'failed') logger.warn(`[security] sos sms failed: ${res.reason}`);
    }
  }
};

const announce = async (sos) => {
  const person = await FoodUser.findById(sos.userId).select('name phone profileImage').lean();
  const name = firstName(person?.name) || 'A family member';
  await Promise.all(
    sos.recipientIds.map((rid) =>
      notifyUser({
        userId: rid,
        source: 'SECURITY_SOS',
        title: `🚨 SOS from ${name}`,
        message: `${name} needs help. Tap to see their live location.`,
        link: `/security/sos/${sos._id}`,
        event: 'security:sos',
        payload: { sosId: String(sos._id), type: 'started', name },
      }).catch((error) => logger.warn(`[security] sos notify failed: ${error.message}`)),
    ),
  );
  await sendTexts(sos, person, sos.recipientIds);
};

// ---------- Owner actions ----------

const applyPoints = async (sosId, points) => {
  if (!points.length) return null;
  return SecuritySos.findOneAndUpdate(
    { _id: sosId, status: 'active' },
    {
      $set: { lastLocation: points[points.length - 1] },
      $push: { trail: { $each: points, $slice: -SOS_TRAIL_MAX } },
    },
    { new: true },
  ).lean();
};

/** Start an SOS, or return the one already open. */
export const triggerSos = async (userId, { lat, lng, accuracy, trigger = 'button' } = {}, reqUser = null) => {
  const points = lat != null && lng != null ? cleanPoints([{ lat, lng, accuracy }]) : [];
  const open = await SecuritySos.findOne({ userId, status: 'active' }).lean();
  if (open) {
    const updated = (await applyPoints(open._id, points)) || open;
    return { ...serialize(updated, null, userId), created: false };
  }

  const recipients = (await familyLinks(userId)).map((r) => r.userId);
  let sos;
  try {
    sos = await SecuritySos.create({
      userId,
      trigger,
      recipientIds: recipients,
      lastLocation: points[points.length - 1] || null,
      trail: points,
    });
  } catch (error) {
    // Two triggers raced (button + volume keys): the other one won.
    if (error?.code === 11000) {
      const existing = await SecuritySos.findOne({ userId, status: 'active' }).lean();
      if (existing) return { ...serialize(existing, null, userId), created: false };
    }
    throw error;
  }

  announce(sos.toObject()).catch((error) => logger.error(`[security] sos fan-out failed: ${error.message}`));
  recordAudit({ module: 'security', entityType: 'SecuritySos', entityId: sos._id, action: 'trigger', meta: { trigger, recipients: recipients.length }, reqUser });
  return { ...serialize(sos.toObject(), null, userId), created: true };
};

/** Live points while the SOS is open. `active: false` tells the phone to stop. */
export const addSosLocations = async (userId, sosId, rawPoints) => {
  const sos = await SecuritySos.findOne({ _id: sosId, userId }).select('status recipientIds').lean();
  if (!sos) throw new NotFoundError('SOS not found');
  if (sos.status !== 'active') return { active: false };
  const points = cleanPoints(rawPoints);
  const updated = await applyPoints(sosId, points);
  if (updated?.lastLocation) {
    const p = updated.lastLocation;
    for (const rid of sos.recipientIds) emit(rid, { sosId: String(sosId), type: 'position', lat: p.lat, lng: p.lng, accuracyM: p.accuracyM, at: p.at });
  }
  return { active: true, accepted: points.length };
};

/** "I'm safe". */
export const resolveSos = async (userId, sosId, reqUser = null) => {
  const sos = await SecuritySos.findOneAndUpdate(
    { _id: sosId, userId, status: 'active' },
    { $set: { status: 'resolved', resolvedAt: new Date() } },
    { new: true },
  ).lean();
  if (!sos) {
    const exists = await SecuritySos.exists({ _id: sosId, userId });
    if (!exists) throw new NotFoundError('SOS not found');
    return { resolved: true };
  }
  const person = await FoodUser.findById(userId).select('name').lean();
  const name = firstName(person?.name) || 'Your family member';
  for (const rid of sos.recipientIds) {
    notifyUser({
      userId: rid,
      source: 'SECURITY_SOS',
      title: `${name} is safe`,
      message: `${name} marked themselves safe and stopped sharing their SOS location.`,
      link: `/security/sos/${sos._id}`,
      event: 'security:sos',
      payload: { sosId: String(sos._id), type: 'resolved', name },
    }).catch(() => {});
  }
  recordAudit({ module: 'security', entityType: 'SecuritySos', entityId: sos._id, action: 'resolve', reqUser });
  return { resolved: true };
};

// ---------- Reads ----------

/** The SOS settings page: is this phone armed, who gets alerts, is an SOS open. */
export const getMySos = async (userId) => {
  const [key, recipients, active] = await Promise.all([
    SecuritySosKey.exists({ userId }),
    familyLinks(userId),
    SecuritySos.findOne({ userId, status: 'active' }).lean(),
  ]);
  return {
    armedOnServer: Boolean(key),
    recipients,
    active: active ? serialize(active, null, userId) : null,
  };
};

/** Open SOS alerts from family, for the banner on the QR Security home. */
export const listIncomingSos = async (userId) => {
  const rows = await SecuritySos.find({ recipientIds: userId, status: 'active' }).sort({ createdAt: -1 }).select('-trail').lean();
  const people = await FoodUser.find({ _id: { $in: rows.map((r) => r.userId) } }).select('name phone profileImage').lean();
  const byId = new Map(people.map((p) => [String(p._id), p]));
  return { sos: rows.map((r) => serialize(r, byId.get(String(r.userId)), userId)) };
};

export const getSos = async (viewerId, sosId) => {
  const sos = await SecuritySos.findOne({ _id: sosId, $or: [{ userId: viewerId }, { recipientIds: viewerId }] }).lean();
  if (!sos) throw new NotFoundError('SOS not found');
  const person = await FoodUser.findById(sos.userId).select('name phone profileImage').lean();
  return serialize(sos, person, viewerId);
};
