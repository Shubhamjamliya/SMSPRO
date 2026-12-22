import mongoose from 'mongoose';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ConstructionPackage } from '../models/constructionPackage.model.js';
import { ConstructionBudgetService } from '../models/constructionBudgetService.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ConstructionQuoteItem } from '../models/constructionQuoteItem.model.js';
import { ConstructionSettings } from '../models/constructionSettings.model.js';
import { getSettings } from './settings.service.js';

const CONSTRUCTION_MODULE = 'construction';
const alive = { isDeleted: { $ne: true } };
export const COST_TYPES = ['material', 'labour', 'composite', 'other'];

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactRegex = (value) => new RegExp(`^${escapeRegex(value)}$`, 'i');

const audit = (action, extra) => recordAudit({
  module: CONSTRUCTION_MODULE,
  entityType: 'quote_item',
  ...extra,
  action,
});

// ---------- Settings ----------

/**
 * The quotation settings with every gap filled from the schema defaults. `getSettings`
 * reads lean, so a settings row saved before this section existed has no `quotation`
 * at all; this is what keeps such a row working without a migration.
 */
export const getQuotationSettings = async () => {
  const settings = await getSettings();
  const defaults = new ConstructionSettings({}).toObject().quotation;
  return { ...defaults, ...(settings.quotation || {}) };
};

/** The stage plan a quotation of this kind of project starts with. */
export const stageTemplateFor = (quotationSettings, segment) => {
  const found = (quotationSettings.stageTemplates || []).find((t) => t.segment === segment);
  const stages = found?.stages?.length
    ? found.stages
    : [{ name: 'Completion', percentage: 100, description: '', isAdvance: false }];
  return stages.map((s) => ({
    name: s.name,
    percentage: Number(s.percentage),
    description: s.description || '',
    isAdvance: Boolean(s.isAdvance),
  }));
};

// ---------- The calculation ----------

/**
 * Turn what the office typed into the figures the customer is bound by.
 *
 *   subtotal      = sum of (quantity x rate) per line
 *   discount      = subtotal x discountPercent
 *   contingency   = (subtotal - discount) x contingencyPercent
 *   gst           = (subtotal - discount + contingency) x gstPercent
 *   total         = subtotal - discount + contingency + gst
 *
 * Every amount is computed HERE from quantity and rate — a client-sent `amount` or
 * `total` is never trusted. The stage amounts are remainder-corrected on the last
 * stage so they always sum to exactly `total`, which the escrow invariant depends on.
 *
 * Pure: no database. `rateBands` maps a rate-card item id to { minRate, maxRate }.
 */
