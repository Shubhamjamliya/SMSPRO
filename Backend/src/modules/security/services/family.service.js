import { ValidationError, NotFoundError, ForbiddenError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { getIO, rooms } from '../../../config/socket.js';
import { logger } from '../../../utils/logger.js';
import { SecurityFamilyLink, GROUPS } from '../models/securityFamilyLink.model.js';
import { LOCATION_CONSENT_VERSION } from '../models/securityDriverLink.model.js';
import { SecurityTag, isTagApproved } from '../models/securityTag.model.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { normalizeTagCode, isWellFormedTagCode, formatTagCode } from '../utils/code.util.js';
import { notifyUser } from './notify.service.js';

const OPEN = ['invited', 'active'];
const MAX_MEMBERS = 10;

const GROUP_WORDS = {
  family: 'their family',
  school: 'their school group',
  office: 'their office group',
};
const groupOf = (g) => (GROUPS.includes(g) ? g : 'family');
// Links created before groups existed have no value - they are family links.
const groupFilter = (g) => (groupOf(g) === 'family' ? { $in: ['family', null] } : groupOf(g));
const MAX_ACCURACY_M = 200;
const LINK_WRITE_EVERY_MS = 10_000;

const lastWrite = new Map(); // userId -> ms

const emit = (room, event, payload) => {
  try {
    getIO()?.to(room).emit(event, payload);
  } catch (error) {
    logger.warn(`[security] emit ${event} failed: ${error.message}`);
  }
};

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
const phoneLast4 = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
};

export const familyWatchRoom = (linkId) => rooms.securityWatch(linkId);

/** What the head sees. The private note is only ever included here. */
const serializeForHead = (l) => ({
  id: String(l._id),
  group: l.group || 'family',
  name: l.name,
  relation: l.relation,
  privateNote: l.privateNote || '',
  photoUrl: l.photoUrl || '',
  status: l.status,
  sharing: Boolean(l.sharing),
  lastLocation: l.sharing && l.lastLocation?.at ? l.lastLocation : null,
  createdAt: l.createdAt,
});

/** What the member sees: who tracks them, never the head's private note. */
const serializeForMember = (l, head) => ({
  id: String(l._id),
  group: l.group || 'family',
  headName: firstName(head?.name) || 'Someone',
  relation: l.relation,
  status: l.status,
  sharing: Boolean(l.sharing),
  createdAt: l.createdAt,
});

const resolveMemberByCode = async (headId, rawCode) => {
  const code = normalizeTagCode(rawCode);
  const notFound = new ValidationError("No user found for this QR. Scan your family member's personal QR.");
  if (!isWellFormedTagCode(code)) throw notFound;
  const tag = await SecurityTag.findOne({ code, status: 'active' }).lean();
  if (!tag || !isTagApproved(tag)) throw notFound;
  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).select('type').lean();
  if (!asset) throw notFound;
  if (asset.type !== 'self') throw new ValidationError("This QR belongs to a vehicle or item. Scan your family member's personal QR.");
  if (String(tag.ownerId) === String(headId)) throw new ValidationError("This is your own QR. Scan your family member's QR.");
  const user = await FoodUser.findOne({ _id: tag.ownerId, isActive: { $ne: false } }).select('name phone profileImage').lean();
  if (!user) throw notFound;
  return { code, user };
};

export const lookupMember = async (headId, rawCode, group = 'family') => {
  const { code, user } = await resolveMemberByCode(headId, rawCode);
  const existing = await SecurityFamilyLink.findOne({ headId, memberUserId: user._id, group: groupFilter(group), status: { $in: OPEN } }).select('status').lean();
  return {
    code,
    displayCode: formatTagCode(code),
    name: user.name || 'QR Security user',
    phoneLast4: phoneLast4(user.phone),
    photoUrl: user.profileImage || '',
    linkStatus: existing?.status || null,
  };
};

