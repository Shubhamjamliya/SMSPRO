import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { ValidationError, NotFoundError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { securityConfig } from '../security.config.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { SecurityTag, isTagApproved } from '../models/securityTag.model.js';
import { SecurityScanEvent } from '../models/securityScanEvent.model.js';
import { SecurityAlert } from '../models/securityAlert.model.js';
import { SecurityDriverLink } from '../models/securityDriverLink.model.js';
import { SecurityDriverInvite } from '../models/securityDriverInvite.model.js';
import { generateTagCode, formatTagCode, normalizeTagCode, isWellFormedTagCode, normalizePhone } from '../utils/code.util.js';
import { getSettings, nextSequence } from './settings.service.js';

// New QRs use /scan/CODE; stickers already printed with /s/CODE keep working (both routes exist).
export const tagUrl = (code) => `${securityConfig.scanBaseUrl}/scan/${code}`;

export const qrSvg = (text) =>
  QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'Q',
    margin: 1,
    color: { dark: '#1C1A17', light: '#FFFFFF' },
  });

/**
 * Retries on the (astronomically unlikely) unique-code collision. Every new QR
 * waits for admin approval unless `review` says otherwise (a rotation keeps it).
 */
const issueTag = async ({ assetId, ownerId, review = { status: 'pending' } }) => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await SecurityTag.create({ code: generateTagCode(), assetId, ownerId, review });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  throw new Error('Could not issue a unique tag code');
};

const currentTag = (assetId) =>
  SecurityTag.findOne({ assetId, status: { $in: ['active', 'paused'] } }).lean();

const serializeTag = async (tag, { withQr = false } = {}) => {
  if (!tag) return null;
  const approved = isTagApproved(tag);
  const review = { status: approved ? 'approved' : tag.review.status, note: approved ? '' : tag.review.note || '' };
  // Until an admin approves it the owner gets no code or QR, so nothing can be printed yet.
  if (!approved) {
    return { id: String(tag._id), status: tag.status, review, fromBatch: Boolean(tag.batchId), scanCount: 0, alertCount: 0, createdAt: tag.createdAt };
  }
  const url = tagUrl(tag.code);
  return {
    id: String(tag._id),
    code: tag.code,
    displayCode: formatTagCode(tag.code),
    url,
    status: tag.status,
    review,
    // A printed QR stays linked for good: no rotate, no remove.
    fromBatch: Boolean(tag.batchId),
    scanCount: tag.scanCount || 0,
    alertCount: tag.alertCount || 0,
    lastScannedAt: tag.lastScannedAt,
    printedAt: tag.printedAt,
    createdAt: tag.createdAt,
    ...(withQr ? { qrSvg: await qrSvg(url) } : {}),
  };
};

const serializeAsset = (asset, tag) => ({
  id: String(asset._id),
  type: asset.type,
  assetNo: asset.assetNo,
  label: asset.label,
  photoUrl: asset.photoUrl || '',
  contact: {
    name: asset.contact?.name || '',
    phone: asset.contact?.phone || '',
    address: asset.contact?.address || '',
    fatherName: asset.contact?.fatherName || '',
    motherName: asset.contact?.motherName || '',
  },
  // Owner-only fields: this serializer never feeds the public scan page.
  trustedPhone: asset.type === 'self' ? asset.trustedPhone || '' : undefined,
  location: asset.location?.lat != null && asset.location?.lng != null ? { lat: asset.location.lat, lng: asset.location.lng } : null,
  lost: { on: Boolean(asset.lost?.on), message: asset.lost?.message || '', reward: asset.lost?.reward || '', since: asset.lost?.since || null },
  medical: ['person', 'self'].includes(asset.type)
    ? {
        bloodGroup: asset.medical?.bloodGroup || '',
        allergies: asset.medical?.allergies || '',
        conditions: asset.medical?.conditions || '',
        medications: asset.medical?.medications || '',
      }
    : undefined,
  vehicle: asset.type === 'vehicle' ? asset.vehicle : undefined,
  person: asset.type === 'person' ? asset.person : undefined,
  item: asset.type === 'item' ? asset.item : undefined,
  alertPrefs: asset.alertPrefs,
  status: asset.status,
  createdAt: asset.createdAt,
  tag,
});

const loadOwnedAsset = async (ownerId, assetId) => {
  const asset = await SecurityAsset.findOne({ _id: assetId, ownerId, status: 'active' }).lean();
  if (!asset) throw new NotFoundError('Asset not found');
  return asset;
};

// ---------- Personal QR ----------

