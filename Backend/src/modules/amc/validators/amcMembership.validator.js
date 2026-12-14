import { z } from 'zod';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { AMC_PLAN_TIERS } from '../models/amcPlan.model.js';

/**
 * Validation for AMC memberships (the Silver/Gold/Diamond boxes) and for buying one.
 *
 * The price a customer pays is never read from the buying request — the service
 * re-reads it from the membership. These schemas only settle what the OFFICE types in
 * and the few things a customer supplies (who they are and where the visits happen).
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

const objectId = (message) => z
  .string({ required_error: message })
  .refine((v) => mongoose.Types.ObjectId.isValid(v), message);

const trimmedList = (values, max = 30, maxLen = 200) => (values || [])
  .map((v) => String(v || '').trim().slice(0, maxLen))
  .filter(Boolean)
  .slice(0, max);

// ---------- The office: membership ----------

const serviceLineSchema = z.object({
  subcategoryId: objectId('Choose a service'),
  visits: z.coerce.number({ invalid_type_error: 'Enter the number of visits' })
    .int('Visits must be a whole number')
    .min(1, 'Each service needs at least 1 visit')
    .max(60, 'At most 60 visits per service'),
  description: z.string().trim().max(600, 'Keep the service description under 600 characters').optional(),
  includes: z.array(z.string()).max(20, 'At most 20 points per service').optional(),
  contractorAmount: z.coerce.number({ invalid_type_error: 'Enter the contractor amount' })
    .min(0, 'The contractor amount cannot be negative').max(1000000).optional(),
});

const membershipSchema = z.object({
  name: z.string({ required_error: 'Plan name is required' }).trim().min(1, 'Plan name is required').max(120),
  tier: z.enum(AMC_PLAN_TIERS, { errorMap: () => ({ message: 'Choose a valid colour' }) }).optional(),
  tagline: z.string().trim().max(160).optional(),
  badge: z.string().trim().max(40).optional(),
  description: z.string().trim().max(2000).optional(),
  image: z.string().trim().max(1000).optional(),

  durationMonths: z.coerce.number({ invalid_type_error: 'Enter how many months the plan runs' })
    .int('Months must be a whole number')
    .min(1, 'The plan must run at least 1 month')
    .max(60, 'The plan cannot run longer than 60 months'),
  price: z.coerce.number({ invalid_type_error: 'Enter the price' })
    .min(1, 'Enter the price the customer pays')
    .max(10000000, 'That price looks too large'),
  mrp: z.union([
    z.null(),
    z.literal(''),
    z.coerce.number({ invalid_type_error: 'Enter the original price as a number' }).min(0).max(10000000),
  ]).optional(),

  services: z.array(serviceLineSchema).max(40, 'At most 40 services in one plan'),

  zoneIds: z.array(objectId('Choose a valid zone')).max(200).optional(),
  advanceAmount: z.coerce.number({ invalid_type_error: 'Enter the advance as a number' }).min(0).max(10000000).optional(),
  balanceMode: z.enum(['per_visit', 'at_end']).optional(),

  features: z.array(z.string()).max(30).optional(),
  terms: z.string().trim().max(3000).optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const rupees = (value) => Math.round(Number(value) * 100) / 100;

const cleanLine = (line) => ({
  ...line,
  description: (line.description || '').trim(),
  includes: trimmedList(line.includes, 20, 200),
});

const clean = (data) => {
  const out = {
    ...data,
    ...(data.services !== undefined ? { services: data.services.map(cleanLine) } : {}),
    ...(data.name !== undefined ? { name: data.name.trim() } : {}),
    ...(data.tagline !== undefined ? { tagline: data.tagline.trim() } : {}),
    ...(data.badge !== undefined ? { badge: data.badge.trim() } : {}),
    ...(data.description !== undefined ? { description: data.description.trim() } : {}),
    ...(data.image !== undefined ? { image: data.image.trim() } : {}),
    ...(data.terms !== undefined ? { terms: data.terms.trim() } : {}),
    ...(data.features !== undefined ? { features: trimmedList(data.features, 30) } : {}),
  };
  if (out.price !== undefined) out.price = rupees(out.price);
  if (out.mrp !== undefined) out.mrp = out.mrp === '' || out.mrp === null ? null : rupees(out.mrp);
  return out;
};

/** The same service twice would silently double its visits in the customer's cover. */
const assertServices = (services) => {
  if (!services.length) throw new ValidationError('Add at least one service to this plan.');
  const seen = new Set();
  services.forEach((line) => {
    if (seen.has(line.subcategoryId)) {
      throw new ValidationError('A service can only be added once. Change its visits instead.');
    }
    seen.add(line.subcategoryId);
  });
};

const assertAdvance = (price, advance) => {
  if (advance != null && Number(advance) > Number(price)) {
    throw new ValidationError('The advance cannot be more than the plan price.');
  }
  // Razorpay will not take less than one rupee.
  if (advance != null && Number(advance) > 0 && Number(advance) < 1) {
    throw new ValidationError('The advance must be at least 1 rupee, or 0 to collect the full price.');
  }
};