export const requestMember = async (headId, { code: rawCode, group: rawGroup, name, relation, privateNote }, reqUser) => {
  const group = groupOf(rawGroup);
  const { user } = await resolveMemberByCode(headId, rawCode);
  const openCount = await SecurityFamilyLink.countDocuments({ headId, group: groupFilter(group), status: { $in: OPEN } });
  if (openCount >= MAX_MEMBERS) throw new ValidationError(`You can add up to ${MAX_MEMBERS} people in ${group}. Remove one first.`);

  let link;
  try {
    link = await SecurityFamilyLink.create({
      headId,
      memberUserId: user._id,
      group,
      name,
      relation,
      privateNote: privateNote || '',
      photoUrl: user.profileImage || '',
      status: 'invited',
    });
  } catch (error) {
    if (error?.code === 11000) throw new ValidationError('A request to this person is already open.');
    throw error;
  }

  const head = await FoodUser.findById(headId).select('name').lean();
  notifyUser({
    userId: user._id,
    source: 'SECURITY_FAMILY',
    title: `${group[0].toUpperCase()}${group.slice(1)} request`,
    message: `${firstName(head?.name) || 'Someone'} wants to add you to ${GROUP_WORDS[group]} and see your location. Tap to accept or decline.`,
    link: `/security/${group}`,
    event: 'security:family-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityFamilyLink', entityId: link._id, action: 'request', reqUser });
  return serializeForHead(link.toObject());
};

/** Everything the family page needs in one call. */
export const listFamily = async (userId, group = 'family') => {
  const g = groupFilter(group);
  const [asHead, asMember] = await Promise.all([
    SecurityFamilyLink.find({ headId: userId, group: g, status: { $in: OPEN } }).sort({ status: 1, createdAt: -1 }).lean(),
    SecurityFamilyLink.find({ memberUserId: userId, group: g, status: { $in: OPEN } }).sort({ createdAt: -1 }).lean(),
  ]);
  const heads = await FoodUser.find({ _id: { $in: asMember.map((l) => l.headId) } }).select('name').lean();
  const hmap = new Map(heads.map((h) => [String(h._id), h]));
  const mine = asMember.map((l) => serializeForMember(l, hmap.get(String(l.headId))));
  return {
    consentVersion: LOCATION_CONSENT_VERSION,
    members: asHead.map(serializeForHead),
    requests: mine.filter((l) => l.status === 'invited'),
    trackedBy: mine.filter((l) => l.status === 'active'),
  };
};

export const getMemberLive = async (headId, linkId) => {
  const link = await SecurityFamilyLink.findOne({ _id: linkId, headId, status: { $in: OPEN } }).lean();
  if (!link) throw new NotFoundError('Family member not found');
  return serializeForHead(link);
};

export const updateMember = async (headId, linkId, data, reqUser) => {
  const link = await SecurityFamilyLink.findOne({ _id: linkId, headId, status: { $in: OPEN } });
  if (!link) throw new NotFoundError('Family member not found');
  if (data.name !== undefined) link.name = data.name;
  if (data.relation !== undefined) link.relation = data.relation;
  if (data.privateNote !== undefined) link.privateNote = data.privateNote;
  await link.save();
  recordAudit({ module: 'security', entityType: 'SecurityFamilyLink', entityId: link._id, action: 'update', reqUser });
  return serializeForHead(link.toObject());
};

const emptyWatchRoom = (linkId) => {
  try {
    getIO()?.in(familyWatchRoom(linkId)).socketsLeave(familyWatchRoom(linkId));
  } catch {
    /* in-memory adapter without the room */
  }
};

/** Head removes a member (or cancels a pending request): tracking stops immediately. */
export const removeMember = async (headId, linkId, reqUser) => {
  const link = await SecurityFamilyLink.findOne({ _id: linkId, headId, status: { $in: OPEN } });
  if (!link) throw new NotFoundError('Family member not found');
  link.status = 'revoked';
  link.endedAt = new Date();
  await link.save();
  emit(rooms.user(link.memberUserId), 'security:family-update', { linkId: String(link._id), ended: true });
  emptyWatchRoom(link._id);
  recordAudit({ module: 'security', entityType: 'SecurityFamilyLink', entityId: link._id, action: 'revoke', reqUser });
  return { removed: true };
};

const loadMemberLink = async (userId, linkId) => {
  const link = await SecurityFamilyLink.findOne({ _id: linkId, memberUserId: userId, status: { $in: OPEN } });
  if (!link) throw new NotFoundError('Request not found');
  return link;
};

