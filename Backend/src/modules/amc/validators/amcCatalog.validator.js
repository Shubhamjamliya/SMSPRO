import { z } from 'zod';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { AMC_PLAN_TIERS, AMC_BILLING_CYCLES } from '../models/amcPlan.model.js';

/**
 * Validation for the AMC catalogue — categories, subcategories and plans.
 *
 * Every figure the customer is charged is settled here and in the service layer,
 * never taken from the browser as-is: a price that arrives as a string, a negative
 * number or `NaN` is rejected rather than coerced into a booking.
 */

const firstIssue = (result) => {
  const issue = result.error.errors[0];
  const where = issue.path.length && typeof issue.path[0] === 'string' ? `${issue.path.join('.')}: ` : '';
  return `${where}${issue.message}`;
};

const parse = (schema, body) => {
  const result = schema.safeParse(body ?? {});
  if (!result.success) throw new ValidationError(firstIssue(result));
  return result.data;
};

export const slugify = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 140);

const trimmedList = (values, max = 30, maxLen = 200) => (values || [])
  .map((v) => String(v || '').trim().slice(0, maxLen))
  .filter(Boolean)
  .slice(0, max);

export const validateObjectId = (value, label = 'id') => {
  const id = String(value || '').trim();
  if (!id || !mongoose.Types.ObjectId.isValid(id)) throw new ValidationError(`Invalid ${label}`);
  return id;
};

export const validateStatusDto = (body = {}) => {
  const result = z.object({ status: z.enum(['active', 'inactive']) }).safeParse(body);
  if (!result.success) throw new ValidationError('Status must be active or inactive');
  return result.data;
};

const objectId = (message) => z
  .string({ required_error: message })
  .refine((v) => mongoose.Types.ObjectId.isValid(v), message);

/**
 * A real boolean, including from a form that sends strings. NOT `z.coerce.boolean()`:
 * that runs `Boolean("false")`, which is `true`, and would silently switch a payment
 * option back on.
 */
const boolish = z.preprocess((value) => {
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(v)) return true;
    if (['false', '0', 'no', 'off', ''].includes(v)) return false;
  }
  return value;
}, z.boolean({ invalid_type_error: 'Expected true or false' }));

/** A rupee figure that may be left blank. '' and null both mean "not set". */
const optionalMoney = (label) => z.union([
  z.null(),
  z.literal(''),
  z.coerce.number({ invalid_type_error: `Enter ${label} as a number` })
    .min(0, `${label} cannot be negative`)
    .max(10000000, `${label} looks too large`),
]).optional();

// ---------- Category ----------