const assertMrp = (price, mrp) => {
  if (mrp != null && Number(mrp) > 0 && Number(mrp) <= Number(price)) {
    throw new ValidationError('The original price must be higher than the price the customer pays.');
  }
};

export const validateCreateMembershipDto = (body = {}) => {
  const data = clean(parse(membershipSchema, body));
  assertServices(data.services);
  assertMrp(data.price, data.mrp);
  assertAdvance(data.price, data.advanceAmount);
  return {
    advanceAmount: 0,
    balanceMode: 'per_visit',
    tier: 'other',
    tagline: '',
    badge: '',
    description: '',
    image: '',
    mrp: null,
    zoneIds: [],
    features: [],
    terms: '',
    displayOrder: 0,
    status: 'active',
    ...data,
  };
};

/** `current` is the stored membership, so a partial update is checked against the whole picture. */
export const validateUpdateMembershipDto = (body = {}, current = {}) => {
  const data = clean(parse(membershipSchema.partial(), body));
  if (data.services !== undefined) assertServices(data.services);
  assertMrp(data.price ?? current.price, data.mrp !== undefined ? data.mrp : current.mrp);
  assertAdvance(data.price ?? current.price, data.advanceAmount ?? current.advanceAmount);
  return data;
};

// ---------- The customer: buying one ----------

const phoneDigits = (value) => String(value || '').replace(/\D/g, '');

const purchaseSchema = z.object({
  membershipId: objectId('Choose a plan'),
  contact: z.object({
    name: z.string({ required_error: 'Please enter your name' }).trim().min(1, 'Please enter your name').max(120),
    phone: z.string({ required_error: 'Please enter a phone number' }),
  }),
  address: z.string({ required_error: 'Please enter the address' }).trim().min(3, 'Please enter the full address').max(300),
  landmark: z.string().trim().max(160).optional(),
  area: z.string().trim().max(120).optional(),
  city: z.string({ required_error: 'Please enter the city' }).trim().min(1, 'Please enter the city').max(120),
  state: z.string().trim().max(120).optional(),
  pincode: z.string().trim().max(10).optional(),
  location: z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  }).nullable().optional(),
});

const bookingSchema = purchaseSchema.omit({ membershipId: true }).extend({
  type: z.enum(['direct', 'inspection'], { errorMap: () => ({ message: 'Choose how to book' }) }),
  /** Inspections: come now, or at `scheduledAt`. */
  scheduleMode: z.enum(['instant', 'slot']).optional(),
  scheduledAt: z.string().trim().max(40).optional(),
});

const SLOT_DAYS_AHEAD = 8;

const scheduleFrom = (data) => {
  if (data.type !== 'inspection') return null;
  if (data.scheduleMode !== 'slot') return { mode: 'instant', at: new Date() };
  const at = new Date(data.scheduledAt || '');
  if (Number.isNaN(at.getTime())) throw new ValidationError('Choose a day and time for the visit');
  if (at.getTime() < Date.now() - 5 * 60 * 1000) throw new ValidationError('That time has already passed. Choose another slot.');
  if (at.getTime() > Date.now() + SLOT_DAYS_AHEAD * 24 * 60 * 60 * 1000) throw new ValidationError('Choose a slot within the next week');
  return { mode: 'slot', at };
};

const placeFrom = (data) => {
  const digits = phoneDigits(data.contact.phone);
  if (digits.length < 7 || digits.length > 15) throw new ValidationError('Please enter a valid phone number');
  const hasPin = data.location
    && Number.isFinite(data.location.lat) && Number.isFinite(data.location.lng)
    // 0,0 is the shape of a missing pin, never a real address.
    && !(data.location.lat === 0 && data.location.lng === 0);
  return {
    contact: { name: data.contact.name.trim(), phone: digits },
    site: {
      address: data.address.trim(),
      landmark: (data.landmark || '').trim(),
      area: (data.area || '').trim(),
      city: data.city.trim(),
      state: (data.state || '').trim(),
      pincode: (data.pincode || '').trim(),
    },
    location: hasPin ? { lat: data.location.lat, lng: data.location.lng } : null,
  };
};

export const validatePurchaseDto = (body = {}) => {
  const data = parse(purchaseSchema, body);
  return { membershipId: data.membershipId, ...placeFrom(data) };
};

export const validateBookingDto = (body = {}) => {
  const data = parse(bookingSchema, body);
  return { type: data.type, schedule: scheduleFrom(data), ...placeFrom(data) };
};

const paymentSchema = z.object({
  razorpayOrderId: z.string({ required_error: 'Payment details are missing' }).trim().min(1),
  razorpayPaymentId: z.string({ required_error: 'Payment details are missing' }).trim().min(1),
  razorpaySignature: z.string({ required_error: 'Payment details are missing' }).trim().min(1),
});

export const validatePaymentDto = (body = {}) => parse(paymentSchema, body);
