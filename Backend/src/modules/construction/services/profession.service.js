import { AmcSubcategory } from '../../amc/models/amcSubcategory.model.js';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { Profession } from '../models/profession.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { zonesForPoint, zonesConfigured, distanceKm } from './serviceZone.service.js';

/**
 * Professions, and the matching they exist for.
 *
 * `findContractorsForCategory` is the whole point of this file: it is the single
 * answer to "who should this booking go to?", used by both AMC and Construction so
 * the two modules cannot drift into different routing rules.
 */

const alive = { isDeleted: { $ne: true } };
const live = { ...alive, status: 'active' };

const audit = (action, extra) => recordAudit({
  module: 'construction',
  entityType: 'profession',
  ...extra,
  action,
});

const oid = (value) => new mongoose.Types.ObjectId(String(value));

const nameSearch = (value) => {
  const term = String(value || '').trim();
  if (!term) return null;
  return { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
};

const slugify = (value) => String(value || '')
  .trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 140);

// ------------------------------------------------------------------ matching

/** Every live profession that covers this category. */
export const professionsForCategory = async (module, categoryId) => {
  const field = module === 'amc' ? 'amcCategories' : 'constructionCategories';
  return Profession.find({ ...live, [field]: oid(categoryId) }).select('_id name').lean();
};

/**
 * Who a booking for `categoryId` at `{lat,lng}` should be offered to.
 *
 * The rules, and why each one degrades the way it does:
 *
 *   profession  — if NO profession covers the category, this returns nobody rather
 *                 than everybody. A category nobody is qualified for is an office
 *                 setup mistake, and silently broadcasting it to the whole network
 *                 is worse than an empty result the office can see and fix.
 *   zone        — a contractor with no zones set is treated as "not zoned yet" and
 *                 stays eligible, so introducing zones does not cut off the existing
 *                 network overnight. Once they have zones, one must contain the pin.
 *   radius      — their own travelRadiusKm still applies on top, as it did before.
 *
 * Returns `{ contractors, zone, professionIds, reason }`. `reason` is set only when
 * the list is empty, so the caller can tell the office what to fix.
 */
export const findContractorsForCategory = async ({ module, categoryId, lat, lng }) => {
  const professions = await professionsForCategory(module, categoryId);
  const professionIds = professions.map((p) => p._id);
  if (!professionIds.length) {
    return { contractors: [], zone: null, professionIds: [], reason: 'no_profession_for_category' };
  }

  const matching = await zonesForPoint(lat, lng);
  const zoneIds = matching.map((z) => z._id);
  const zone = matching.length
    ? [...matching].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))[0]
    : null;

  /**
   * An empty zone list means two very different things, and conflating them is how a
   * Delhi address gets offered to a contractor who only covers Indore:
   *   - no zone has been drawn at all  -> zones are off, match on profession alone;
   *   - zones exist but none contain the pin -> the address is outside the service
   *     area, so nobody is eligible, however well qualified.
   */
  if (!zoneIds.length && await zonesConfigured()) {
    return { contractors: [], zone: null, professionIds, reason: 'outside_service_area' };
  }

  const filter = {
    ...alive,
    status: 'approved',
    professions: { $in: professionIds },
  };
  if (zoneIds.length) {
    // Either they cover one of the zones this pin falls in, or they have not been
    // zoned at all yet.
    filter.$or = [{ zones: { $in: zoneIds } }, { zones: { $size: 0 } }];
  }

  const rows = await ContractorProfile.find(filter)
    .select('_id userId businessName baseLocation travelRadiusKm zones professions maxConcurrentProjects')
    .lean();

  // Their own declared travel distance still wins over a generous zone.
  const withinTravel = rows.filter((c) => {
    const limit = Number(c.travelRadiusKm);
    if (!(limit > 0)) return true;
    const base = c.baseLocation;
    if (!base || base.lat == null || base.lng == null) return false;
    return distanceKm(base.lat, base.lng, lat, lng) <= limit;
  });

  let reason = null;
  if (!withinTravel.length) {
    if (!rows.length) reason = zoneIds.length ? 'no_contractor_in_zone' : 'no_contractor_with_profession';
    else reason = 'all_out_of_travel_range';
  }

  return { contractors: withinTravel, zone, professionIds, reason };
};

