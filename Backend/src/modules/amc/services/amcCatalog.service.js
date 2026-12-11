import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { AmcCategory } from '../models/amcCategory.model.js';
import { AmcSubcategory } from '../models/amcSubcategory.model.js';
import { AmcPlan } from '../models/amcPlan.model.js';
import { allowedCategoryIds, zonesConfigured, zonesForPoint } from '../../construction/services/serviceZone.service.js';

/**
 * The AMC catalogue: Category -> Subcategory -> Plan.
 *
 *   Home AMC  ->  RO repair  ->  Silver (1 visit) / Gold (3) / Diamond (5)
 *
 * Only the office writes here. The customer side reads the same rows filtered to
 * what is live — a plan is shown only when its own subcategory AND category are
 * both active, so switching a category off hides everything beneath it in one move
 * without touching a single plan.
 */

const alive = { isDeleted: { $ne: true } };
const live = { ...alive, status: 'active' };
/** Services made only for a membership plan never appear in the customer catalogue. */
const customerVisible = { membershipOnly: { $ne: true } };

/** Zones containing the pin, or null when there is no usable pin or no zones exist. */
export const pinZoneIds = async (lat, lng) => {
  if (lat == null || lng == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  if (Number(lat) === 0 && Number(lng) === 0) return null;
  if (!(await zonesConfigured())) return null;
  return (await zonesForPoint(lat, lng)).map((z) => String(z._id));
};

/**
 * Is this service sold at the pin? A service naming zones is sold in exactly those.
 * One naming none follows its category — unless the category has zone-assigned services,
 * in which case the office is managing it zone by zone and an unassigned service is sold
 * nowhere until it is given a zone. No usable pin (zones === null) filters nothing.
 */
const serviceInZone = (sub, zones, categoryAllowed, categoryIsZoned) => {
  if (zones === null) return true;
  const chosen = (sub.zoneIds || []).map(String);
  if (chosen.length) return zones.some((z) => chosen.includes(z));
  return categoryAllowed && !categoryIsZoned;
};

/** The same rule for one service on its own, used when a booking is placed. */
export const isServiceSoldAt = async (sub, lat, lng) => {
  const categoryId = sub.categoryId?._id || sub.categoryId;
  const [allowed, zones, siblingZoned] = await Promise.all([
    allowedCategoryIds('amc', lat, lng),
    pinZoneIds(lat, lng),
    AmcSubcategory.exists({ categoryId, ...live, ...customerVisible, 'zoneIds.0': { $exists: true } }),
  ]);
  return serviceInZone(sub, zones, allowed === null || allowed.includes(String(categoryId)), Boolean(siblingZoned));
};

/** Category ids (as strings) that have at least one live service assigned to a zone. */
const zonedCategories = (subs) => new Set(
  subs.filter((s) => (s.zoneIds || []).length).map((s) => String(s.categoryId?._id || s.categoryId)),
);

const audit = (entityType, action, extra) => recordAudit({
  module: 'amc',
  entityType,
  ...extra,
  action,
});

const oid = (value) => new mongoose.Types.ObjectId(String(value));

/**
 * A case-insensitive "contains" filter for a name the office typed.
 * Escaped first: a stray "(" would otherwise be an invalid regex (a 500 instead of
 * no results), and a crafted one could pin the database down.
 */
const nameSearch = (value) => {
  const term = String(value || '').trim();
  if (!term) return null;
  return { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
};

// ---------- Categories ----------

const assertCategorySlugFree = async (slug, { excludeId } = {}) => {
  const filter = { slug, ...alive };
  if (excludeId) filter._id = { $ne: excludeId };
  const clash = await AmcCategory.findOne(filter).select('name').lean();
  if (clash) throw new ValidationError(`"${clash.name}" already uses that name`);
};

export const listCategories = async ({ status, search } = {}) => {
  const filter = { ...alive };
  if (status === 'active' || status === 'inactive') filter.status = status;
  const byName = nameSearch(search);
  if (byName) filter.name = byName;

  const rows = await AmcCategory.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
  if (!rows.length) return [];

  // How much sits under each one — the office's first question before switching one off.
  const ids = rows.map((r) => r._id);
  const [subGroups, planGroups] = await Promise.all([
    AmcSubcategory.aggregate([
      { $match: { categoryId: { $in: ids }, isDeleted: { $ne: true } } },
      { $group: { _id: '$categoryId', total: { $sum: 1 } } },
    ]),
    AmcPlan.aggregate([
      { $match: { categoryId: { $in: ids }, isDeleted: { $ne: true } } },
      { $group: { _id: '$categoryId', total: { $sum: 1 } } },
    ]),
  ]);
  const subBy = new Map(subGroups.map((g) => [String(g._id), g.total]));
  const planBy = new Map(planGroups.map((g) => [String(g._id), g.total]));

  return rows.map((row) => ({
    ...row,
    subcategoryCount: subBy.get(String(row._id)) || 0,
    planCount: planBy.get(String(row._id)) || 0,
  }));
};

export const getCategory = async (id) => {
  const row = await AmcCategory.findOne({ _id: id, ...alive }).lean();
  if (!row) throw new ValidationError('Category not found');
  return row;
};

export const createCategory = async (data, reqUser = null) => {
  await assertCategorySlugFree(data.slug);
  const performer = extractPerformer(reqUser);
  const doc = await AmcCategory.create({ ...data, createdBy: performer, updatedBy: performer });
  await audit('amc_category', 'amc_category.created', {
    entityId: doc._id,
    after: { name: doc.name, slug: doc.slug },
    performedBy: performer,
  });
  return doc.toObject();
};

export const updateCategory = async (id, data, reqUser = null) => {
  const doc = await AmcCategory.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Category not found');
  if (data.slug && data.slug !== doc.slug) await assertCategorySlugFree(data.slug, { excludeId: id });

  const before = { name: doc.name, status: doc.status };
  const performer = extractPerformer(reqUser);
  Object.assign(doc, data, { updatedBy: performer });
  await doc.save();

  await audit('amc_category', 'amc_category.updated', {
    entityId: doc._id,
    before,
    after: { name: doc.name, status: doc.status },
    performedBy: performer,
  });
  return doc.toObject();
};

/**
 * Soft delete. Refused while anything still lives under it: a customer browsing a
 * subcategory whose category has vanished would see an orphan page, and the office
 * would have no way back to it.
 */
export const deleteCategory = async (id, reqUser = null) => {
  const doc = await AmcCategory.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Category not found');

  const child = await AmcSubcategory.findOne({ categoryId: doc._id, ...alive }).select('name').lean();
  if (child) {
    throw new ValidationError(`"${child.name}" is still under this category. Delete or move its services first.`);
  }

  const performer = extractPerformer(reqUser);
  doc.isDeleted = true;
  doc.deletedAt = new Date();
  doc.deletedBy = performer;
  await doc.save();

  await audit('amc_category', 'amc_category.deleted', {
    entityId: doc._id,
    before: { name: doc.name },
    performedBy: performer,
  });
  return { id: String(id) };
};

// ---------- Subcategories ----------

const assertCategoryUsable = async (categoryId) => {
  const found = await AmcCategory.findOne({ _id: categoryId, ...alive }).select('_id').lean();
  if (!found) throw new ValidationError('The chosen category is no longer available');
  return found._id;
};

const assertSubcategorySlugFree = async (categoryId, slug, { excludeId } = {}) => {
  const filter = { categoryId, slug, ...alive };
  if (excludeId) filter._id = { $ne: excludeId };
  const clash = await AmcSubcategory.findOne(filter).select('name').lean();
  if (clash) throw new ValidationError(`"${clash.name}" already uses that name in this category`);
};

export const listSubcategories = async ({ categoryId, status, search } = {}) => {
  const filter = { ...alive };
  if (categoryId) filter.categoryId = oid(categoryId);
  if (status === 'active' || status === 'inactive') filter.status = status;
  const byName = nameSearch(search);
  if (byName) filter.name = byName;

  const rows = await AmcSubcategory
    .find(filter)
    .populate('categoryId', 'name slug icon status isDeleted')
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  if (!rows.length) return [];

  const groups = await AmcPlan.aggregate([
    { $match: { subcategoryId: { $in: rows.map((r) => r._id) }, isDeleted: { $ne: true } } },
    { $group: { _id: '$subcategoryId', total: { $sum: 1 } } },
  ]);
  const planBy = new Map(groups.map((g) => [String(g._id), g.total]));

  return rows.map((row) => ({ ...row, planCount: planBy.get(String(row._id)) || 0 }));
};

export const getSubcategory = async (id) => {
  const row = await AmcSubcategory
    .findOne({ _id: id, ...alive })
    .populate('categoryId', 'name slug icon status isDeleted')
    .lean();
  if (!row) throw new ValidationError('Service not found');
  return row;
};

export const createSubcategory = async (data, reqUser = null) => {
  await assertCategoryUsable(data.categoryId);
  await assertSubcategorySlugFree(data.categoryId, data.slug);
  const performer = extractPerformer(reqUser);
  const doc = await AmcSubcategory.create({ ...data, createdBy: performer, updatedBy: performer });
  await audit('amc_subcategory', 'amc_subcategory.created', {
    entityId: doc._id,
    after: { name: doc.name, categoryId: String(doc.categoryId) },
    performedBy: performer,
  });
  return getSubcategory(doc._id);
};

export const updateSubcategory = async (id, data, reqUser = null) => {
  const doc = await AmcSubcategory.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Service not found');

  const categoryId = data.categoryId ? await assertCategoryUsable(data.categoryId) : doc.categoryId;
  const slug = data.slug || doc.slug;
  if (String(categoryId) !== String(doc.categoryId) || slug !== doc.slug) {
    await assertSubcategorySlugFree(categoryId, slug, { excludeId: id });
  }

  const before = { name: doc.name, status: doc.status, categoryId: String(doc.categoryId) };
  const performer = extractPerformer(reqUser);
  Object.assign(doc, data, { updatedBy: performer });
  await doc.save();

  // Plans carry the category for one-query filtering, so a moved service takes its plans with it.
  if (String(categoryId) !== String(before.categoryId)) {
    await AmcPlan.updateMany({ subcategoryId: doc._id }, { $set: { categoryId } });
  }

  await audit('amc_subcategory', 'amc_subcategory.updated', {
    entityId: doc._id,
    before,
    after: { name: doc.name, status: doc.status, categoryId: String(doc.categoryId) },
    performedBy: performer,
  });
  return getSubcategory(doc._id);
};

export const deleteSubcategory = async (id, reqUser = null) => {
  const doc = await AmcSubcategory.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Service not found');

  const child = await AmcPlan.findOne({ subcategoryId: doc._id, ...alive }).select('name').lean();
  if (child) {
    throw new ValidationError(`The "${child.name}" plan still belongs to this service. Delete its plans first.`);
  }

  const performer = extractPerformer(reqUser);
  doc.isDeleted = true;
  doc.deletedAt = new Date();
  doc.deletedBy = performer;
  await doc.save();

  await audit('amc_subcategory', 'amc_subcategory.deleted', {
    entityId: doc._id,
    before: { name: doc.name },
    performedBy: performer,
  });
  return { id: String(id) };
};

// ---------- Plans ----------

export const listPlans = async ({ subcategoryId, categoryId, status, search } = {}) => {
  const filter = { ...alive };
  if (subcategoryId) filter.subcategoryId = oid(subcategoryId);
  if (categoryId) filter.categoryId = oid(categoryId);
  if (status === 'active' || status === 'inactive') filter.status = status;
  const byName = nameSearch(search);
  if (byName) filter.name = byName;

  return AmcPlan
    .find(filter)
    .populate('categoryId', 'name slug icon status isDeleted')
    .populate('subcategoryId', 'name slug icon status isDeleted')
    .sort({ displayOrder: 1, name: 1 })
    .lean();
};

export const getPlan = async (id) => {
  const row = await AmcPlan
    .findOne({ _id: id, ...alive })
    .populate('categoryId', 'name slug icon status isDeleted')
    .populate('subcategoryId', 'name slug icon status isDeleted')
    .lean();
  if (!row) throw new ValidationError('Plan not found');
  return row;
};

/** The plan's category always follows its subcategory — it is never taken from the client. */
const resolvePlanParents = async (subcategoryId) => {
  const sub = await AmcSubcategory.findOne({ _id: subcategoryId, ...alive }).select('categoryId').lean();
  if (!sub) throw new ValidationError('The chosen service is no longer available');
  return { subcategoryId: sub._id, categoryId: sub.categoryId };
};

export const createPlan = async (data, reqUser = null) => {
  const parents = await resolvePlanParents(data.subcategoryId);
  const performer = extractPerformer(reqUser);
  const doc = await AmcPlan.create({ ...data, ...parents, createdBy: performer, updatedBy: performer });
  await audit('amc_plan', 'amc_plan.created', {
    entityId: doc._id,
    after: {
      name: doc.name,
      subcategoryId: String(doc.subcategoryId),
      directPrice: doc.directPrice,
      inspectionFee: doc.inspectionFee,
      totalVisits: doc.totalVisits,
    },
    performedBy: performer,
  });
  return getPlan(doc._id);
};

export const updatePlan = async (id, data, reqUser = null) => {
  const doc = await AmcPlan.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Plan not found');

  const parents = data.subcategoryId ? await resolvePlanParents(data.subcategoryId) : {};
  const before = {
    name: doc.name, status: doc.status, directPrice: doc.directPrice, inspectionFee: doc.inspectionFee,
  };
  const performer = extractPerformer(reqUser);
  Object.assign(doc, data, parents, { updatedBy: performer });
  await doc.save();

  await audit('amc_plan', 'amc_plan.updated', {
    entityId: doc._id,
    before,
    after: {
      name: doc.name, status: doc.status, directPrice: doc.directPrice, inspectionFee: doc.inspectionFee,
    },
    performedBy: performer,
  });
  return getPlan(doc._id);
};

export const deletePlan = async (id, reqUser = null) => {
  const doc = await AmcPlan.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Plan not found');

  const performer = extractPerformer(reqUser);
  doc.isDeleted = true;
  doc.deletedAt = new Date();
  doc.deletedBy = performer;
  await doc.save();

  await audit('amc_plan', 'amc_plan.deleted', {
    entityId: doc._id,
    before: { name: doc.name },
    performedBy: performer,
  });
  return { id: String(id) };
};

// ---------- What the customer sees ----------

/**
 * What "from ₹X" should say for one plan: the cheapest price of the COVER.
 *
 * Deliberately NOT the inspection fee. A ₹199 inspection charge on a plan that costs
 * ₹2,999 would otherwise advertise the category as "from ₹199", which reads as the
 * price of a year's cover and is not. A plan sold only via inspection, with no guide
 * price, has no honest figure at all — it contributes nothing.
 */
const entryPrice = (plan) => {
  if (plan.directEnabled && plan.directPrice != null) return plan.directPrice;
  if (plan.inspectionEnabled && plan.inspectionFromPrice != null) return plan.inspectionFromPrice;
  return null;
};

/**
 * A plan as a card. `directPrice`/`inspectionFee` are the only figures a booking may
 * charge — the app shows them, the booking re-reads them from the database.
 */
export const toCustomerPlan = (plan) => ({
  id: String(plan._id),
  name: plan.name,
  tier: plan.tier,
  tagline: plan.tagline || '',
  badge: plan.badge || '',
  description: plan.description || '',
  image: plan.image || '',
  durationMonths: plan.durationMonths,
  billingCycle: plan.billingCycle,
  totalVisits: plan.totalVisits ?? 0,
  includedCallouts: plan.includedCallouts ?? 0,
  responseTimeHours: plan.responseTimeHours ?? 0,
  direct: plan.directEnabled
    ? {
      price: plan.directPrice,
      // A "was" price is only shown when it genuinely is higher.
      mrp: plan.directMrp != null && plan.directMrp > plan.directPrice ? plan.directMrp : null,
      advanceAmount: plan.advanceAmount > 0 && plan.advanceAmount < plan.directPrice ? plan.advanceAmount : 0,
    }
    : null,
  inspection: plan.inspectionEnabled
    ? { fee: plan.inspectionFee ?? 0, fromPrice: plan.inspectionFromPrice ?? null }
    : null,
  features: plan.features || [],
  terms: plan.terms || '',
});

const toCustomerCategory = (category, counts = {}) => ({
  id: String(category._id),
  slug: category.slug,
  name: category.name,
  tagline: category.tagline || '',
  description: category.description || '',
  icon: category.icon || 'home',
  image: category.image || '',
  serviceCount: counts.services || 0,
  planCount: counts.plans || 0,
  startingFrom: counts.startingFrom ?? null,
});

/** Live categories for the AMC home screen, with what each one starts at. */
/**
 * The categories a customer may buy, narrowed to their service pin.
 *
 * `allowedCategoryIds` returns null when the office has drawn no zones (or no pin was
 * given), and that MUST stay distinct from an empty list: null lists everything,
 * while [] lists nothing because the pin sits outside every zone. Treating them the
 * same would either hide the whole catalogue or sell into unserviced areas.
 */
export const listCustomerCategories = async ({ lat, lng } = {}) => {
  const allowed = await allowedCategoryIds('amc', lat, lng);
  const zones = await pinZoneIds(lat, lng);

  // A category is listed when its zone sells it, or when a service in it is assigned to the
  // customer's zone directly.
  const filter = { ...live };
  if (zones !== null) {
    const direct = await AmcSubcategory
      .find({ ...live, ...customerVisible, zoneIds: { $in: zones.map((z) => oid(z)) } })
      .select('categoryId').lean();
    const ids = new Set([...(allowed || []), ...direct.map((d) => String(d.categoryId))]);
    if (!ids.size) return [];
    filter._id = { $in: [...ids].map((id) => oid(id)) };
  }

  const categories = await AmcCategory.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
  if (!categories.length) return [];
  const ids = categories.map((c) => c._id);

  // Only subcategories that are themselves live can be counted, and only their live plans.
  const allSubs = await AmcSubcategory
    .find({ categoryId: { $in: ids }, ...live, ...customerVisible })
    .select('_id categoryId zoneIds').lean();
  const zoned = zonedCategories(allSubs);
  const subs = allSubs.filter((s) => serviceInZone(
    s,
    zones,
    allowed === null || allowed.includes(String(s.categoryId)),
    zoned.has(String(s.categoryId)),
  ));
  if (!subs.length) return [];
  const subIds = subs.map((s) => s._id);
  const plans = subIds.length
    ? await AmcPlan
      .find({ subcategoryId: { $in: subIds }, ...live })
      .select('categoryId directEnabled directPrice inspectionEnabled inspectionFromPrice')
      .lean()
    : [];

  const counts = new Map();
  const bump = (key, field, by = 1) => {
    const entry = counts.get(key) || { services: 0, plans: 0, startingFrom: null };
    entry[field] += by;
    counts.set(key, entry);
  };
  subs.forEach((s) => bump(String(s.categoryId), 'services'));
  plans.forEach((p) => {
    const key = String(p.categoryId);
    bump(key, 'plans');
    const price = entryPrice(p);
    if (price == null) return;
    const entry = counts.get(key);
    entry.startingFrom = entry.startingFrom == null ? price : Math.min(entry.startingFrom, price);
  });

  const shown = new Set(subs.map((x) => String(x.categoryId)));
  return categories.filter((c) => shown.has(String(c._id))).map((c) => toCustomerCategory(c, counts.get(String(c._id)) || {}));
};

/** Resolve a slug or an id, so the app's URLs can stay readable. */
const bySlugOrId = (value) => {
  const key = String(value || '').trim();
  if (!key) throw new ValidationError('Not found');
  return mongoose.Types.ObjectId.isValid(key) ? { _id: key } : { slug: key.toLowerCase() };
};

/** One category and the services inside it. */
export const getCustomerCategory = async (slugOrId, { lat, lng } = {}) => {
  const category = await AmcCategory.findOne({ ...bySlugOrId(slugOrId), ...live }).lean();
  if (!category) throw new ValidationError('That category is not available');

  // Checked again here, not only in the list: without this a shared link or a
  // remembered URL would open a category the customer's area is not served for.
  const allowed = await allowedCategoryIds('amc', lat, lng);
  const zones = await pinZoneIds(lat, lng);
  const categoryAllowed = allowed === null || allowed.includes(String(category._id));

  const everySub = await AmcSubcategory
    .find({ categoryId: category._id, ...live, ...customerVisible })
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  const zonedHere = zonedCategories(everySub).has(String(category._id));
  const subs = everySub.filter((s) => serviceInZone(s, zones, categoryAllowed, zonedHere));
  if (zones !== null && !subs.length) {
    throw new ValidationError('That category is not available in your area yet');
  }

  const plans = subs.length
    ? await AmcPlan
      .find({ subcategoryId: { $in: subs.map((s) => s._id) }, ...live })
      .select('subcategoryId directEnabled directPrice inspectionEnabled inspectionFromPrice totalVisits')
      .lean()
    : [];
  const bySub = new Map();
  plans.forEach((p) => {
    const list = bySub.get(String(p.subcategoryId)) || [];
    list.push(p);
    bySub.set(String(p.subcategoryId), list);
  });

  return {
    category: toCustomerCategory(category),
    services: subs.map((sub) => {
      const own = bySub.get(String(sub._id)) || [];
      const prices = own.map(entryPrice).filter((v) => v != null);
      return {
        id: String(sub._id),
        slug: sub.slug,
        name: sub.name,
        tagline: sub.tagline || '',
        icon: sub.icon || 'wrench',
        image: sub.image || '',
        planCount: own.length,
        startingFrom: prices.length ? Math.min(...prices) : null,
        maxVisits: own.length ? Math.max(...own.map((p) => p.totalVisits || 0)) : 0,
      };
    }),
  };
};

/**
 * The service page: what the cover includes, and every plan that can be bought.
 * `categorySlug` scopes the lookup when a slug is given, since the same service name
 * may exist under two categories.
 */
export const getCustomerSubcategory = async (slugOrId, { categorySlug, lat, lng } = {}) => {
  const where = bySlugOrId(slugOrId);
  if (where.slug && categorySlug) {
    const category = await AmcCategory.findOne({ slug: String(categorySlug).toLowerCase(), ...live })
      .select('_id').lean();
    if (!category) throw new ValidationError('That category is not available');
    where.categoryId = category._id;
  }

  const sub = await AmcSubcategory
    .findOne({ ...where, ...live, ...customerVisible })
    .populate('categoryId', 'name slug icon status isDeleted')
    .lean();
  if (!sub) throw new ValidationError('That service is not available');
  // The category can be switched off independently; everything under it goes with it.
  if (!sub.categoryId || sub.categoryId.isDeleted || sub.categoryId.status !== 'active') {
    throw new ValidationError('That service is not available');
  }

  const allowed = await allowedCategoryIds('amc', lat, lng);
  const siblingZoned = await AmcSubcategory.exists({
    categoryId: sub.categoryId._id, ...live, ...customerVisible, 'zoneIds.0': { $exists: true },
  });
  const inZone = serviceInZone(
    sub,
    await pinZoneIds(lat, lng),
    allowed === null || allowed.includes(String(sub.categoryId._id)),
    Boolean(siblingZoned),
  );
  if (!inZone) throw new ValidationError('That service is not available in your area yet');

  const plans = await AmcPlan
    .find({ subcategoryId: sub._id, ...live })
    .sort({ displayOrder: 1, name: 1 })
    .lean();

  return {
    category: {
      id: String(sub.categoryId._id),
      slug: sub.categoryId.slug,
      name: sub.categoryId.name,
      icon: sub.categoryId.icon || 'home',
    },
    service: {
      id: String(sub._id),
      slug: sub.slug,
      name: sub.name,
      tagline: sub.tagline || '',
      description: sub.description || '',
      icon: sub.icon || 'wrench',
      image: sub.image || '',
      highlights: sub.highlights || [],
      inclusions: sub.inclusions || [],
      exclusions: sub.exclusions || [],
      faqs: sub.faqs || [],
    },
    plans: plans.map(toCustomerPlan),
  };
};

/**
 * One plan, with its service and category, for the booking screen. Live-only on
 * purpose: a plan switched off while a customer had the page open must not be booked.
 */
export const getCustomerPlan = async (planId) => {
  const plan = await AmcPlan
    .findOne({ _id: planId, ...live })
    .populate('categoryId', 'name slug icon status isDeleted')
    .populate('subcategoryId', 'name slug icon status isDeleted')
    .lean();
  if (!plan) return null;
  if (!plan.categoryId || plan.categoryId.status !== 'active' || plan.categoryId.isDeleted) return null;
  if (!plan.subcategoryId || plan.subcategoryId.status !== 'active' || plan.subcategoryId.isDeleted) return null;

  return {
    ...toCustomerPlan(plan),
    category: { id: String(plan.categoryId._id), slug: plan.categoryId.slug, name: plan.categoryId.name },
    service: {
      id: String(plan.subcategoryId._id),
      slug: plan.subcategoryId.slug,
      name: plan.subcategoryId.name,
      icon: plan.subcategoryId.icon || 'wrench',
    },
  };
};