const categorySchema = z.object({
  name: z.string({ required_error: 'Category name is required' })
    .trim().min(1, 'Category name is required').max(120),
  slug: z.string().trim().max(140).optional(),
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  icon: z.string().trim().max(40).optional(),
  image: z.string().trim().max(1000).optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const cleanCategory = (data) => ({
  ...data,
  ...(data.name !== undefined ? { name: data.name.trim() } : {}),
  ...(data.tagline !== undefined ? { tagline: data.tagline.trim() } : {}),
  ...(data.description !== undefined ? { description: data.description.trim() } : {}),
  ...(data.icon !== undefined ? { icon: data.icon.trim() || 'home' } : {}),
  ...(data.image !== undefined ? { image: data.image.trim() } : {}),
});

export const validateCreateCategoryDto = (body = {}) => {
  const data = cleanCategory(parse(categorySchema, body));
  const slug = slugify(data.slug || data.name);
  if (!slug) throw new ValidationError('Category name must contain at least one letter or number');
  return {
    tagline: '', description: '', icon: 'home', image: '', displayOrder: 0, status: 'active',
    ...data,
    slug,
  };
};

export const validateUpdateCategoryDto = (body = {}) => {
  const data = cleanCategory(parse(categorySchema.partial(), body));
  if (data.slug !== undefined || data.name !== undefined) {
    const slug = slugify(data.slug || data.name);
    if (!slug) throw new ValidationError('Category name must contain at least one letter or number');
    data.slug = slug;
  }
  return data;
};

// ---------- Subcategory ----------

const highlightSchema = z.object({
  icon: z.string().trim().max(40).optional(),
  title: z.string({ required_error: 'Give the highlight a title' })
    .trim().min(1, 'Give the highlight a title').max(120),
  description: z.string().trim().max(400).optional(),
});

const faqSchema = z.object({
  question: z.string({ required_error: 'Write the question' }).trim().min(1, 'Write the question').max(300),
  answer: z.string().trim().max(1500).optional(),
});

const subcategorySchema = z.object({
  categoryId: objectId('Choose a category'),
  name: z.string({ required_error: 'Service name is required' })
    .trim().min(1, 'Service name is required').max(120),
  slug: z.string().trim().max(140).optional(),
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().max(3000).optional(),
  icon: z.string().trim().max(40).optional(),
  image: z.string().trim().max(1000).optional(),
  highlights: z.array(highlightSchema).max(20, 'At most 20 highlights').optional(),
  inclusions: z.array(z.string()).max(40).optional(),
  exclusions: z.array(z.string()).max(40).optional(),
  faqs: z.array(faqSchema).max(20, 'At most 20 questions').optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  membershipOnly: z.boolean().optional(),
  zoneIds: z.array(objectId('Choose a valid zone')).max(200).optional(),
});

const cleanSubcategory = (data) => ({
  ...data,
  ...(data.name !== undefined ? { name: data.name.trim() } : {}),
  ...(data.tagline !== undefined ? { tagline: data.tagline.trim() } : {}),
  ...(data.description !== undefined ? { description: data.description.trim() } : {}),
  ...(data.icon !== undefined ? { icon: data.icon.trim() || 'wrench' } : {}),
  ...(data.image !== undefined ? { image: data.image.trim() } : {}),
  ...(data.inclusions !== undefined ? { inclusions: trimmedList(data.inclusions, 40) } : {}),
  ...(data.exclusions !== undefined ? { exclusions: trimmedList(data.exclusions, 40) } : {}),
  ...(data.highlights !== undefined
    ? {
      highlights: data.highlights.map((h) => ({
        icon: (h.icon || '').trim() || 'wrench',
        title: h.title.trim(),
        description: (h.description || '').trim(),
      })),
    }
    : {}),
  ...(data.faqs !== undefined
    ? { faqs: data.faqs.map((f) => ({ question: f.question.trim(), answer: (f.answer || '').trim() })) }
    : {}),
});

export const validateCreateSubcategoryDto = (body = {}) => {
  const data = cleanSubcategory(parse(subcategorySchema, body));
  const slug = slugify(data.slug || data.name);
  if (!slug) throw new ValidationError('Service name must contain at least one letter or number');
  return {
    tagline: '',
    description: '',
    icon: 'wrench',
    image: '',
    highlights: [],
    inclusions: [],
    exclusions: [],
    faqs: [],
    displayOrder: 0,
    status: 'active',
    ...data,
    slug,
  };
};

export const validateUpdateSubcategoryDto = (body = {}) => {
  const data = cleanSubcategory(parse(subcategorySchema.partial(), body));
  if (data.slug !== undefined || data.name !== undefined) {
    const slug = slugify(data.slug || data.name);
    if (!slug) throw new ValidationError('Service name must contain at least one letter or number');
    data.slug = slug;
  }
  return data;
};

// ---------- Plan ----------

const planSchema = z.object({
  subcategoryId: objectId('Choose the service this plan belongs to'),
  name: z.string({ required_error: 'Plan name is required' })
    .trim().min(1, 'Plan name is required').max(120),
  tier: z.enum(AMC_PLAN_TIERS, { errorMap: () => ({ message: 'Choose a valid tier' }) }).optional(),
  tagline: z.string().trim().max(160).optional(),
  badge: z.string().trim().max(40).optional(),
  description: z.string().trim().max(2000).optional(),
  image: z.string().trim().max(1000).optional(),

  durationMonths: z.coerce.number({ invalid_type_error: 'Enter the plan duration in months' })
    .int('Duration must be a whole number of months')
    .min(1, 'Duration must be at least 1 month')
    .max(60, 'Duration cannot be more than 60 months')
    .optional(),
  billingCycle: z.enum(AMC_BILLING_CYCLES, { errorMap: () => ({ message: 'Choose a valid billing cycle' }) }).optional(),
  totalVisits: z.coerce.number({ invalid_type_error: 'Enter the number of visits' })
    .int('Visits must be a whole number')
    .min(0, 'Visits cannot be negative')
    .max(60, 'At most 60 visits')
    .optional(),
  includedCallouts: z.coerce.number().int().min(0).max(365).optional(),
  responseTimeHours: z.coerce.number().int().min(0).max(720).optional(),

  directEnabled: boolish.optional(),
  directPrice: optionalMoney('the direct booking price'),
  directMrp: optionalMoney('the original price'),

  advanceAmount: optionalMoney('the advance'),
  balanceMode: z.enum(['per_visit', 'at_end']).optional(),
  contractorAmount: optionalMoney('the contractor amount'),
  inspectionContractorAmount: optionalMoney('the contractor amount for inspection'),

  inspectionEnabled: boolish.optional(),
  inspectionFee: optionalMoney('the inspection charge'),
  inspectionFromPrice: optionalMoney('the "from" price'),

  features: z.array(z.string()).max(30).optional(),
  terms: z.string().trim().max(3000).optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

/** '' / null / undefined all mean "not set"; anything else is rounded to paise. */
const money = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  return Math.round(Number(value) * 100) / 100;
};

const cleanPlan = (data) => {
  const out = {
    ...data,
    ...(data.name !== undefined ? { name: data.name.trim() } : {}),
    ...(data.tagline !== undefined ? { tagline: data.tagline.trim() } : {}),
    ...(data.badge !== undefined ? { badge: data.badge.trim() } : {}),
    ...(data.description !== undefined ? { description: data.description.trim() } : {}),
    ...(data.image !== undefined ? { image: data.image.trim() } : {}),
    ...(data.terms !== undefined ? { terms: data.terms.trim() } : {}),
    ...(data.features !== undefined ? { features: trimmedList(data.features, 30) } : {}),
  };
  ['directPrice', 'directMrp', 'inspectionFee', 'inspectionFromPrice'].forEach((key) => {
    if (out[key] !== undefined) out[key] = money(out[key]);
  });
  ['advanceAmount', 'contractorAmount', 'inspectionContractorAmount'].forEach((key) => {
    if (out[key] !== undefined) out[key] = money(out[key]) ?? 0;
  });
  return out;
};

/**
 * A plan has to be buyable SOME way. Checked against the merged result on an update,
 * so switching the last way off is caught even when the request only sends that one field.
 */
const assertSellable = (merged) => {
  const direct = merged.directEnabled !== false;
  const inspection = merged.inspectionEnabled === true;
  if (!direct && !inspection) {
    throw new ValidationError('Switch on direct booking, inspection booking, or both — a plan needs at least one.');
  }
  if (direct && !(Number(merged.directPrice) > 0)) {
    throw new ValidationError('Enter the direct booking price, or switch direct booking off.');
  }
  if (direct && merged.directMrp != null && Number(merged.directMrp) > 0
    && Number(merged.directMrp) <= Number(merged.directPrice)) {
    throw new ValidationError('The original price must be higher than the direct booking price.');
  }
  const advance = Number(merged.advanceAmount) || 0;
  if (direct && advance > 0 && (advance < 1 || advance > Number(merged.directPrice))) {
    throw new ValidationError('The advance must be between ₹1 and the price, or empty.');
  }
  if (inspection && merged.inspectionFee > 0 && merged.inspectionFee < 1) {
    throw new ValidationError('The inspection charge must be at least ₹1, or 0 for free.');
  }
  if (inspection && merged.inspectionFee == null) {
    throw new ValidationError('Enter the inspection charge (use 0 for a free inspection), or switch inspection off.');
  }
};

export const validateCreatePlanDto = (body = {}) => {
  const data = cleanPlan(parse(planSchema, body));
  const merged = {
    tier: 'other',
    durationMonths: 12,
    billingCycle: 'yearly',
    totalVisits: 1,
    includedCallouts: 0,
    responseTimeHours: 0,
    directEnabled: true,
    directPrice: null,
    directMrp: null,
    inspectionEnabled: false,
    inspectionFee: 0,
    inspectionFromPrice: null,
    tagline: '',
    badge: '',
    description: '',
    image: '',
    features: [],
    terms: '',
    displayOrder: 0,
    status: 'active',
    ...data,
  };
  assertSellable(merged);
  return merged;
};

/** `current` is the stored plan, so partial updates are validated against the whole picture. */
export const validateUpdatePlanDto = (body = {}, current = {}) => {
  const data = cleanPlan(parse(planSchema.partial(), body));
  assertSellable({
    directEnabled: current.directEnabled,
    directPrice: current.directPrice,
    directMrp: current.directMrp,
    advanceAmount: current.advanceAmount,
    inspectionEnabled: current.inspectionEnabled,
    inspectionFee: current.inspectionFee,
    ...data,
  });
  return data;
};
