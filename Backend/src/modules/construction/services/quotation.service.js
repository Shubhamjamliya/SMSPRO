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
import { getSupplyConfig, supplierForChoice } from './materialSupply.service.js';
import { resolveCommissionRule, stageCommission } from './commission.service.js';
import { splitStageAmounts } from '../utils/supplySplit.js';
import { needsFor } from '../utils/recipe.js';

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
 * The allowed range for a line. A work item split into its two halves is held to each half's own
 * range: labour to the price without material, material to what is left of the price with it.
 */
export const bandFor = (item, costType) => {
  if (!item) return null;
  if (item.costType !== 'composite' || !['labour', 'material'].includes(costType)) return item;
  if (item.labourRate == null) return null; // halves the rate card knows nothing about
  if (costType === 'labour') return { minRate: item.labourMinRate, maxRate: item.labourMaxRate };
  const rest = (all, labour) => (all != null && labour != null ? round2(all - labour) : null);
  return { minRate: rest(item.minRate, item.labourMinRate), maxRate: rest(item.maxRate, item.labourMaxRate) };
};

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
 * With company-supplied lines the total is also divided: `contractorValue` is the contractor's
 * part and the rest is the company's material. Without any, both stay null.
 *
 * Pure: no database. `rateBands` maps a rate-card item id to its rates (see `bandFor`).
 */