/**
 * Called when an admin approves a personal-QR request (registration.service).
 * A printed QR (`tagId`) becomes their personal QR and retires any earlier one;
 * an app request gets a freshly issued QR. Either way it is approved already.
 */
export const createSelfAsset = async (ownerId, { name, phone, address, trustedPhone, location }, { tagId = null } = {}) => {
  const contact = { name, phone, address, fatherName: '', motherName: '' };
  const label = String(name || '').trim().split(/\s+/)[0].slice(0, 40) || 'My QR';
  // A request without a trusted number (from the app) keeps the one already saved.
  const trusted = trustedPhone ? { trustedPhone } : {};
  if (location?.lat != null && location?.lng != null) trusted.location = { lat: location.lat, lng: location.lng };
  let asset = await SecurityAsset.findOne({ ownerId, type: 'self' }).lean();
  if (asset) {
    asset = await SecurityAsset.findByIdAndUpdate(asset._id, { $set: { status: 'active', label, contact, ...trusted } }, { new: true }).lean();
  } else {
    asset = (
      await SecurityAsset.create({ ownerId, type: 'self', assetNo: await nextSequence('security_asset', 'QRS'), label, contact, ...trusted })
    ).toObject();
  }

  const approved = { status: 'approved', at: new Date() };
  if (tagId) {
    await SecurityTag.updateMany(
      { assetId: asset._id, status: { $in: ['active', 'paused'] }, _id: { $ne: tagId } },
      { $set: { status: 'revoked', revokedReason: 'replaced_by_printed', replacedBy: tagId } },
    );
    await SecurityTag.updateOne(
      { _id: tagId },
      { $set: { status: 'active', assetId: asset._id, ownerId, claimedAt: new Date(), review: approved } },
    );
  } else if (await currentTag(asset._id)) {
    // A QR from before approvals existed, still waiting for review, is approved with the request.
    await SecurityTag.updateMany(
      { assetId: asset._id, status: { $in: ['active', 'paused'] }, 'review.status': { $in: ['pending', 'rejected'] } },
      { $set: { review: approved } },
    );
  } else {
    await issueTag({ assetId: asset._id, ownerId, review: approved });
  }
  return asset;
};

export const getOverview = async (ownerId) => {
  const self = await SecurityAsset.findOne({ ownerId, type: 'self', status: 'active' }).lean();
  const [selfTag, counts, unreadAlerts, recentAlerts, drivers, pendingInvites] = await Promise.all([
    self ? currentTag(self._id) : null,
    SecurityAsset.aggregate([
      { $match: { ownerId: new mongoose.Types.ObjectId(String(ownerId)), status: 'active', type: { $ne: 'self' } } },
      { $group: { _id: '$type', n: { $sum: 1 } } },
    ]),
    SecurityAlert.countDocuments({ ownerId, status: 'new' }),
    SecurityAlert.find({ ownerId }).sort({ createdAt: -1 }).limit(5).populate('assetId', 'label type').lean(),
    SecurityDriverLink.find({ ownerId, status: 'active' }).select('status onDuty').lean(),
    SecurityDriverInvite.countDocuments({ ownerId, status: 'pending', expiresAt: { $gt: new Date() } }),
  ]);
  // This user as someone else's driver: drives the Home banner, since there is no separate driver button.
  const asDriver = await SecurityDriverLink.find({ driverUserId: ownerId, status: { $in: ['invited', 'active', 'suspended'] } }).select('status').lean();

  const byType = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  return {
    // null until an admin approves their personal-QR request.
    self: self ? serializeAsset(self, await serializeTag(selfTag, { withQr: true })) : null,
    counts: {
      vehicle: byType.vehicle || 0,
      person: byType.person || 0,
      item: byType.item || 0,
      drivers: drivers.filter((d) => d.status === 'active').length,
      driversOnDuty: drivers.filter((d) => d.onDuty).length,
      pendingInvites,
    },
    unreadAlerts,
    recentAlerts: recentAlerts.map(serializeAlertForOwner),
    asDriver: {
      pendingRequests: asDriver.filter((l) => l.status === 'invited').length,
      employers: asDriver.filter((l) => l.status !== 'invited').length,
    },
  };
};

// ---------- Assets ----------

export const listAssets = async (ownerId, { type } = {}) => {
  const filter = { ownerId, status: 'active', type: { $ne: 'self' } };
  if (type) filter.type = type;
  const assets = await SecurityAsset.find(filter).sort({ createdAt: -1 }).lean();
  const tags = await SecurityTag.find({
    assetId: { $in: assets.map((a) => a._id) },
    status: { $in: ['active', 'paused'] },
  }).lean();
  const tagByAsset = new Map(tags.map((t) => [String(t.assetId), t]));
  return Promise.all(
    assets.map(async (a) => serializeAsset(a, await serializeTag(tagByAsset.get(String(a._id))))),
  );
};

