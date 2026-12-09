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