export const computeQuotation = (input, { limits, rateBands = new Map() } = {}) => {
  const lines = (input.lineItems || []).map((line, index) => {
    if (line.suppliedBy === 'company' && line.costType !== 'material') {
      throw new ValidationError(
        `Line ${index + 1} (${line.description}): only a material line can be supplied by the company. Split it into material and labour first`,
      );
    }
    const quantity = Number(line.quantity);
    const rate = Number(line.rate);
    const band = line.itemId ? bandFor(rateBands.get(String(line.itemId)), line.costType) : null;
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
      suppliedBy: line.suppliedBy === 'company' ? 'company' : 'contractor',
      ...(line.needs?.length ? { needs: line.needs } : {}),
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

  // ---- who the money is for ----
  const contractorLines = round2(lines.reduce((sum, l) => sum + (l.suppliedBy === 'company' ? 0 : l.amount), 0));
  const mixed = contractorLines < subtotal;
  let contractorValue = null;
  if (mixed) {
    if (contractorLines <= 0) {
      throw new ValidationError('The contractor has nothing to earn on this quotation. Add their labour or other work');
    }
    // Shared: every line gives up the same share of the discount. Company only: the contractor's lines give up none.
    contractorValue = input.discountBearer === 'company' && discountAmount > 0
      ? round2(contractorLines * (1 + contingencyPercent / 100) * (1 + gstPercent / 100))
      : round2((total * contractorLines) / subtotal);
    if (contractorValue > total) {
      throw new ValidationError('The discount is more than the company material can carry. Lower the discount');
    }
    if (contractorValue <= 0) throw new ValidationError('The contractor has nothing to earn after this discount');
  }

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
  if (mixed) {
    const parts = splitStageAmounts(stages.map((s) => s.amount), contractorValue, total);
    stages.forEach((stage, index) => { stage.contractorAmount = parts[index]; });
  }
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
    contractorValue,
    companyMaterialValue: mixed ? round2(total - contractorValue) : null,
  };
};

/**
 * Work out the real materials behind the material half of a work item, from its checked recipe. Only
 * where the company or the customer buys them: a contractor buys their own way.
 */
const withNeeds = async (lines) => {
  const bought = lines.filter((l) => l.costType === 'material' && l.itemId && ['company', 'customer'].includes(l.suppliedBy));
  if (!bought.length) return lines;
  const items = await ConstructionQuoteItem
    .find({ _id: { $in: bought.map((l) => l.itemId) }, costType: 'composite', recipeChecked: true }).select('recipe').lean();
  const recipes = new Map(items.map((i) => [String(i._id), i.recipe]));
  const wastage = (await getSettings()).materialSupply?.recipeWastagePercent ?? 5;
  return lines.map((l) => (bought.includes(l) && recipes.get(String(l.itemId))?.length
    ? { ...l, needs: needsFor(recipes.get(String(l.itemId)), Number(l.quantity), wastage) }
    : l));
};

/** Take what the customer buys off the priced lines, and refuse a supplier this project type does not allow. */
export const separateCustomerMaterials = (lines, allowed) => {
  const lineItems = [];
  const customerMaterials = [];
  lines.forEach((line, index) => {
    const by = line.suppliedBy || 'contractor';
    if (!allowed.includes(by)) {
      throw new ValidationError(
        `Line ${index + 1} (${line.description}): "${by} supplies" is switched off for this kind of project`,
      );
    }
    if (by !== 'customer') {
      lineItems.push(line);
      return;
    }
    if (line.costType !== 'material') {
      throw new ValidationError(
        `Line ${index + 1} (${line.description}): only a material line can be bought by the customer. Split it into material and labour first`,
      );
    }
    customerMaterials.push({
      itemId: line.itemId || null,
      group: line.group || '',
      description: line.description,
      specification: line.specification || '',
      unit: line.unit || '',
      quantity: Number(line.quantity),
      ...(line.needs?.length ? { needs: line.needs } : {}),
    });
  });
  return { lineItems, customerMaterials };
};

/**
 * A small contractor part can be swallowed by retention and commission, and such a stage could
 * never be approved. Caught here, while the quotation can still be changed.
 */
const assertContractorIsPaid = async (quotation, rules, segment) => {
  const settings = await getSettings();
  const project = {
    agreedValue: quotation.total,
    contractorValue: quotation.contractorValue,
    taxRatio: quotation.gstAmount / quotation.total,
    commission: resolveCommissionRule(settings, segment),
    supply: rules,
  };
  const retention = (Number(settings.money?.retentionPercent) || 0) / 100;
  const short = quotation.stages.find((s) => s.amount > 0
    && round2(s.contractorAmount * (1 - retention) - stageCommission(project, s)) <= 0);
  if (short) {
    throw new ValidationError(
      `After commission and retention the contractor would be paid nothing for "${short.name}". `
      + 'Lower the company material on this quotation, or change the commission rule',
    );
  }
};

/** The office's standard wording for each kind of supply this quotation uses. */
export const supplyTermsFor = (terms, { lineItems = [], customerMaterials = [] }) => {
  const contractorBuys = !lineItems.length
    || lineItems.some((l) => l.suppliedBy !== 'company' && ['material', 'composite'].includes(l.costType));
  return [
    contractorBuys ? terms.contractor : '',
    lineItems.some((l) => l.suppliedBy === 'company') ? terms.company : '',
    customerMaterials.length ? terms.customer : '',
  ].map((t) => String(t || '').trim()).filter(Boolean).join('\n');
};

/**
 * The office's general terms often say the contractor brings the materials. Where the company or
 * the customer supplies some, that line would contradict the supply terms, so it is left out.
 */
export const termsBesideSupply = (terms, supplyTerms, { lineItems = [], customerMaterials = [] }) => {
  const othersSupply = customerMaterials.length > 0 || lineItems.some((l) => l.suppliedBy === 'company');
  if (!terms || !supplyTerms || !othersSupply) return terms;
  return terms
    .split('\n')
    .filter((line) => !/^\s*(\d+[.)]\s*)?the contractor is responsible for materials and labour unless stated otherwise\.?\s*$/i.test(line))
    .join('\n')
    .trim();
};

/**
 * Prepare an itemised quotation from the office's input: settle the defaults
 * (GST, contingency, stage plan), look up rate bands, and compute.
 */
