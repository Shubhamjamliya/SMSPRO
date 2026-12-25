import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';
import { SITE_ACCESS_LEVELS } from '../models/packageRequest.model.js';

const firstIssue = (result) => {
  const issue = result.error.errors[0];
  const where = issue.path.length && typeof issue.path[0] === 'string'
    ? `${issue.path.join('.')}: `
    : '';
  return `${where}${issue.message}`;
};

const parse = (schema, body) => {
  const result = schema.safeParse(body || {});
  if (!result.success) throw new ValidationError(firstIssue(result));
  return result.data;
};

/** Where the contractor was when they tapped. Optional: a phone may refuse location. */
const locationSchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  })
  .nullish();

export const validateStartJourneyDto = (body) => parse(z.object({ location: locationSchema }), body);

export const validateArrivalDto = (body) => parse(
  z.object({
    otp: z
      .string({ required_error: 'Enter the OTP the customer gives you' })
      .trim()
      .regex(/^\d{6}$/, 'The OTP is 6 digits'),
    location: locationSchema,
  }),
  body,
);

const optionalNumber = (max, label) => z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : v),
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(max, `${label} looks too large`).nullable(),
);

const optionalBool = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.boolean().nullable(),
);

const text = (max) => z.string().max(max).optional().transform((v) => (v || '').trim());

/** Materials the contractor lists from the site. No price: the office sets it when quoting. */
const materialSchema = z.object({
  itemId: z.string().trim().regex(/^[a-f\d]{24}$/i, 'Invalid material').nullish().transform((v) => v || null),
  description: z.string({ required_error: 'Every material needs a name' }).trim().min(1, 'Every material needs a name').max(200),
  unit: text(40),
  // A draft may leave it blank; sending the report requires it (checked below).
  quantity: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number({ invalid_type_error: 'Enter a quantity' }).gt(0, 'Quantity must be more than zero').max(1000000, 'Quantity is too large').nullable(),
  ),
  notes: text(300),
  floor: text(40),
  suggestedSupplier: z.enum(['contractor', 'company', 'customer', '']).nullish().transform((x) => x || ''),
});

const reportSchema = z.object({
  plotAreaSqft: optionalNumber(1000000, 'Plot area').optional().default(null),
  builtUpAreaSqft: optionalNumber(1000000, 'Built-up area').optional().default(null),
  floorsPlanned: optionalNumber(50, 'Floors').optional().default(null),
  measurements: text(2000),
  siteCondition: text(2000),
  access: z.enum([...SITE_ACCESS_LEVELS, '']).optional().default(''),
  waterAvailable: optionalBool.optional().default(null),
  electricityAvailable: optionalBool.optional().default(null),
  recommendedScope: text(2000),
  estimatedDurationDays: optionalNumber(3650, 'Duration').optional().default(null),
  observations: text(3000),
  notesForOffice: text(1000),
  photos: z.array(z.string().trim().min(1).max(1000)).max(20, 'Up to 20 photos').optional().default([]),
  materials: z.array(materialSchema).max(100, 'Up to 100 materials').optional().default([]),
});

/**
 * A draft may be half-filled; a submitted report may not. Submitting is final, and what
 * the office prices the job from, so the fields that make it usable are required then.
 */
export const validateVisitReportDto = (body = {}) => {
  const { submit, report } = parse(
    z.object({ submit: z.boolean().optional().default(false), report: reportSchema }),
    body,
  );

  if (submit) {
    if (!report.measurements) throw new ValidationError('Add the site measurements before sending the report');
    if (!report.siteCondition) throw new ValidationError('Describe the site condition before sending the report');
    if (!report.access) throw new ValidationError('Say how easy the site is to access');
    if (!report.builtUpAreaSqft && !report.plotAreaSqft) {
      throw new ValidationError('Enter the plot or built-up area');
    }
    if (!report.photos.length) throw new ValidationError('Add at least one site photo');
    if (report.materials.some((m) => !m.quantity)) throw new ValidationError('Enter a quantity for every material');
  }
  return { submit, report };
};