export const createAsset = async (ownerId, data, reqUser) => {
  const settings = await getSettings();
  const owned = await SecurityAsset.countDocuments({ ownerId, status: 'active', type: { $ne: 'self' } });
  if (owned >= settings.limits.maxAssetsPerUser) {
    throw new ValidationError(`You can protect up to ${settings.limits.maxAssetsPerUser} things. Archive one to add another.`);
  }

  if (data.type === 'vehicle' && data.vehicle?.plateNo) {
    const dup = await SecurityAsset.exists({
      ownerId,
      status: 'active',
      type: 'vehicle',
      'vehicle.plateNo': data.vehicle.plateNo,
    });
    if (dup) throw new ValidationError('This vehicle is already added');
  }

  // Items, vehicles and family members are protected only with a printed QR the user scanned.
  const preview = await previewClaim(ownerId, data.code);
  if (preview.state !== 'available') throw new ValidationError(preview.message);

  const owner = await FoodUser.findById(ownerId).select('name phone').lean();
  const contact = data.contact || {};
  const doc = {
    ownerId,
    type: data.type,
    assetNo: await nextSequence('security_asset', 'QRS'),
    label: data.label,
    photoUrl: data.photoUrl || '',
    alertPrefs: data.alertPrefs,
    contact: {
      name: contact.name || owner?.name || '',
      phone: contact.phone || normalizePhone(owner?.phone),
      address: contact.address || '',
      fatherName: data.type === 'person' ? contact.fatherName || '' : '',
      motherName: data.type === 'person' ? contact.motherName || '' : '',
    },
  };
  if (data.type === 'vehicle') doc.vehicle = data.vehicle;
  if (data.type === 'person') doc.person = { ...data.person, guardianConsentAt: new Date() };
  if (data.type === 'item') doc.item = data.item;

  const asset = (await SecurityAsset.create(doc)).toObject();
  // One QR, one thing: only a still-blank QR can be taken, so two people racing get one winner.
  const tag = await SecurityTag.findOneAndUpdate(
    { _id: preview.tagId, status: 'unassigned' },
    {
      $set: {
        status: 'active',
        assetId: asset._id,
        ownerId,
        claimedAt: new Date(),
        review: { status: 'approved', at: new Date(), note: 'Linked from a printed QR' },
      },
    },
    { new: true },
  ).lean();
  if (!tag) {
    await SecurityAsset.deleteOne({ _id: asset._id });
    throw new ValidationError('This QR was just linked by someone else. Please scan another QR.');
  }

  recordAudit({ module: 'security', entityType: 'SecurityAsset', entityId: asset._id, action: 'create', after: { type: asset.type, label: asset.label, code: tag.code }, reqUser });
  return serializeAsset(asset, await serializeTag(tag, { withQr: true }));
};

/** What a scanned code means for this user, before they fill in the form. */
export const previewClaim = async (ownerId, rawCode) => {
  const code = normalizeTagCode(rawCode);
  const tag = isWellFormedTagCode(code) ? await SecurityTag.findOne({ code }).select('code status ownerId batchId').lean() : null;
  if (!tag || tag.status === 'revoked') return { state: 'invalid', message: 'This is not a valid QR. Please scan a QR printed by us.' };
  const base = { code: tag.code, displayCode: formatTagCode(tag.code) };
  if (tag.status === 'unassigned') return { ...base, state: 'available', tagId: tag._id, message: 'This QR is free to use' };
  if (tag.status === 'reserved') return { ...base, state: 'reserved', message: 'This QR is waiting for an admin to approve a personal QR request.' };
  if (ownerId && String(tag.ownerId) === String(ownerId)) return { ...base, state: 'mine', message: 'This QR is already linked to one of your tags.' };
  return { ...base, state: 'taken', message: 'This QR is already in use. Each QR can be linked only once.' };
};

export const getAsset = async (ownerId, assetId) => {
  const asset = await SecurityAsset.findOne({ _id: assetId, ownerId, status: 'active' }).lean();
  if (!asset) throw new NotFoundError('Asset not found');
  const tag = await currentTag(asset._id);
  const [recentAlerts, scansLast7d] = await Promise.all([
    SecurityAlert.find({ assetId: asset._id }).sort({ createdAt: -1 }).limit(20).lean(),
    SecurityScanEvent.countDocuments({ assetId: asset._id, at: { $gte: new Date(Date.now() - 7 * 864e5) } }),
  ]);
  return {
    ...serializeAsset(asset, await serializeTag(tag, { withQr: true })),
    stats: { scansLast7d },
    recentAlerts: recentAlerts.map(serializeAlertForOwner),
  };
};