export const buildItemisedQuotation = async (input, segment) => {
  const q = await getQuotationSettings();
  const supply = await getSupplyConfig(segment);
  const { lineItems, customerMaterials } = separateCustomerMaterials(await withNeeds(input.lineItems), supply.allowed);

  const itemIds = [...new Set(lineItems.map((l) => l.itemId).filter(Boolean))];
  const rateBands = new Map();
  if (itemIds.length) {
    const items = await ConstructionQuoteItem.find({ _id: { $in: itemIds } }).select('costType minRate maxRate labourRate labourMinRate labourMaxRate').lean();
    items.forEach((i) => rateBands.set(String(i._id), i));
  }

  const quotation = computeQuotation(
    {
      ...input,
      lineItems,
      discountBearer: supply.discountBearer,
      gstPercent: input.gstPercent ?? q.gstPercent,
      contingencyPercent: input.contingencyPercent ?? q.contingencyPercent,
      discountPercent: input.discountPercent ?? 0,
      stages: input.stages?.length ? input.stages : stageTemplateFor(q, segment),
    },
    { limits: q, rateBands },
  );
  // Copied so that a later change of settings never reaches this quotation.
  const rules = quotation.contractorValue === null ? null : {
    discountBearer: supply.discountBearer,
    contractorSeesCompanyPrices: supply.contractorSeesCompanyPrices,
    commissionOnCompanyMaterial: supply.commissionOnCompanyMaterial,
  };
  if (rules) await assertContractorIsPaid(quotation, rules, segment);
  return { ...quotation, customerMaterials, supply: rules };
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
  if (item.labourRate == null) return;
  if (item.labourRate > item.rate) throw new ValidationError('The rate without material cannot be more than the rate with material');
  if (item.labourMinRate != null && item.labourMaxRate != null && item.labourMinRate > item.labourMaxRate) {
    throw new ValidationError('The minimum rate without material cannot be more than the maximum');
  }
  if ((item.labourMinRate != null && item.labourRate < item.labourMinRate) || (item.labourMaxRate != null && item.labourRate > item.labourMaxRate)) {
    throw new ValidationError('The rate without material is outside its own range');
  }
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

/** Only work sold with its materials has a second price; on anything else it would mean nothing. */
const withoutStrayLabour = (item) => (item.costType === 'composite' && item.labourRate != null
  ? item
  : { ...item, labourRate: null, labourMinRate: null, labourMaxRate: null });

const sameRecipe = (a, b) => JSON.stringify((a || []).map((r) => [r.name, r.category || '', r.unit, r.quantity, r.rate]))
  === JSON.stringify((b || []).map((r) => [r.name, r.category || '', r.unit, r.quantity, r.rate]));

/** Whoever changes a recipe has to say it is checked again; an old tick never covers new quantities. */
const recipeFields = (data, item, performer) => {
  if (data.recipe === undefined && data.recipeChecked === undefined) return {};
  const recipe = data.recipe ?? item?.recipe ?? [];
  const changed = !item || !sameRecipe(recipe, item.recipe);
  const checked = Boolean(recipe.length) && (changed ? data.recipeChecked === true : data.recipeChecked ?? item.recipeChecked);
  const keepsTick = checked && !changed && item?.recipeChecked;
  return { recipe, recipeChecked: checked, recipeCheckedBy: checked ? (keepsTick ? item.recipeCheckedBy : performer) : null };
};

export const createQuoteItem = async (input, reqUser = null) => {
  const data = { ...withoutStrayLabour(input), ...recipeFields(input, null, extractPerformer(reqUser)) };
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
    ...withoutStrayLabour({
      costType: data.costType ?? item.costType,
      labourRate: data.labourRate !== undefined ? data.labourRate : item.labourRate,
      labourMinRate: data.labourMinRate !== undefined ? data.labourMinRate : item.labourMinRate,
      labourMaxRate: data.labourMaxRate !== undefined ? data.labourMaxRate : item.labourMaxRate,
    }),
  };
  assertBand(next);
  if (next.name.toLowerCase() !== item.name.toLowerCase() || next.group.toLowerCase() !== item.group.toLowerCase()) {
    await assertNoDuplicate(next, { excludeId: id });
  }

  const before = { name: item.name, rate: item.rate, status: item.status };
  const performer = extractPerformer(reqUser);
  // A recipe is per unit of work, so a new unit makes the old quantities wrong.
  const newUnit = data.unit !== undefined && data.unit !== item.unit && data.recipeChecked !== true;
  Object.assign(item, data, recipeFields(data, item.toObject(), performer), newUnit ? { recipeChecked: false } : {}, {
    labourRate: next.labourRate, labourMinRate: next.labourMinRate, labourMaxRate: next.labourMaxRate, updatedBy: performer,
  });
  await item.save();
  await audit('quote_item.updated', {
    entityId: item._id,
    before,
    after: { name: item.name, rate: item.rate, status: item.status },
    performedBy: performer,
  });
  return item.toObject();
};