const MONEY_MAX = 1000000000;

const optionalPercent = (max, label) => z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(max, `${label} cannot be more than ${max}%`).optional(),
);

const lineItemSchema = z.object({
  itemId: z.string().trim().regex(/^[a-f\d]{24}$/i, 'Invalid rate card item').nullish().transform((v) => v || null),
  group: text(80),
  costType: z.enum(['material', 'labour', 'composite', 'other']).optional().default('composite'),
  specification: text(200),
  /** 'customer' lines are taken off the priced list on the server and never charged. */
  suppliedBy: z.enum(['contractor', 'company', 'customer']).optional().default('contractor'),
  description: z.string({ required_error: 'Every line needs a description' }).trim().min(1, 'Every line needs a description').max(200),
  unit: text(40),
  quantity: z.coerce.number({ invalid_type_error: 'Enter a quantity' }).gt(0, 'Quantity must be more than zero').max(100000000, 'Quantity is too large'),
  rate: z.coerce.number({ invalid_type_error: 'Enter a rate' }).min(0, 'Rate cannot be negative').max(MONEY_MAX, 'Rate is too large'),
});

const stageSchema = z.object({
  name: z.string().trim().min(1, 'Every stage needs a name').max(120),
  percentage: z.coerce.number({ invalid_type_error: 'Enter a percentage' }).min(0).max(100),
  description: text(300),
  isAdvance: z.boolean().optional().default(false),
});

/**
 * Two ways to quote. ITEMISED (`lineItems`): the office lists work lines and the server
 * computes subtotal, discount, contingency, GST, total and the stage amounts. LUMP SUM
 * (`price`): one number, for small jobs. Either way the totals the customer is bound by
 * are worked out server-side, never taken from the body.
 */
/** "Included" / "Not included" lines; blank ones are dropped. */
const scopeList = z.array(z.string().trim().max(200, 'Keep each included or not-included line under 200 characters'))
  .max(40, 'At most 40 lines')
  .optional()
  .default([])
  .transform((list) => list.filter(Boolean));

export const validateContractDto = (body = {}) => {
  const data = parse(
    z.object({
      lineItems: z.array(lineItemSchema).max(200, 'A quotation can hold at most 200 lines').optional().default([]),
      discountPercent: optionalPercent(100, 'Discount'),
      gstPercent: optionalPercent(28, 'GST'),
      contingencyPercent: optionalPercent(25, 'Contingency'),
      stages: z.array(stageSchema).max(20, 'At most 20 payment stages').optional().default([]),
      price: z.preprocess(
        (v) => (v === '' || v === null ? undefined : v),
        z.coerce.number({ invalid_type_error: 'Enter the agreed price' }).positive('Enter the agreed price').max(MONEY_MAX, 'That price looks too large').optional(),
      ),
      advanceAmount: optionalNumber(MONEY_MAX, 'Advance').optional().default(0),
      durationDays: optionalNumber(3650, 'Duration').optional().default(null),
      scope: text(3000),
      inclusions: scopeList,
      exclusions: scopeList,
      terms: z.string({ required_error: 'Add the terms of the contract' }).trim().min(10, 'Add the terms of the contract').max(5000),
      validDays: z.coerce.number().int().min(1).max(90).optional(),
    }),
    body,
  );

  if (data.lineItems.length > 0) {
    return { ...data, price: undefined, advanceAmount: 0 };
  }
  if (!data.price) throw new ValidationError('Add at least one line item, or enter the agreed price');
  const advance = data.advanceAmount || 0;
  if (advance > data.price) throw new ValidationError('The advance cannot be more than the price');
  return { ...data, advanceAmount: advance, stages: [] };
};

export const validateContractResponseDto = (body = {}) => parse(
  z.object({ note: z.string().max(500).optional().transform((v) => (v || '').trim()) }),
  body,
);
