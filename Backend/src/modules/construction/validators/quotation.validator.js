import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';
import { tidy } from './material.validator.js';

const SEGMENTS = ['residential', 'commercial', 'budget_service', 'amc'];

const firstIssue = (result) => {
  const issue = result.error.errors[0];
  const where = issue.path.length && typeof issue.path[0] === 'string' ? `${issue.path.join('.')}: ` : '';
  return `${where}${issue.message}`;
};

const money = (label, { required = false } = {}) => z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  required
    ? z.coerce.number({ required_error: `${label} is required`, invalid_type_error: `${label} is required` }).min(0, `${label} cannot be negative`).max(1000000000, `${label} is too large`)
    : z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(1000000000, `${label} is too large`).optional(),
);

/** A blank band edge means "no limit", so it is stored as null rather than 0. */
const bandEdge = (label) => z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(1000000000).nullable(),
);

const itemSchema = z.object({
  name: z.string({ required_error: 'Item name is required' }).trim().min(1, 'Item name is required').max(160),
  group: z.string({ required_error: 'Group is required' }).trim().min(1, 'Group is required').max(80),
  description: z.string().max(500).optional(),
  unit: z.string().max(40).optional(),
  costType: z.enum(['material', 'labour', 'composite', 'other']).optional(),
  specification: z.string().max(200).optional(),
  rate: money('Rate', { required: true }),
  minRate: bandEdge('Minimum rate').optional(),
  maxRate: bandEdge('Maximum rate').optional(),
  labourRate: bandEdge('Rate without material').optional(),
  labourMinRate: bandEdge('Minimum rate without material').optional(),
  labourMaxRate: bandEdge('Maximum rate without material').optional(),
  segments: z.array(z.enum(SEGMENTS)).max(4).optional(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const normalize = (data) => {
  const out = { ...data };
  if (out.name !== undefined) out.name = tidy(out.name);
  if (out.group !== undefined) out.group = tidy(out.group);
  if (out.description !== undefined) out.description = out.description.trim();
  if (out.specification !== undefined) out.specification = out.specification.trim();
  if (out.unit !== undefined) out.unit = tidy(out.unit) || 'sq.ft';
  if (out.segments !== undefined) out.segments = [...new Set(out.segments)];
  return out;
};

export const validateCreateQuoteItemDto = (body = {}) => {
  const result = itemSchema.safeParse(body);
  if (!result.success) throw new ValidationError(firstIssue(result));
  const d = result.data;
  return normalize({
    ...d,
    description: d.description ?? '',
    unit: d.unit ?? 'sq.ft',
    costType: d.costType ?? 'composite',
    specification: d.specification ?? '',
    minRate: d.minRate ?? null,
    maxRate: d.maxRate ?? null,
    labourRate: d.labourRate ?? null,
    labourMinRate: d.labourMinRate ?? null,
    labourMaxRate: d.labourMaxRate ?? null,
    segments: d.segments ?? [],
    displayOrder: d.displayOrder ?? 0,
    status: d.status || 'active',
  });
};

export const validateUpdateQuoteItemDto = (body = {}) => {
  const result = itemSchema.partial().safeParse(body);
  if (!result.success) throw new ValidationError(firstIssue(result));
  return normalize(result.data);
};

/** One row of a rate list: a work item with its price range with and without material. */
const importRowSchema = z.object({
  name: z.string().trim().min(1, 'the work item has no name').max(160, 'the name is over 160 characters'),
  group: z.string().trim().min(1, 'the stage or category is missing').max(80, 'the category is over 80 characters'),
  description: z.string().trim().max(500).optional().default(''),
  unit: z.string().trim().min(1, 'the unit is missing').max(40),
  withMin: money('the lowest rate with material', { required: true }),
  withMax: money('the highest rate with material', { required: true }),
  withoutMin: bandEdge('the lowest rate without material'),
  withoutMax: bandEdge('the highest rate without material'),
});

export const validateRateListDto = (body = {}) => {
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) throw new ValidationError('There are no rates in this list');
  if (rows.length > 500) throw new ValidationError('Import at most 500 items at a time');
  const seen = new Set();
  return rows.map((raw, index) => {
    const result = importRowSchema.safeParse(raw);
    const fail = (message) => { throw new ValidationError(`Row ${index + 1}${raw?.name ? ` (${String(raw.name).slice(0, 60)})` : ''}: ${message}`); };
    if (!result.success) fail(result.error.errors[0].message);
    const row = { ...result.data, name: tidy(result.data.name), group: tidy(result.data.group), unit: tidy(result.data.unit) };
    if ((row.withoutMin === null) !== (row.withoutMax === null)) fail('give both the lowest and highest rate without material, or neither');
    if (row.withMin > row.withMax || (row.withoutMin ?? 0) > (row.withoutMax ?? 0)) fail('the lowest rate is above the highest');
    if (row.withoutMin !== null && (row.withoutMin > row.withMin || row.withoutMax > row.withMax)) {
      fail('the rate without material is higher than the rate with material');
    }
    const key = `${row.group}|${row.name}`.toLowerCase();
    if (seen.has(key)) fail('this item is in the list twice');
    seen.add(key);
    return row;
  });
};
