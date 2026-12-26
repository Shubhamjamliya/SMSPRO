import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';

const schema = z.object({
  progressPercent: z.coerce.number().min(0).max(100).optional(),
  notes: z.string().trim().max(3000, 'Keep the note under 3000 letters').optional().default(''),
  // Shown as links to the customer and the office, so nothing but a web address is accepted.
  photos: z.array(z.string().trim().max(1000).regex(/^https?:\/\//i, 'A photo did not upload properly. Add it again'))
    .max(20, 'Up to 20 photos a day').optional().default([]),
  workers: z.preprocess((v) => (v === '' || v == null ? null : v),
    z.coerce.number().int('Workers must be a whole number').min(0).max(5000).nullable()).optional().default(null),
  noWork: z.boolean().optional().default(false),
  problem: z.string().trim().max(500, 'Keep the problem under 500 letters').optional().default(''),
});

export const validateDailyUpdateDto = (body = {}) => {
  const result = schema.safeParse(body || {});
  if (!result.success) throw new ValidationError(result.error.errors[0].message);
  return result.data;
};
