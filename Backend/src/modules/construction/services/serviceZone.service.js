import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ServiceZone } from '../models/serviceZone.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';

/**
 * Service zones, shared by Construction and AMC.
 *
 * Two jobs:
 *   - decide which zone a customer's pin falls in, and therefore what they may buy;
 *   - keep the admin CRUD behind one place, so both modules' screens agree.
 *
 * The one rule worth stating up front: **if the office has not drawn any zone yet,
 * nothing is filtered.** Zones are opt-in. Switching this feature on by creating the
 * first zone must be a deliberate act, not something that silently empties the
 * customer app the moment the code ships.
 */

const alive = { isDeleted: { $ne: true } };
const live = { ...alive, status: 'active' };

const audit = (action, extra) => recordAudit({
  module: 'construction',
  entityType: 'service_zone',
  ...extra,
  action,
});

const oid = (value) => new mongoose.Types.ObjectId(String(value));

/** Escaped, so a name with "(" is a search and not a 500 or a ReDoS. */
const nameSearch = (value) => {
  const term = String(value || '').trim();
  if (!term) return null;
  return { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
};

const EARTH_RADIUS_KM = 6371;

/** Great-circle distance, for the optional centre+radius part of a zone. */
export const distanceKm = (aLat, aLng, bLat, bLng) => {
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(s)));
};

const validCoord = (lat, lng) => (
  Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
  && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180
  // 0,0 is in the Atlantic: it is the shape of a missing pin, never a real address here.
  && !(Number(lat) === 0 && Number(lng) === 0)
);

/** Has the office set zones up at all? Decides whether anything is filtered. */
export const zonesConfigured = async () => (await ServiceZone.countDocuments(live)) > 0;

/**
 * Every live zone containing this point.
 *
 * Overlap is allowed and returns all matches: zones get redrawn and a street can sit in
 * two of them for a while. Callers union the results rather than picking one, so an
 * overlap widens what is offered instead of making the answer depend on document order.
 */
export const zonesForPoint = async (lat, lng) => {
  if (!validCoord(lat, lng)) return [];
  const point = { type: 'Point', coordinates: [Number(lng), Number(lat)] };

  const [inPolygon, circles] = await Promise.all([
    ServiceZone.find({ ...live, geometry: { $geoIntersects: { $geometry: point } } }).lean(),
    // Radius zones cannot be asked of the index, so they are filtered in memory.
    // There are tens of zones, not thousands; revisit only if that stops being true.
    ServiceZone.find({ ...live, radiusEnabled: true, radiusKm: { $gt: 0 } }).lean(),
  ]);

  const hits = new Map(inPolygon.map((z) => [String(z._id), z]));
  for (const zone of circles) {
    if (hits.has(String(zone._id))) continue;
    const { lat: cLat, lng: cLng } = zone.center || {};
    if (cLat == null || cLng == null) continue;
    if (distanceKm(cLat, cLng, lat, lng) <= Number(zone.radiusKm)) {
      hits.set(String(zone._id), zone);
    }
  }
  return [...hits.values()];
};

/** The single zone a booking is filed under: the first match in display order. */
export const zoneForPoint = async (lat, lng) => {
  const zones = await zonesForPoint(lat, lng);
  if (!zones.length) return null;
  return zones.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))[0];
};

/**
 * Which categories may be listed at this pin.
 *
 * Returns `null` to mean "do not filter" — either no zone has been drawn yet, or no pin
 * was supplied. Returns an array of id strings otherwise, which is empty when the pin is
 * outside every zone. Callers must tell those two apart: `null` shows everything, `[]`
 * shows nothing, and collapsing them would open the whole catalogue in unserviced areas.
 */
export const allowedCategoryIds = async (module, lat, lng) => {
  const field = module === 'amc' ? 'amcCategories' : 'constructionCategories';
  if (!validCoord(lat, lng)) return null;
  if (!(await zonesConfigured())) return null;

  const zones = await zonesForPoint(lat, lng);
  const ids = new Set();
  for (const zone of zones) {
    for (const id of zone[field] || []) ids.add(String(id));
  }
  return [...ids];
};

// ---------------------------------------------------------------- admin CRUD

export const listZones = async ({ search, status, page = 1, limit = 50 } = {}) => {
  const filter = { ...alive };
  if (status) filter.status = status;
  const term = nameSearch(search);
  if (term) filter.$or = [{ name: term }, { code: term }, { city: term }];

  const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
  const [rows, total] = await Promise.all([
    ServiceZone.find(filter).sort({ displayOrder: 1, name: 1 }).skip(skip).limit(Number(limit)).lean(),
    ServiceZone.countDocuments(filter),
  ]);
  return {
    zones: rows.map((z) => ({
      ...z,
      amcCategoryCount: (z.amcCategories || []).length,
      constructionCategoryCount: (z.constructionCategories || []).length,
    })),
    total,
  };
};

export const getZone = async (id) => {
  const zone = await ServiceZone.findOne({ _id: id, ...alive })
    .populate('amcCategories', 'name slug icon status')
    .populate('constructionCategories', 'name slug icon status')
    .lean();
  if (!zone) throw new ValidationError('Zone not found');
  return zone;
};

const assertCodeFree = async (code, exceptId = null) => {
  const filter = { ...alive, code: String(code).trim().toUpperCase() };
  if (exceptId) filter._id = { $ne: oid(exceptId) };
  const clash = await ServiceZone.findOne(filter).select('name').lean();
  if (clash) throw new ValidationError(`"${clash.name}" already uses the code ${code}`);
};

export const createZone = async (dto, reqUser = null) => {
  await assertCodeFree(dto.code);
  const performer = extractPerformer(reqUser);
  const zone = await ServiceZone.create({ ...dto, createdBy: performer, updatedBy: performer });
  await audit('create', { entityId: zone._id, performedBy: performer, after: { name: zone.name, code: zone.code } });
  return zone.toObject();
};

export const updateZone = async (id, dto, reqUser = null) => {
  const zone = await ServiceZone.findOne({ _id: id, ...alive });
  if (!zone) throw new ValidationError('Zone not found');
  if (dto.code && String(dto.code).toUpperCase() !== zone.code) await assertCodeFree(dto.code, id);

  const performer = extractPerformer(reqUser);
  Object.assign(zone, dto, { updatedBy: performer });
  await zone.save();
  await audit('update', { entityId: zone._id, performedBy: performer, after: { name: zone.name, code: zone.code } });
  return zone.toObject();
};

/**
 * Soft delete. Refused while contractors still cover the zone — otherwise their
 * `zones` would point at a tombstone and they would quietly stop being matched
 * with no sign of why.
 */
export const deleteZone = async (id, reqUser = null) => {
  const zone = await ServiceZone.findOne({ _id: id, ...alive });
  if (!zone) throw new ValidationError('Zone not found');

  const covering = await ContractorProfile.countDocuments({ zones: zone._id, isDeleted: { $ne: true } });
  if (covering > 0) {
    throw new ValidationError(
      `${covering} contractor${covering === 1 ? '' : 's'} still cover${covering === 1 ? 's' : ''} this zone. Move them to another zone first.`,
    );
  }

  const performer = extractPerformer(reqUser);
  zone.isDeleted = true;
  zone.deletedAt = new Date();
  zone.deletedBy = performer;
  await zone.save();
  await audit('delete', { entityId: zone._id, performedBy: performer, before: { name: zone.name, code: zone.code } });
  return { id: String(zone._id) };
};