export const updateAsset = async (ownerId, assetId, data, reqUser) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  const $set = {};
  if (data.label !== undefined) $set.label = data.label;
  if (data.photoUrl !== undefined) $set.photoUrl = data.photoUrl;
  if (data.contact) {
    Object.entries(data.contact).forEach(([k, v]) => {
      if ((k === 'fatherName' || k === 'motherName') && asset.type !== 'person') return;
      $set[`contact.${k}`] = v;
    });
  }
  if (data.trustedPhone !== undefined && asset.type === 'self') {
    const own = data.contact?.phone ?? asset.contact?.phone;
    if (data.trustedPhone && data.trustedPhone === own) throw new ValidationError('The trusted person needs a different number from yours');
    $set.trustedPhone = data.trustedPhone;
  }
  if (data.location !== undefined && asset.type !== 'vehicle') {
    $set.location = data.location ? { lat: data.location.lat, lng: data.location.lng } : { lat: null, lng: null };
  }
  if (data.medical && ['person', 'self'].includes(asset.type)) {
    Object.entries(data.medical).forEach(([k, v]) => { $set[`medical.${k}`] = v; });
  }
  if (data.alertPrefs) Object.entries(data.alertPrefs).forEach(([k, v]) => { $set[`alertPrefs.${k}`] = v; });
  ['vehicle', 'person', 'item'].forEach((group) => {
    if (data[group] && asset.type === group) {
      Object.entries(data[group]).forEach(([k, v]) => { $set[`${group}.${k}`] = v; });
    }
  });
  const updated = await SecurityAsset.findByIdAndUpdate(asset._id, { $set }, { new: true, runValidators: true }).lean();
  recordAudit({ module: 'security', entityType: 'SecurityAsset', entityId: asset._id, action: 'update', after: $set, reqUser });
  return serializeAsset(updated, await serializeTag(await currentTag(asset._id)));
};

export const archiveAsset = async (ownerId, assetId, reqUser) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  if (asset.type === 'self') throw new ValidationError('Your personal QR cannot be removed — pause it instead');
  const tag = await currentTag(asset._id);
  if (tag?.batchId) throw new ValidationError('A printed QR stays linked to what it protects. You can edit the details or pause it.');
  await SecurityAsset.updateOne({ _id: asset._id }, { $set: { status: 'archived' } });
  await SecurityTag.updateMany(
    { assetId: asset._id, status: { $in: ['active', 'paused'] } },
    { $set: { status: 'revoked', revokedReason: 'asset_archived' } },
  );
  await SecurityDriverLink.updateMany({ ownerId, vehicleAssetIds: asset._id }, { $pull: { vehicleAssetIds: asset._id } });
  recordAudit({ module: 'security', entityType: 'SecurityAsset', entityId: asset._id, action: 'archive', reqUser });
  return { archived: true };
};

/** Lost mode on/off, with an optional message and reward for whoever finds it. */
export const setLost = async (ownerId, assetId, { on, message, reward }, reqUser) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  const lost = on
    ? { on: true, message: message ?? asset.lost?.message ?? '', reward: reward ?? asset.lost?.reward ?? '', since: asset.lost?.on ? asset.lost.since : new Date() }
    : { on: false, message: '', reward: '', since: null };
  const updated = await SecurityAsset.findByIdAndUpdate(asset._id, { $set: { lost } }, { new: true }).lean();
  recordAudit({ module: 'security', entityType: 'SecurityAsset', entityId: asset._id, action: on ? 'lost_on' : 'lost_off', reqUser });
  return serializeAsset(updated, await serializeTag(await currentTag(asset._id)));
};

// ---------- Tags ----------

export const setTagStatus = async (ownerId, assetId, status, reqUser) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  const tag = await SecurityTag.findOneAndUpdate(
    { assetId: asset._id, status: { $in: ['active', 'paused'] } },
    { $set: { status } },
    { new: true },
  ).lean();
  if (!tag) throw new NotFoundError('Tag not found');
  recordAudit({ module: 'security', entityType: 'SecurityTag', entityId: tag._id, action: status === 'paused' ? 'pause' : 'resume', reqUser });
  return serializeTag(tag, { withQr: true });
};