export const computeQuotation = (input, { limits, rateBands = new Map() } = {}) => {
  const lines = (input.lineItems || []).map((line, index) => {
    const quantity = Number(line.quantity);
    const rate = Number(line.rate);
    const band = line.itemId ? rateBands.get(String(line.itemId)) : null;
    const below = band && band.minRate != null && rate < band.minRate;
    const above = band && band.maxRate != null && rate > band.maxRate;
    if ((below || above) && limits.enforceRateBands) {
      throw new ValidationError(
        `Line ${index + 1} (${line.description}): ₹${rate} is outside the allowed range `
        + `₹${band.minRate ?? 0}–₹${band.maxRate ?? '∞'} for this item`,
      );
    }
    return {
      itemId: line.itemId || null,
      group: line.group || '',
      costType: COST_TYPES.includes(line.costType) ? line.costType : 'composite',
      specification: line.specification || '',
      description: line.description,
      unit: line.unit || '',
      quantity,
      rate,
      amount: round2(quantity * rate),
      outOfBand: Boolean(below || above),
    };
  });

  const subtotal = round2(lines.reduce((sum, l) => sum + l.amount, 0));
  const costSummary = Object.fromEntries(COST_TYPES.map((t) => [t, 0]));
  lines.forEach((l) => { costSummary[l.costType] = round2(costSummary[l.costType] + l.amount); });
  if (subtotal <= 0) throw new ValidationError('The quotation total must be more than zero');

  const discountPercent = Number(input.discountPercent) || 0;
  if (discountPercent > limits.maxDiscountPercent) {
    throw new ValidationError(`The discount cannot be more than ${limits.maxDiscountPercent}%`);
  }
  const discountAmount = round2((subtotal * discountPercent) / 100);
  const net = round2(subtotal - discountAmount);

  const contingencyPercent = Number(input.contingencyPercent) || 0;
  const contingencyAmount = round2((net * contingencyPercent) / 100);

  const gstPercent = Number(input.gstPercent) || 0;
  const gstAmount = round2(((net + contingencyAmount) * gstPercent) / 100);

  const total = round2(net + contingencyAmount + gstAmount);

  // ---- stage plan ----
  const planned = input.stages?.length ? input.stages : null;
  if (!planned) throw new ValidationError('Add at least one payment stage');
  const pctTotal = planned.reduce((sum, s) => sum + Number(s.percentage), 0);
  if (Math.abs(pctTotal - 100) > 0.01) {
    throw new ValidationError(`The payment stages add up to ${round2(pctTotal)}%, they must add up to 100%`);
  }
  let allocated = 0;
  const stages = planned.map((stage, index) => {
    const isLast = index === planned.length - 1;
    const amount = isLast ? round2(total - allocated) : round2((total * Number(stage.percentage)) / 100);
    allocated = round2(allocated + amount);
    return {
      name: stage.name,
      percentage: Number(stage.percentage),
      amount,
      description: stage.description || '',
      isAdvance: Boolean(stage.isAdvance),
    };
  });
  const advanceAmount = round2(stages.filter((s) => s.isAdvance).reduce((sum, s) => sum + s.amount, 0));

  return {
    lineItems: lines,
    subtotal,
    costSummary,
    discountPercent,
    discountAmount,
    contingencyPercent,
    contingencyAmount,
    gstPercent,
    gstAmount,
    total,
    stages,
    advanceAmount,
  };
};

/**
 * Prepare an itemised quotation from the office's input: settle the defaults
 * (GST, contingency, stage plan), look up rate bands, and compute.
 */
export const buildItemisedQuotation = async (input, segment) => {
  const q = await getQuotationSettings();

  const itemIds = [...new Set(input.lineItems.map((l) => l.itemId).filter(Boolean))];
  const rateBands = new Map();
  if (itemIds.length) {
    const items = await ConstructionQuoteItem.find({ _id: { $in: itemIds } }).select('minRate maxRate').lean();
    items.forEach((i) => rateBands.set(String(i._id), { minRate: i.minRate, maxRate: i.maxRate }));
  }

  return computeQuotation(
    {
      ...input,
      gstPercent: input.gstPercent ?? q.gstPercent,
      contingencyPercent: input.contingencyPercent ?? q.contingencyPercent,
      discountPercent: input.discountPercent ?? 0,
      stages: input.stages?.length ? input.stages : stageTemplateFor(q, segment),
    },
    { limits: q, rateBands },
  );
};

// ---------- Rate card (admin) ----------

const assertNoDuplicate = async ({ name, group }, { excludeId } = {}) => {
  const filter = { name: exactRegex(name), group: exactRegex(group), ...alive };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await ConstructionQuoteItem.findOne(filter).select('name').lean();
  if (existing) throw new ValidationError(`"${existing.name}" is already on the rate card under ${group}`);
};

const assertBand = (item) => {
  if (item.minRate != null && item.maxRate != null && item.minRate > item.maxRate) {
    throw new ValidationError('The minimum rate cannot be more than the maximum rate');
  }
  if (item.minRate != null && item.rate < item.minRate) throw new ValidationError('The rate is below the minimum rate');
  if (item.maxRate != null && item.rate > item.maxRate) throw new ValidationError('The rate is above the maximum rate');
};