// ---------------------------------------------------------------- admin CRUD

export const listProfessions = async ({ search, status, page = 1, limit = 50 } = {}) => {
  const filter = { ...alive };
  if (status) filter.status = status;
  const term = nameSearch(search);
  if (term) filter.name = term;

  const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
  const [rows, total] = await Promise.all([
    Profession.find(filter).sort({ displayOrder: 1, name: 1 }).skip(skip).limit(Number(limit)).lean(),
    Profession.countDocuments(filter),
  ]);

  // How many contractors hold each one — the number that tells the office whether a
  // trade is actually staffed.
  const counts = await ContractorProfile.aggregate([
    { $match: { ...alive, professions: { $in: rows.map((r) => r._id) } } },
    { $unwind: '$professions' },
    { $group: { _id: '$professions', n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));

  return {
    professions: rows.map((p) => ({
      ...p,
      amcCategoryCount: (p.amcCategories || []).length,
      constructionCategoryCount: (p.constructionCategories || []).length,
      contractorCount: byId.get(String(p._id)) || 0,
    })),
    total,
  };
};

export const getProfession = async (id) => {
  const row = await Profession.findOne({ _id: id, ...alive })
    .populate('amcCategories', 'name slug icon status')
    .populate('constructionCategories', 'name slug icon status')
    .lean();
  if (!row) throw new ValidationError('Profession not found');
  return row;
};

const assertNameFree = async (name, exceptId = null) => {
  const filter = { ...alive, slug: slugify(name) };
  if (exceptId) filter._id = { $ne: oid(exceptId) };
  const clash = await Profession.findOne(filter).select('name').lean();
  if (clash) throw new ValidationError(`"${clash.name}" already uses that name`);
};

/**
 * The categories follow from the services picked, so the flows that still route by category
 * (site-visit packages) stay in step without the office choosing the same thing twice.
 */
const withDerivedCategories = async (dto) => {
  if (dto.amcSubcategories === undefined) return dto;
  const subs = await AmcSubcategory.find({ _id: { $in: dto.amcSubcategories } }).select('categoryId').lean();
  return { ...dto, amcCategories: [...new Set(subs.map((s) => String(s.categoryId)))] };
};

export const createProfession = async (input, reqUser = null) => {
  const dto = await withDerivedCategories(input);
  await assertNameFree(dto.name);
  const performer = extractPerformer(reqUser);
  const row = await Profession.create({
    ...dto,
    slug: slugify(dto.name),
    createdBy: performer,
    updatedBy: performer,
  });
  await audit('create', { entityId: row._id, performedBy: performer, after: { name: row.name } });
  return row.toObject();
};

export const updateProfession = async (id, input, reqUser = null) => {
  const dto = await withDerivedCategories(input);
  const row = await Profession.findOne({ _id: id, ...alive });
  if (!row) throw new ValidationError('Profession not found');
  if (dto.name && slugify(dto.name) !== row.slug) {
    await assertNameFree(dto.name, id);
    row.slug = slugify(dto.name);
  }
  const performer = extractPerformer(reqUser);
  Object.assign(row, dto, { slug: row.slug, updatedBy: performer });
  await row.save();
  await audit('update', { entityId: row._id, performedBy: performer, after: { name: row.name } });
  return row.toObject();
};

/** Refused while contractors still hold it, for the same reason as a zone. */
export const deleteProfession = async (id, reqUser = null) => {
  const row = await Profession.findOne({ _id: id, ...alive });
  if (!row) throw new ValidationError('Profession not found');

  const held = await ContractorProfile.countDocuments({ professions: row._id, isDeleted: { $ne: true } });
  if (held > 0) {
    throw new ValidationError(
      `${held} contractor${held === 1 ? '' : 's'} still hold${held === 1 ? 's' : ''} this profession. Remove it from them first.`,
    );
  }

  const performer = extractPerformer(reqUser);
  row.isDeleted = true;
  row.deletedAt = new Date();
  row.deletedBy = performer;
  await row.save();
  await audit('delete', { entityId: row._id, performedBy: performer, before: { name: row.name } });
  return { id: String(row._id) };
};