/** Lost, stolen or copied sticker: the old code goes inert, a new one is issued. */
export const rotateTag = async (ownerId, assetId, reqUser) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  const old = await SecurityTag.findOne({ assetId: asset._id, status: { $in: ['active', 'paused'] } });
  if (old?.batchId) throw new ValidationError('This is a printed QR. For a lost sticker, pause it and contact support.');
  // A replacement sticker for an approved QR does not go back into the review queue.
  const review = old && isTagApproved(old)
    ? { status: 'approved', at: new Date(), note: 'Carried over from rotated tag' }
    : { status: 'pending' };
  const fresh = await issueTag({ assetId: asset._id, ownerId, review });
  if (old) {
    old.status = 'revoked';
    old.revokedReason = 'rotated';
    old.replacedBy = fresh._id;
    await old.save();
  }
  recordAudit({ module: 'security', entityType: 'SecurityTag', entityId: fresh._id, action: 'rotate', before: { code: old?.code }, reqUser });
  return serializeTag(fresh.toObject(), { withQr: true });
};

export const getTagForSticker = async (ownerId, assetId) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  const current = await currentTag(asset._id);
  if (!current) throw new NotFoundError('Tag not found');
  if (!isTagApproved(current)) throw new ValidationError('Your QR is under review. You can download it once it is approved.');
  const tag = await SecurityTag.findOneAndUpdate(
    { _id: current._id, status: { $in: ['active', 'paused'] } },
    { $set: { printedAt: new Date() } },
    { new: true },
  ).lean();
  if (!tag) throw new NotFoundError('Tag not found');
  return { asset, tag };
};

export const listScans = async (ownerId, assetId) => {
  const asset = await loadOwnedAsset(ownerId, assetId);
  const scans = await SecurityScanEvent.find({ assetId: asset._id }).sort({ at: -1 }).limit(100).lean();
  return scans.map((s) => ({ id: String(s._id), at: s.at, resultedInAlert: s.resultedInAlert }));
};

// ---------- Alerts (owner inbox) ----------

export function serializeAlertForOwner(a) {
  const asset = a.assetId && typeof a.assetId === 'object' && a.assetId.label ? a.assetId : null;
  return {
    id: String(a._id),
    alertNo: a.alertNo,
    assetId: asset ? String(asset._id) : String(a.assetId),
    assetLabel: asset?.label,
    assetType: asset?.type,
    reasonKey: a.reasonKey,
    reasonLabel: a.reasonLabel,
    severity: a.severity,
    note: a.note,
    kind: a.kind || 'message',
    photoUrl: a.photoUrl || '',
    location: a.location?.lat != null
      ? { lat: a.location.lat, lng: a.location.lng, at: a.location.at, mapUrl: `https://maps.google.com/?q=${a.location.lat},${a.location.lng}` }
      : null,
    trailPoints: a.trail?.length || 0,
    status: a.status,
    channels: a.channels,
    createdAt: a.createdAt,
    seenAt: a.seenAt,
    resolvedAt: a.resolvedAt,
  };
}

export const listAlerts = async (ownerId, { status, page = 1, limit = 30 } = {}) => {
  const filter = { ownerId };
  if (status === 'open') filter.status = { $in: ['new', 'seen'] };
  else if (status) filter.status = status;
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const skip = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const [rows, total, unread] = await Promise.all([
    SecurityAlert.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).populate('assetId', 'label type').lean(),
    SecurityAlert.countDocuments(filter),
    SecurityAlert.countDocuments({ ownerId, status: 'new' }),
  ]);
  return { alerts: rows.map(serializeAlertForOwner), total, unread, page: Number(page) || 1 };
};

export const updateAlertStatus = async (ownerId, alertId, status) => {
  const alert = await SecurityAlert.findOne({ _id: alertId, ownerId });
  if (!alert) throw new NotFoundError('Alert not found');
  const wasSpam = alert.status === 'spam';
  alert.status = status;
  if (status === 'seen' && !alert.seenAt) alert.seenAt = new Date();
  if (status === 'resolved') alert.resolvedAt = new Date();
  await alert.save();
  if (status === 'spam' && !wasSpam) await SecurityTag.updateOne({ _id: alert.tagId }, { $inc: { spamCount: 1 } });
  await alert.populate('assetId', 'label type');
  return serializeAlertForOwner(alert.toObject());
};

export const markAllAlertsSeen = async (ownerId) => {
  const { modifiedCount } = await SecurityAlert.updateMany(
    { ownerId, status: 'new' },
    { $set: { status: 'seen', seenAt: new Date() } },
  );
  return { updated: modifiedCount };
};