export const listQuoteItems = async ({ group, status, search, segment } = {}) => {
  const filter = { ...alive };
  if (typeof group === 'string' && group.trim()) filter.group = exactRegex(group.trim());
  if (status === 'active' || status === 'inactive') filter.status = status;
  if (typeof segment === 'string' && segment) {
    // An item with no segments is offered for every kind of project.
    filter.$or = [{ segments: { $size: 0 } }, { segments: segment }];
  }
  if (typeof search === 'string' && search.trim()) {
    const term = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$and = [{ $or: [{ name: term }, { group: term }] }];
  }
  return ConstructionQuoteItem.find(filter).sort({ group: 1, displayOrder: 1, name: 1 }).lean();
};

export const listQuoteItemGroups = async () => {
  const groups = await ConstructionQuoteItem.distinct('group', alive);
  return groups.filter(Boolean).sort((a, b) => a.localeCompare(b));
};

export const createQuoteItem = async (data, reqUser = null) => {
  assertBand(data);
  await assertNoDuplicate(data);
  const performer = extractPerformer(reqUser);
  const item = await ConstructionQuoteItem.create({ ...data, createdBy: performer, updatedBy: performer });
  await audit('quote_item.created', {
    entityId: item._id,
    after: { name: item.name, group: item.group, rate: item.rate },
    performedBy: performer,
  });
  return item.toObject();
};

export const updateQuoteItem = async (id, data, reqUser = null) => {
  const item = await ConstructionQuoteItem.findOne({ _id: id, ...alive });
  if (!item) throw new ValidationError('Rate card item not found');

  const next = {
    name: data.name ?? item.name,
    group: data.group ?? item.group,
    rate: data.rate ?? item.rate,
    minRate: data.minRate !== undefined ? data.minRate : item.minRate,
    maxRate: data.maxRate !== undefined ? data.maxRate : item.maxRate,
  };
  assertBand(next);
  if (next.name.toLowerCase() !== item.name.toLowerCase() || next.group.toLowerCase() !== item.group.toLowerCase()) {
    await assertNoDuplicate(next, { excludeId: id });
  }

  const before = { name: item.name, rate: item.rate, status: item.status };
  const performer = extractPerformer(reqUser);
  Object.assign(item, data, { updatedBy: performer });
  await item.save();
  await audit('quote_item.updated', {
    entityId: item._id,
    before,
    after: { name: item.name, rate: item.rate, status: item.status },
    performedBy: performer,
  });
  return item.toObject();
};

export const deleteQuoteItem = async (id, reqUser = null) => {
  const item = await ConstructionQuoteItem.findOne({ _id: id, ...alive });
  if (!item) throw new ValidationError('Rate card item not found');
  const performer = extractPerformer(reqUser);
  item.isDeleted = true;
  item.deletedAt = new Date();
  item.deletedBy = performer;
  await item.save();
  await audit('quote_item.deleted', { entityId: item._id, before: { name: item.name, group: item.group }, performedBy: performer });
  return { id: String(id) };
};

/** What the booked plan advertises, offered as the quotation's starting "included" list. */
const packageFeatures = async (requestId) => {
  if (!mongoose.isValidObjectId(requestId)) return [];
  const request = await PackageRequest.findById(requestId).select('package.sourceModel package.packageId').lean();
  const Model = { ConstructionPackage, ConstructionBudgetService }[request?.package?.sourceModel];
  if (!Model) return [];
  const plan = await Model.findById(request.package.packageId).select('features').lean();
  return plan?.features || [];
};

/** Everything the quotation builder needs to open: the rate card for this kind of project, and the admin's defaults. */
export const getQuotationConfig = async (segment = '', requestId = '') => {
  const q = await getQuotationSettings();
  const inclusions = await packageFeatures(requestId);
  const items = await listQuoteItems({ status: 'active', segment: segment || undefined });
  return {
    items,
    defaults: {
      gstPercent: q.gstPercent,
      contingencyPercent: q.contingencyPercent,
      maxDiscountPercent: q.maxDiscountPercent,
      defaultValidDays: q.defaultValidDays,
      enforceRateBands: q.enforceRateBands,
      defaultTerms: q.defaultTerms,
      defaultExclusions: q.defaultExclusions || [],
      inclusions,
      stages: stageTemplateFor(q, segment),
    },
  };
};