export const acceptRequest = async (userId, linkId, consentVersion, reqUser) => {
  const link = await loadMemberLink(userId, linkId);
  if (link.status !== 'invited') throw new ValidationError('This request is no longer pending');
  if (Number(consentVersion) !== LOCATION_CONSENT_VERSION) throw new ValidationError('Please review the latest consent and accept again');
  link.status = 'active';
  link.sharing = true;
  link.consent = { version: LOCATION_CONSENT_VERSION, acceptedAt: new Date() };
  await link.save();
  notifyUser({
    userId: link.headId,
    source: 'SECURITY_FAMILY',
    title: 'Request accepted',
    message: `${link.name} accepted. You can now see their location.`,
    link: `/security/${link.group || 'family'}/${link._id}`,
    event: 'security:family-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityFamilyLink', entityId: link._id, action: 'accept', meta: { consentVersion }, reqUser });
  return { accepted: true };
};

/** Member declines a request, or later leaves - either ends sharing at once. */
export const leaveFamily = async (userId, linkId, reqUser) => {
  const link = await loadMemberLink(userId, linkId);
  const declined = link.status === 'invited';
  link.status = declined ? 'declined' : 'left';
  link.endedAt = new Date();
  await link.save();
  emit(familyWatchRoom(link._id), 'security:family-update', { linkId: String(link._id), ended: true });
  emptyWatchRoom(link._id);
  notifyUser({
    userId: link.headId,
    source: 'SECURITY_FAMILY',
    title: declined ? 'Family request declined' : 'Stopped sharing location',
    message: declined ? `${link.name} declined your request.` : `${link.name} left your ${link.group || 'family'} group and stopped sharing location.`,
    link: `/security/${link.group || 'family'}`,
    event: 'security:family-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityFamilyLink', entityId: link._id, action: link.status, reqUser });
  return { left: true };
};

export const setSharing = async (userId, linkId, on) => {
  const link = await loadMemberLink(userId, linkId);
  if (link.status !== 'active') throw new ForbiddenError('This link is not active');
  link.sharing = Boolean(on);
  await link.save();
  emit(familyWatchRoom(link._id), 'security:family-update', { linkId: String(link._id), sharing: link.sharing });
  return { sharing: link.sharing };
};

/** Socket guard: may this user watch this family link's location? */
export const canWatchFamily = async (userId, linkId) => {
  if (!/^[a-f0-9]{24}$/i.test(String(linkId || ''))) return false;
  return Boolean(await SecurityFamilyLink.exists({ _id: linkId, headId: userId, status: 'active' }));
};

/** The member's phone reports its position; relayed to every head allowed to see it. */
export const recordMemberLocation = async (userId, rawPoints = []) => {
  const latest = rawPoints
    .map((p) => ({
      lat: Number(p.lat),
      lng: Number(p.lng),
      accuracyM: p.accuracy == null ? null : Number(p.accuracy),
      speed: p.speed == null ? null : Number(p.speed),
      heading: p.heading == null ? null : Number(p.heading),
      at: p.at ? new Date(p.at) : new Date(),
    }))
    .filter((p) =>
      Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
      Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 &&
      (p.accuracyM == null || p.accuracyM <= MAX_ACCURACY_M) &&
      !Number.isNaN(p.at.getTime()) && p.at.getTime() <= Date.now() + 60_000,
    )
    .sort((a, b) => a.at - b.at)
    .pop();
  if (!latest) return { accepted: 0 };

  const links = await SecurityFamilyLink.find({ memberUserId: userId, status: 'active', sharing: true }).select('_id').lean();
  if (!links.length) return { accepted: 0, sharing: false };

  const now = Date.now();
  if (now - (lastWrite.get(String(userId)) || 0) >= LINK_WRITE_EVERY_MS) {
    lastWrite.set(String(userId), now);
    await SecurityFamilyLink.updateMany(
      { _id: { $in: links.map((l) => l._id) } },
      { $set: { lastLocation: { lat: latest.lat, lng: latest.lng, accuracyM: latest.accuracyM, heading: latest.heading, speed: latest.speed, at: latest.at } } },
    );
  }
  for (const l of links) {
    emit(familyWatchRoom(l._id), 'security:family-position', {
      linkId: String(l._id),
      lat: latest.lat,
      lng: latest.lng,
      accuracyM: latest.accuracyM,
      heading: latest.heading,
      speed: latest.speed,
      at: latest.at,
    });
  }
  return { accepted: 1, sharing: true };
};
