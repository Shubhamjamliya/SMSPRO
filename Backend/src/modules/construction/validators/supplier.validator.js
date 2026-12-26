import { z } from 'zod';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';

const text = (max) => z.string().trim().max(max, `Keep it under ${max} characters`);
const id = (label) => z.string({ required_error: `Choose ${label}` }).refine((v) => mongoose.Types.ObjectId.isValid(v), `Choose ${label}`);
/** A blank box is "missing", not zero: z.coerce alone would turn '' and null into 0. */
const number = (label) => z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z.coerce.number({ required_error: `Enter ${label}`, invalid_type_error: `Enter ${label}` }).finite(),
);
const optionalNumber = (max) => z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? 0 : v),
  z.coerce.number({ invalid_type_error: 'Enter a number' }).min(0, 'It cannot be negative').max(max, 'That is too large'),
);
const day = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : v),
  z.coerce.date({ invalid_type_error: 'Enter a valid date' }).nullable(),
);

const parse = (schema, body) => {
  const result = schema.safeParse(body ?? {});
  if (!result.success) throw new ValidationError(result.error.errors[0].message);
  return result.data;
};

const MONEY_MAX = 1000000000;

const supplierShape = {
  businessName: text(160).min(1, 'Enter the business name'),
  ownerName: text(120),
  phone: text(20),
  gstNumber: text(15).toUpperCase().refine((v) => !v || /^[0-9A-Z]{15}$/.test(v), 'A GST number has 15 letters and digits'),
  baseLocation: z.object({
    address: text(400).optional().default(''),
    city: text(80).optional().default(''),
    area: text(120).optional().default(''),
    state: text(80).optional().default(''),
    pincode: text(12).optional().default(''),
    lat: z.number().min(-90).max(90).nullish().transform((v) => v ?? null),
    lng: z.number().min(-180).max(180).nullish().transform((v) => v ?? null),
  }).nullable(),
  deliveryRadiusKm: number('how far they deliver').pipe(z.number().min(1, 'Delivery distance starts at 1 km').max(1000, 'Delivery distance is at most 1000 km')),
  categories: z.array(text(80)).max(100).transform((list) => [...new Set(list.filter(Boolean))]),
  materials: z.array(id('a material')).max(500),
  brands: z.array(id('a brand')).max(200),
  bank: z.object({
    accountName: text(120).optional().default(''),
    accountNumber: text(40).optional().default(''),
    ifsc: text(20).optional().default(''),
    upi: text(80).optional().default(''),
  }),
  notes: text(1000),
  status: z.enum(['pending', 'approved', 'rejected']),
  rejectionReason: text(500),
  isActive: z.boolean(),
};
const fileUrl = z.string().trim().min(1, 'Add a file').max(1000)
  .refine((v) => v.startsWith('/') || /^https?:\/\//i.test(v), 'That file could not be read. Please upload it again');
const supplierSchema = z.object(supplierShape).partial();

const withPhone = (data) => {
  if (data.phone === undefined) return data;
  const digits = data.phone.replace(/\D/g, '');
  if (digits.length < 10) throw new ValidationError('Enter a 10-digit phone number');
  return { ...data, phoneLast10: digits.slice(-10) };
};

export const validateCreateSupplierDto = (body) => {
  const data = parse(supplierSchema.required({ businessName: true, phone: true }), { businessName: '', phone: '', ...body });
  return withPhone(data);
};
export const validateUpdateSupplierDto = (body) => {
  const data = withPhone(parse(supplierSchema, body));
  if (!Object.keys(data).length) throw new ValidationError('Nothing to save');
  return data;
};

export const validateOrderDto = (body) => parse(z.object({
  supplierId: id('a supplier'),
  items: z.array(z.object({
    line: z.coerce.number().int().min(0),
    quantity: number('a quantity').pipe(z.number().gt(0, 'Quantity must be more than zero').max(10000000)),
    buyRate: number('the buying price').pipe(z.number().min(0, 'The price cannot be negative').max(MONEY_MAX)),
  }), { required_error: 'Pick at least one item' }).min(1, 'Pick at least one item').max(200),
  transportCharge: optionalNumber(MONEY_MAX),
  gstPercent: optionalNumber(28),
  deliveryDate: day,
  notes: text(1000).optional().default(''),
  overOrderReason: text(300).optional().default(''),
}), body);

export const validateReceiptDto = (body) => parse(z.object({
  items: z.array(z.object({
    line: z.coerce.number().int().min(0),
    received: number('how much arrived').pipe(z.number().min(0, 'It cannot be negative')),
    damaged: optionalNumber(10000000),
  })).min(1, 'Say how much arrived').max(200),
  reason: text(120).optional().default(''),
  note: text(1000).optional().default(''),
  photos: z.array(z.string().trim().min(1).max(1000)).max(12).optional().default([]),
  /** Only the office, confirming without the customer's code. */
  overrideReason: text(300).optional().default(''),
}), body);

export const validateDeliveryDto = (body) => ({
  ...validateReceiptDto(body),
  code: parse(z.object({ code: z.string({ required_error: 'Enter the customer’s code' }).trim().regex(/^\d{6}$/, 'The code has 6 digits') }), body).code,
});

export const validateWithdrawalDto = (body) => parse(z.object({
  amount: number('an amount').pipe(z.number().min(1, 'Ask for at least ₹1').max(MONEY_MAX)).transform((v) => Math.floor(v * 100) / 100),
}), body).amount;

export const validatePayoutDto = (body) => parse(z.object({
  reference: text(120).min(3, 'Enter the bank reference of the payment'),
}), body).reference;

export const validateComplaintDto = (body) => parse(z.object({
  text: text(500).min(3, 'Say what is wrong'),
}), body).text;

export const validateComplaintDecisionDto = (body) => parse(z.object({
  uphold: z.boolean(),
  note: text(500).min(3, 'Write a short answer: the customer and supplier will see it'),
  items: z.array(z.object({
    line: z.coerce.number().int().min(0),
    received: number('how much is good').pipe(z.number().min(0, 'It cannot be negative')),
    damaged: optionalNumber(10000000),
  })).max(200).optional().default([]),
}), body);

export const validatePaymentDto = (body) => parse(z.object({
  amount: number('the amount paid').pipe(z.number().gt(0, 'The amount must be more than zero').max(MONEY_MAX)),
  paidAt: day.transform((v) => v || new Date()),
  method: text(40).optional().default(''),
  reference: text(120).optional().default(''),
}), body);

/** What a supplier may change about themselves. Their phone, approval, on/off switch and the office's notes are not here. */
const {
  phone: _phone, status: _status, rejectionReason: _reason, isActive: _active, notes: _notes, ...ownShape
} = supplierShape;
const supplierSelfSchema = z.object({
  ...ownShape,
  documents: z.array(z.object({ type: text(120).min(1), url: fileUrl })).max(10),
}).partial();

export const validateSupplierSelfDto = (body, { full = false } = {}) => {
  const data = parse(full ? supplierSelfSchema.required({ businessName: true }) : supplierSelfSchema, full ? { businessName: '', ...body } : body);
  // Papers are checked by the office on approval, so they are only sent with a registration.
  if (!full) delete data.documents;
  if (!Object.keys(data).length) throw new ValidationError('Nothing to save');
  return data;
};

export const validateBillDto = (body) => parse(z.object({ url: fileUrl }), body).url;

/** A supplier's price for a booking, or "I don't have it" for each item. */
export const validateEnquiryReplyDto = (body) => parse(z.object({
  items: z.array(z.object({
    line: z.coerce.number().int().min(0),
    available: z.boolean(),
    rate: optionalNumber(MONEY_MAX),
  })).min(1, 'Answer for each item').max(200),
  transportCharge: optionalNumber(MONEY_MAX),
  deliveryDate: day,
  note: text(500).optional().default(''),
}), body);

const rate = number('a price').pipe(z.number().positive('A price must be more than zero').max(10000000, 'That price is too large'))
  .transform((v) => Math.round(v * 100) / 100);

export const validateOwnPricesDto = (body) => {
  const { items } = parse(z.object({
    items: z.array(z.object({ materialId: id('a material'), rate: rate.nullable() })).min(1, 'Nothing to save').max(500),
  }), body);
  if (new Set(items.map((i) => i.materialId)).size !== items.length) throw new ValidationError('An item is listed twice');
  return items;
};

export const validatePriceDecisionDto = (body) => {
  const data = parse(z.object({
    items: z.array(z.object({ id: id('a price'), rate: z.number().positive() })).min(1, 'Choose a price').max(500),
    approve: z.boolean(),
    reason: text(300).optional().default(''),
  }), body);
  if (!data.approve && !data.reason) throw new ValidationError('Say why, so the supplier can put it right');
  return data;
};