const middle = (min, max) => round2((min + max) / 2);
const inside = (rate, min, max) => rate != null && rate >= min && rate <= max;

/**
 * Load a whole rate list. An item already on the rate card (same name and group) gets the new range;
 * its own rate is kept while it still fits, otherwise it moves to the middle, where new items start.
 * The rows are checked before this, so a bad list changes nothing.
 */
export const importRateList = async (rows, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const existing = await ConstructionQuoteItem.find(alive);
  const keyOf = (item) => `${item.group}|${item.name}`.toLowerCase();
  const byKey = new Map(existing.map((item) => [keyOf(item), item]));
  let order = existing.reduce((max, item) => Math.max(max, item.displayOrder || 0), 0);
  let created = 0;
  let updated = 0;

  for (const row of rows) {
    // The same price either way means there is no material in it: a survey, a drawing, a fee.
    const priced = row.withoutMin !== null && !(row.withoutMin === row.withMin && row.withoutMax === row.withMax);
    const service = row.withoutMin !== null && !priced;
    const item = byKey.get(keyOf(row));
    const fields = {
      unit: row.unit,
      costType: service ? 'other' : 'composite',
      minRate: row.withMin,
      maxRate: row.withMax,
      rate: inside(item?.rate, row.withMin, row.withMax) ? item.rate : middle(row.withMin, row.withMax),
      labourMinRate: priced ? row.withoutMin : null,
      labourMaxRate: priced ? row.withoutMax : null,
      labourRate: !priced ? null : inside(item?.labourRate, row.withoutMin, row.withoutMax) ? item.labourRate : middle(row.withoutMin, row.withoutMax),
      ...(row.description ? { description: row.description } : {}),
      updatedBy: performer,
    };
    if (item) {
      if (item.unit !== row.unit) item.recipeChecked = false; // its quantities were per the old unit
      Object.assign(item, fields);
      if (item.isModified(Object.keys(fields).filter((k) => k !== 'updatedBy'))) updated += 1;
      await item.save();
    } else {
      order += 1;
      await ConstructionQuoteItem.create({
        ...fields, name: row.name, group: row.group, displayOrder: order, segments: ['residential', 'commercial', 'budget_service'], createdBy: performer,
      });
      created += 1;
    }
  }
  await audit('quote_item.list_imported', { entityId: null, after: { rows: rows.length, created, updated }, performedBy: performer });
  return { created, updated, unchanged: rows.length - created - updated };
};

/**
 * Load draft recipes. They always arrive unchecked, and never replace one somebody has already
 * checked. Every work item must exist, so a misspelt name is noticed rather than lost.
 */
export const importRecipes = async (entries, reqUser = null) => {
  const items = await ConstructionQuoteItem.find({ ...alive, costType: 'composite' });
  const byName = new Map(items.map((i) => [i.name.toLowerCase(), i]));
  const missing = entries.filter((e) => !byName.has(e.item.toLowerCase())).map((e) => e.item);
  if (missing.length) {
    throw new ValidationError(`Not on the rate card as work with materials: ${missing.slice(0, 5).join('; ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`);
  }
  const performer = extractPerformer(reqUser);
  let saved = 0;
  let kept = 0;
  for (const entry of entries) {
    const item = byName.get(entry.item.toLowerCase());
    if (item.recipeChecked) {
      kept += 1;
      continue;
    }
    Object.assign(item, { recipe: entry.recipe, recipeChecked: false, recipeCheckedBy: null, updatedBy: performer });
    await item.save();
    saved += 1;
  }
  await audit('quote_item.recipes_imported', { entityId: null, after: { saved, kept }, performedBy: performer });
  return { saved, kept };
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
  const supply = await getSupplyConfig(segment);
  const asked = mongoose.isValidObjectId(requestId) && requestId
    ? (await PackageRequest.findById(requestId).select('materialChoice').lean())?.materialChoice || ''
    : '';
  return {
    items,
    supply: {
      /** What the customer asked for, and who that makes the starting supplier. '' = no answer. */
      customerChoice: asked,
      startSupplier: supplierForChoice(asked, supply.allowed),
      allowed: supply.allowed,
      defaultSupplier: supply.defaultSupplier,
      discountBearer: supply.discountBearer,
      terms: supply.terms,
    },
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
