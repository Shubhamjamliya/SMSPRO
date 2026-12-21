import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { buildPaginationOptions, buildPaginatedResult } from '../../../utils/helpers.js';
import { logger } from '../../../utils/logger.js';
import { Payment } from '../../../core/payments/models/payment.model.js';
import {
  createRazorpayOrder,
  getRazorpayKeyId,
  isRazorpayConfigured,
  verifyPaymentSignature,
} from '../../food/orders/helpers/razorpay.helper.js';
// AmcCategory is never used by name here, but describeServices() populates `categoryId`
// and Mongoose can only do that for a model that has been registered. Importing it makes
// that dependency explicit instead of relying on some other module having loaded it first.
import '../models/amcCategory.model.js';
import { pinZoneIds } from './amcCatalog.service.js';
import { setUpSubscription } from './amcMembershipVisits.service.js';
import { AmcSubcategory } from '../models/amcSubcategory.model.js';
import { AmcMembership } from '../models/amcMembership.model.js';
import { AmcSubscription } from '../models/amcSubscription.model.js';
import { allowedCategoryIds, zonesConfigured } from '../../construction/services/serviceZone.service.js';

/**
 * AMC memberships: the Silver / Gold / Diamond boxes on the AMC home screen, and what
 * happens when a customer buys one.
 *
 *   office  builds a membership  -> services + visits each + months + price
 *   customer opens the box       -> sees every service inside
 *   customer pays                -> a subscription starts; every service is theirs
 *                                   until `endsAt`, with its own visit allowance
 *
 * Money first, entitlement second: a subscription is `pending_payment` and gives
 * nothing until the payment is VERIFIED — by Razorpay's signature in the browser, or by
 * Razorpay's own webhook. Both can fire for one payment, so confirmation is idempotent.
 */

const alive = { isDeleted: { $ne: true } };
const live = { ...alive, status: 'active' };

const oid = (value) => new mongoose.Types.ObjectId(String(value));
const DAY_MS = 24 * 60 * 60 * 1000;

const audit = (entityType, action, extra) => recordAudit({
  module: 'amc',
  entityType,
  ...extra,
  action,
});

/** Escaped, so a name with "(" is a search and not a 500 or a ReDoS. */
const textSearch = (value) => {
  const term = String(value || '').trim();
  if (!term) return null;
  return { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
};

const reference = (id) => `#${String(id).slice(-6).toUpperCase()}`;

/**
 * `date` plus whole months, clamped to the end of a short month. Plain
 * `setMonth(+1)` turns 31 Jan into 3 March; a customer who paid on the 31st should
 * be covered until the end of February, not given an extra week.
 */
export const addMonths = (date, months) => {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + Number(months));
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
};

// ---------------------------------------------------------------- services in a plan

/**
 * Turn a membership's service lines into display rows, and say whether each can
 * actually be delivered today.
 *
 * A line is `available` only while its service AND that service's category are live.
 * The catalogue stays the owner: switching "RO repair" off there takes it out of every
 * plan that includes it, without anyone editing those plans.
 */
const describeServices = async (lines = []) => {
  const ids = [...new Set(lines.map((l) => String(l.subcategoryId)))];
  if (!ids.length) return [];
  const subs = await AmcSubcategory
    .find({ _id: { $in: ids.map(oid) } })
    .populate('categoryId', 'name slug icon status isDeleted')
    .lean();
  const byId = new Map(subs.map((s) => [String(s._id), s]));

  return lines.map((line) => {
    const sub = byId.get(String(line.subcategoryId));
    const category = sub?.categoryId && typeof sub.categoryId === 'object' ? sub.categoryId : null;
    const available = Boolean(
      sub && !sub.isDeleted && sub.status === 'active'
      && category && !category.isDeleted && category.status === 'active',
    );
    return {
      subcategoryId: String(line.subcategoryId),
      visits: line.visits,
      // What this plan says about the service; falls back to the catalogue's own wording.
      description: line.description || sub?.description || '',
      includes: line.includes?.length ? line.includes : (sub?.inclusions || []),
      ownDescription: line.description || '',
      ownIncludes: line.includes || [],
      contractorAmount: line.contractorAmount || 0,
      highlights: sub?.highlights || [],
      exclusions: sub?.exclusions || [],
      faqs: sub?.faqs || [],
      catalogDescription: sub?.description || '',
      catalogIncludes: sub?.inclusions || [],
      name: sub?.name || 'Removed service',
      icon: sub?.icon || 'wrench',
      image: sub?.image || '',
      tagline: sub?.tagline || '',
      categoryId: category ? String(category._id) : null,
      categoryName: category?.name || '',
      available,
    };
  });
};

/**
 * One plan's line merged with the shared service info. `bySub` is built from several plans
 * at once, so the wording must come from this plan's own line, never from another plan's.
 */
const lineOf = (bySub, line) => {
  const base = bySub.get(String(line.subcategoryId)) || {};
  return {
    ...base,
    visits: line.visits,
    description: line.description || base.catalogDescription || '',
    includes: line.includes?.length ? line.includes : (base.catalogIncludes || []),
    ownDescription: line.description || '',
    ownIncludes: line.includes || [],
    contractorAmount: line.contractorAmount || 0,
  };
};

const totalVisitsOf = (lines) => lines.reduce((sum, l) => sum + (Number(l.visits) || 0), 0);

/** Every service named in a plan must exist in the catalogue and not be deleted. */
const assertServicesExist = async (lines) => {
  const ids = lines.map((l) => l.subcategoryId);
  const found = await AmcSubcategory.find({ _id: { $in: ids.map(oid) }, ...alive }).select('_id').lean();
  if (found.length !== new Set(ids).size) {
    throw new ValidationError('One of the services you picked no longer exists. Refresh and choose again.');
  }
};

// ---------------------------------------------------------------- the office: memberships

const toAdminMembership = (doc, services, sold = 0) => ({
  ...doc,
  services,
  serviceCount: services.length,
  totalVisits: totalVisitsOf(services),
  // A plan with an unavailable service is hidden from customers; the office needs to know why.
  unavailableCount: services.filter((s) => !s.available).length,
  soldCount: sold,
});

export const listMemberships = async ({ status, search } = {}) => {
  const filter = { ...alive };
  if (status === 'active' || status === 'inactive') filter.status = status;
  const byName = textSearch(search);
  if (byName) filter.name = byName;

  const rows = await AmcMembership.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
  if (!rows.length) return [];

  const described = await describeServices(rows.flatMap((r) => r.services || []));
  const bySub = new Map(described.map((d) => [d.subcategoryId, d]));

  const soldGroups = await AmcSubscription.aggregate([
    { $match: { membershipId: { $in: rows.map((r) => r._id) }, 'payment.status': 'paid' } },
    { $group: { _id: '$membershipId', total: { $sum: 1 } } },
  ]);
  const soldBy = new Map(soldGroups.map((g) => [String(g._id), g.total]));

  return rows.map((row) => toAdminMembership(
    row,
    (row.services || []).map((line) => lineOf(bySub, line)),
    soldBy.get(String(row._id)) || 0,
  ));
};

export const getMembership = async (id) => {
  const row = await AmcMembership.findOne({ _id: id, ...alive }).lean();
  if (!row) throw new ValidationError('Plan not found');
  const services = await describeServices(row.services || []);
  const sold = await AmcSubscription.countDocuments({ membershipId: row._id, 'payment.status': 'paid' });
  return toAdminMembership(row, services, sold);
};

export const createMembership = async (data, reqUser = null) => {
  await assertServicesExist(data.services);
  const performer = extractPerformer(reqUser);
  const doc = await AmcMembership.create({ ...data, createdBy: performer, updatedBy: performer });
  await audit('amc_membership', 'amc_membership.created', {
    entityId: doc._id,
    after: { name: doc.name, price: doc.price, durationMonths: doc.durationMonths, services: doc.services.length },
    performedBy: performer,
  });
  return getMembership(doc._id);
};

export const updateMembership = async (id, data, reqUser = null) => {
  const doc = await AmcMembership.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Plan not found');
  if (data.services) await assertServicesExist(data.services);

  const before = { name: doc.name, status: doc.status, price: doc.price, durationMonths: doc.durationMonths };
  const performer = extractPerformer(reqUser);
  Object.assign(doc, data, { updatedBy: performer });
  await doc.save();
  await audit('amc_membership', 'amc_membership.updated', {
    entityId: doc._id,
    before,
    after: { name: doc.name, status: doc.status, price: doc.price, durationMonths: doc.durationMonths },
    performedBy: performer,
  });
  return getMembership(doc._id);
};

export const deleteMembership = async (id, reqUser = null) => {
  const doc = await AmcMembership.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Plan not found');
  const performer = extractPerformer(reqUser);
  doc.isDeleted = true;
  doc.deletedAt = new Date();
  doc.deletedBy = performer;
  await doc.save();
  await audit('amc_membership', 'amc_membership.deleted', {
    entityId: doc._id,
    before: { name: doc.name },
    performedBy: performer,
  });
  // Cover already sold lives on the subscription and is untouched.
  return { id: String(id) };
};

// ---------------------------------------------------------------- the customer: browsing

const toCustomerMembership = (row, services) => {
  const mrp = row.mrp != null && row.mrp > row.price ? row.mrp : null;
  return {
    id: String(row._id),
    name: row.name,
    tier: row.tier,
    tagline: row.tagline || '',
    badge: row.badge || '',
    description: row.description || '',
    image: row.image || '',
    durationMonths: row.durationMonths,
    price: row.price,
    mrp,
    advanceAmount: row.advanceAmount > 0 && row.advanceAmount < row.price ? row.advanceAmount : 0,
    balanceMode: row.balanceMode || 'per_visit',
    savePercent: mrp ? Math.round(((mrp - row.price) / mrp) * 100) : 0,
    serviceCount: services.length,
    totalVisits: totalVisitsOf(services),
    services: services.map((s) => ({
      id: s.subcategoryId,
      name: s.name,
      icon: s.icon,
      image: s.image,
      tagline: s.tagline,
      categoryName: s.categoryName,
      visits: s.visits,
      description: s.description || '',
      includes: s.includes || [],
      highlights: s.highlights || [],
      exclusions: s.exclusions || [],
      faqs: s.faqs || [],
    })),
    features: row.features || [],
    terms: row.terms || '',
  };
};

/**
 * Can this plan be sold at this pin?
 *
 * Every service in it must be live. Then the zone decides:
 *  - the plan names zones  -> the pin must fall inside one of them. This is the office's
 *    explicit choice, so the zones' own category settings are not consulted.
 *  - the plan names none   -> every service's category must be sold in the pin's zone.
 *    A bundle is all or nothing: selling a plan at a fixed price with one of its services
 *    undeliverable would short-change the customer.
 *
 * `allowed` is allowedCategoryIds' result (null = do not filter, [] = nothing) and
 * `pinZoneIds` the ids of the zones containing the pin (null = no usable pin).
 */
const isSellable = (row, services, allowed, pinZoneIds) => {
  if (!services.length || services.some((s) => !s.available)) return false;
  const chosen = (row.zoneIds || []).map(String);
  if (chosen.length) {
    if (pinZoneIds === null) return true; // no pin supplied: nothing to filter on, as elsewhere
    return pinZoneIds.some((id) => chosen.includes(id));
  }
  if (allowed === null) return true;
  return services.every((s) => allowed.includes(s.categoryId));
};

/** The boxes for the AMC home screen, narrowed to the customer's service address. */
export const listCustomerMemberships = async ({ lat, lng } = {}) => {
  const allowed = await allowedCategoryIds('amc', lat, lng);
  const pinZoneIdList = await pinZoneIds(lat, lng);

  const rows = await AmcMembership.find(live).sort({ displayOrder: 1, price: 1 }).lean();
  if (!rows.length) return [];

  const described = await describeServices(rows.flatMap((r) => r.services || []));
  const bySub = new Map(described.map((d) => [d.subcategoryId, d]));

  return rows
    .map((row) => ({
      row,
      services: (row.services || []).map((line) => lineOf(bySub, line)),
    }))
    .filter(({ row, services }) => isSellable(row, services, allowed, pinZoneIdList))
    .map(({ row, services }) => toCustomerMembership(row, services));
};

/** One box with everything inside it. Live-only and zone-checked, like the list. */
export const getCustomerMembership = async (id, { lat, lng } = {}) => {
  const row = await AmcMembership.findOne({ _id: id, ...live }).lean();
  if (!row) throw new ValidationError('That plan is no longer available');

  const services = await describeServices(row.services || []);
  const allowed = await allowedCategoryIds('amc', lat, lng);
  // Checked again here, not only in the list: a remembered link must not open a plan
  // the customer's area is not served for.
  if (!isSellable(row, services, allowed, await pinZoneIds(lat, lng))) {
    throw new ValidationError('That plan is not available in your area yet');
  }
  return toCustomerMembership(row, services);
};

// ---------------------------------------------------------------- what a customer owns

const effectiveStatus = (sub, now = new Date()) => {
  if (sub.status !== 'active') return sub.status;
  return sub.endsAt && new Date(sub.endsAt) < now ? 'expired' : 'active';
};

const daysBetween = (from, to) => Math.max(0, Math.ceil((new Date(to) - new Date(from)) / DAY_MS));

/** A subscription as the customer reads it. */
export const toCustomerSubscription = (doc, now = new Date()) => {
  const status = effectiveStatus(doc, now);
  const running = status === 'active';
  const services = (doc.services || []).map((s) => ({
    id: String(s.subcategoryId),
    name: s.name,
    icon: s.icon,
    visitsTotal: s.visitsTotal,
    visitsUsed: s.visitsUsed || 0,
    visitsLeft: s.assignment === 'cancelled' ? 0 : Math.max(0, s.visitsTotal - (s.visitsUsed || 0)),
    cancelled: s.assignment === 'cancelled',
  }));
  return {
    id: String(doc._id),
    reference: reference(doc._id),
    status,
    bookingType: doc.bookingType || 'membership',
    schedule: doc.schedule?.at
      ? { mode: doc.schedule.mode, at: doc.schedule.at, windowHours: doc.schedule.windowHours ?? null }
      : null,
    instantCharge: doc.instant?.charge || 0,
    cancellation: doc.status === 'cancelled'
      ? {
        reason: doc.cancelReason || doc.refunds?.[doc.refunds.length - 1]?.reason || '',
        at: doc.cancelledAt || null,
        refunded: Math.round((doc.refunds || []).reduce((n, r) => n + (Number(r.amount) || 0), 0) * 100) / 100,
      }
      : null,
    quote: doc.bookingType === 'inspection' && doc.quote?.status && doc.quote.status !== 'none'
      ? {
        status: doc.quote.status,
        price: doc.quote.price,
        // Contractor prices stay on the server: only what the customer pays goes out.
        coverPrice: doc.quote.coverPrice || doc.quote.price,
        addons: (doc.quote.addons || []).map((a) => ({ name: a.name, qty: a.qty, price: a.price })),
        feeDiscount: doc.quote.feeDiscount || 0,
        note: doc.quote.note || '',
        coverId: doc.quote.status === 'accepted' && doc.quote.coverId ? String(doc.quote.coverId) : null,
      }
      : null,
    plan: doc.plan,
    addons: (doc.addons || []).map((a) => ({ name: a.name, qty: a.qty, price: a.price })),
    services,
    visitsTotal: services.reduce((n, s) => n + s.visitsTotal, 0),
    visitsUsed: services.reduce((n, s) => n + s.visitsUsed, 0),
    startsAt: doc.startsAt,
    endsAt: doc.endsAt,
    totalDays: doc.startsAt && doc.endsAt ? daysBetween(doc.startsAt, doc.endsAt) : 0,
    daysLeft: running && doc.endsAt ? daysBetween(now, doc.endsAt) : 0,
    site: {
      address: doc.site?.address || '',
      area: doc.site?.area || '',
      city: doc.site?.city || '',
    },
    payment: { status: doc.payment?.status || 'pending', amount: doc.payment?.amount || 0 },
    createdAt: doc.createdAt,
  };
};

export const listMySubscriptions = async (customerId) => {
  const rows = await AmcSubscription.find({ customerId }).sort({ createdAt: -1 }).lean();
  const now = new Date();
  return rows.map((row) => toCustomerSubscription(row, now));
};

export const getMySubscription = async (customerId, id) => {
  const row = await AmcSubscription.findOne({ _id: id, customerId }).lean();
  if (!row) throw new ValidationError('Plan not found');
  return toCustomerSubscription(row);
};

// ---------------------------------------------------------------- buying

const checkoutOptions = (sub, { orderId, amountPaise }) => ({
  key: getRazorpayKeyId(),
  orderId,
  amount: amountPaise,
  currency: 'INR',
  name: 'AMC plan',
  description: `${sub.plan.name} — ${sub.plan.durationMonths} months`,
  notes: { subscriptionId: String(sub._id) },
});

/**
 * Create the Razorpay order for a subscription, or hand back the one it already has.
 * One order per subscription: a retry reuses it, so a failed attempt can never leave a
 * second, stray order that could be paid without the subscription knowing.
 *
 * The notes carry `type: 'amc_membership'`, NOT 'subscription' — the shared webhook
 * already treats 'subscription' as a Food delivery-plan payment and would claim it.
 */
export const ensureOrder = async (sub) => {
  const amountPaise = Math.round(Number(sub.payment.amount) * 100);
  if (sub.payment.gatewayOrderId) {
    return checkoutOptions(sub, { orderId: sub.payment.gatewayOrderId, amountPaise });
  }
  const order = await createRazorpayOrder(
    amountPaise,
    'INR',
    `AMC-${String(sub._id).slice(-8)}`,
    { module: 'amc', type: 'amc_membership', subscriptionId: String(sub._id) },
  );
  await AmcSubscription.updateOne(
    { _id: sub._id },
    { $set: { 'payment.gatewayOrderId': order.id, 'payment.gateway': 'razorpay' } },
  );
  sub.payment.gatewayOrderId = order.id;
  return checkoutOptions(sub, { orderId: order.id, amountPaise });
};

/**
 * Start buying a plan. The price, term and services are all read from the membership
 * here — nothing the browser sends can change what is charged.
 *
 * Returns `{ subscription, razorpay }`: the pending purchase and the checkout to open.
 */
export const purchaseMembership = async (customerId, dto) => {
  if (!isRazorpayConfigured()) {
    throw new ValidationError('Online payment is not available right now. Please try again later.');
  }

  const membership = await AmcMembership.findOne({ _id: dto.membershipId, ...live }).lean();
  if (!membership) throw new ValidationError('That plan is no longer available');

  const lines = await describeServices(membership.services || []);
  const lat = dto.location?.lat;
  const lng = dto.location?.lng;

  // The pin decides the zone, so once zones exist a purchase without one cannot be placed.
  if (!dto.location && await zonesConfigured()) {
    throw new ValidationError('Pin your address on the map so we can confirm we serve your area.');
  }
  const allowed = await allowedCategoryIds('amc', lat, lng);
  if (!isSellable(membership, lines, allowed, await pinZoneIds(lat, lng))) {
    throw new ValidationError('That plan is not available at your address yet.');
  }

  const price = Number(membership.price);
  const advance = Number(membership.advanceAmount) || 0;
  const payNow = advance > 0 && advance < price ? advance : price;
  const snapshot = {
    plan: {
      name: membership.name,
      tier: membership.tier,
      tagline: membership.tagline || '',
      durationMonths: membership.durationMonths,
      price,
      mrp: membership.mrp != null && membership.mrp > price ? membership.mrp : null,
      advanceAmount: payNow < price ? payNow : 0,
      balanceMode: membership.balanceMode || 'per_visit',
    },
    services: lines.map((l) => ({
      subcategoryId: oid(l.subcategoryId),
      categoryId: oid(l.categoryId),
      name: l.name,
      icon: l.icon,
      visitsTotal: l.visits,
      visitsUsed: 0,
      contractorAmount: Number(l.contractorAmount) || 0,
    })),
    contact: dto.contact,
    site: {
      ...dto.site,
      ...(dto.location ? { location: { type: 'Point', coordinates: [dto.location.lng, dto.location.lat] } } : {}),
    },
  };

  // The customer pressed "Pay" twice, or came back after closing checkout: carry on with
  // the unpaid purchase instead of piling up copies. Only when the price is unchanged —
  // its Razorpay order is for that amount.
  let sub = await AmcSubscription.findOne({
    customerId,
    membershipId: membership._id,
    status: 'pending_payment',
    'payment.status': 'pending',
    'payment.amount': payNow,
  });
  let created = false;
  if (sub) {
    sub.set(snapshot);
    await sub.save();
  } else {
    sub = await AmcSubscription.create({
      customerId,
      membershipId: membership._id,
      ...snapshot,
      payment: { status: 'pending', amount: payNow },
    });
    created = true;
    await audit('amc_subscription', 'amc_subscription.created', {
      entityId: sub._id,
      after: { plan: membership.name, amount: price, durationMonths: membership.durationMonths },
      performedBy: { userId: customerId, role: 'USER', actionAt: new Date() },
    });
  }

  // If Razorpay refuses, a brand-new purchase never became real — do not leave it behind.
  try {
    const razorpay = await ensureOrder(sub);
    return { subscription: toCustomerSubscription(sub.toObject()), razorpay };
  } catch (error) {
    logger.error(`[amc] could not open payment for subscription ${sub._id}: ${error.message}`);
    if (created) await AmcSubscription.deleteOne({ _id: sub._id, 'payment.status': 'pending' });
    throw new ValidationError('Could not start the payment. Please try again.');
  }
};

/** Re-open payment for a purchase the customer did not finish paying for. */
export const getPaymentCheckout = async (customerId, id) => {
  const sub = await AmcSubscription.findOne({ _id: id, customerId });
  if (!sub) throw new ValidationError('Plan not found');
  if (sub.payment?.status !== 'pending' || sub.status !== 'pending_payment') {
    throw new ValidationError('This plan is not waiting for payment');
  }
  if (!isRazorpayConfigured()) {
    throw new ValidationError('Online payment is not available right now. Please try again later.');
  }
  // A cover offered after an inspection can only be paid while that same price stands.
  if (sub.inspectionId) {
    const parent = await AmcSubscription.findById(sub.inspectionId).select('quote').lean();
    if (parent?.quote?.status !== 'sent' || parent.quote.price !== sub.plan.price) {
      throw new ValidationError('This price is no longer open. Check your inspection booking.');
    }
  }
  const razorpay = await ensureOrder(sub);
  return { subscription: toCustomerSubscription(sub.toObject()), razorpay };
};

/**
 * The customer drops a booking they have not paid for. Only an unpaid purchase can be
 * cancelled here — once money has moved, the office handles it as a refund. The update is
 * conditional, so a payment confirmed a moment earlier wins and the cancel is refused.
 */
export const cancelMyUnpaidSubscription = async (customerId, id, reason = '') => {
  const now = new Date();
  const cancelled = await AmcSubscription.findOneAndUpdate(
    { _id: id, customerId, status: 'pending_payment', 'payment.status': 'pending' },
    { $set: { status: 'cancelled', cancelledAt: now, cancelReason: String(reason || '').trim().slice(0, 300) || 'Cancelled by customer before payment' } },
    { new: true },
  );
  if (!cancelled) {
    const exists = await AmcSubscription.exists({ _id: id, customerId });
    if (!exists) throw new ValidationError('Plan not found');
    throw new ValidationError('This booking can no longer be cancelled here because it is already paid or closed.');
  }
  await audit('amc_subscription', 'amc_subscription.cancelled_unpaid', {
    entityId: cancelled._id,
    after: { reason: cancelled.cancelReason },
    performedBy: { userId: customerId, role: 'USER', actionAt: now },
  });
  return toCustomerSubscription(cancelled.toObject());
};

/**
 * Mark a purchase paid and start its cover.
 *
 * Called by the browser after checkout (with Razorpay's signature) AND by the webhook
 * (already authenticated by Razorpay's signature on the whole event). Both may fire for
 * the same payment, so whichever gets there first claims the subscription with one
 * conditional update and the other simply finds it already active.
 */
export const confirmMembershipPayment = async (
  id,
  { orderId, paymentId, signature } = {},
  { customerId = null, viaWebhook = false } = {},
) => {
  const sub = await AmcSubscription.findById(id);
  // A customer is only ever told about their own purchases.
  if (!sub || (customerId && String(sub.customerId) !== String(customerId))) {
    throw new ValidationError('Plan not found');
  }
  if (sub.payment?.status === 'paid') return toCustomerSubscription(sub.toObject());
  if (sub.payment?.status !== 'pending') throw new ValidationError('This plan is not waiting for payment');
  if (sub.status === 'cancelled') throw new ValidationError('This booking was cancelled');

  const orderIdClean = String(orderId || '').trim();
  const paymentIdClean = String(paymentId || '').trim();
  if (!orderIdClean || !paymentIdClean) throw new ValidationError('Payment details are missing');
  if (sub.payment.gatewayOrderId !== orderIdClean) {
    throw new ValidationError('That payment does not belong to this plan');
  }
  // From the browser the signature is the proof; from the webhook Razorpay already signed the event.
  if (!viaWebhook && !verifyPaymentSignature(orderIdClean, paymentIdClean, String(signature || '').trim())) {
    await audit('amc_subscription', 'amc_subscription.payment_failed', {
      entityId: sub._id,
      after: { reason: 'signature' },
      performedBy: { userId: sub.customerId, role: 'USER', actionAt: new Date() },
    });
    throw new ValidationError('Payment verification failed');
  }

  const reused = await AmcSubscription
    .findOne({ 'payment.gatewayPaymentId': paymentIdClean, _id: { $ne: sub._id } })
    .select('_id')
    .lean();
  if (reused) throw new ValidationError('That payment has already been used');

  const now = new Date();
  let claimed;
  try {
    claimed = await AmcSubscription.findOneAndUpdate(
      { _id: sub._id, 'payment.status': 'pending', status: { $ne: 'cancelled' } },
      {
        $set: {
          'payment.status': 'paid',
          'payment.gateway': 'razorpay',
          'payment.gatewayPaymentId': paymentIdClean,
          'payment.paidAt': now,
          status: 'active',
          startsAt: now,
          endsAt: addMonths(now, sub.plan.durationMonths),
        },
      },
      { new: true },
    );
  } catch (error) {
    // The unique index on the payment id: another subscription got this payment first.
    if (error?.code === 11000) throw new ValidationError('That payment has already been used');
    throw error;
  }
  if (!claimed) {
    // The other path got there first. Same outcome, nothing more to do.
    return toCustomerSubscription(await AmcSubscription.findById(sub._id).lean());
  }

  // The shared financial record. Failing to write it must not undo a payment that really
  // happened, so it is logged loudly instead of thrown.
  try {
    const record = await Payment.create({
      refType: 'amc_subscription',
      refId: claimed._id,
      userId: claimed.customerId,
      amount: claimed.payment.amount,
      method: 'razorpay',
      gateway: 'razorpay',
      gatewayOrderId: orderIdClean,
      gatewayPaymentId: paymentIdClean,
      status: 'success',
      module: 'amc',
      metadata: { type: 'amc_membership', plan: claimed.plan?.name, viaWebhook },
    });
    await AmcSubscription.updateOne({ _id: claimed._id }, { $set: { 'payment.paymentRecordId': record._id } });
  } catch (error) {
    logger.error(`[amc] payment record not written for subscription ${claimed._id}: ${error.message}`);
  }

  await audit('amc_subscription', 'amc_subscription.activated', {
    entityId: claimed._id,
    after: { amount: claimed.payment.amount, paymentId: paymentIdClean, endsAt: claimed.endsAt, viaWebhook },
    performedBy: { userId: claimed.customerId, role: 'USER', actionAt: now },
  });

  if (claimed.inspectionId) {
    await AmcSubscription.updateOne(
      { _id: claimed.inspectionId },
      { $set: { 'quote.status': 'accepted', 'quote.coverId': claimed._id, 'quote.respondedAt': now } },
    );
  }

  // Visits, balance rows and the search for a contractor. The money is already in, so a
  // failure here must not fail the payment; it is retried when the plan is next opened.
  await setUpSubscription(claimed._id).catch((error) => logger.error(`[amc] set-up failed for ${claimed._id}: ${error.message}`));

  return toCustomerSubscription(claimed.toObject());
};

// ---------------------------------------------------------------- the office: who has bought

const sumAmounts = (rows) => Math.round(rows.reduce((n, r) => n + (Number(r.amount) || 0), 0) * 100) / 100;

const toAdminSubscription = (doc, now = new Date()) => ({
  ...toCustomerSubscription(doc, now),
  customerId: String(doc.customerId),
  membershipId: doc.membershipId ? String(doc.membershipId) : null,
  inspected: doc.bookingType === 'inspection' && doc.services?.[0]?.visitsUsed > 0,
  contact: doc.contact,
  site: doc.site,
  paidAt: doc.payment?.paidAt || null,
  visitLog: (doc.visitLog || []).slice().reverse(),
  money: {
    collected: sumAmounts([
      ...(doc.payment?.status === 'paid' ? [doc.payment] : []),
      ...(doc.dues || []).filter((d) => d.status === 'paid'),
    ]),
    balanceDue: sumAmounts((doc.dues || []).filter((d) => d.status === 'due')),
    refunded: sumAmounts(doc.refunds || []),
  },
  needsContractor: doc.status === 'active'
    ? (doc.services || []).filter((s) => s.assignment === 'needs_admin').map((s) => s.name)
    : [],
});

/** Which slice of the list a tab means. Expired is derived, so it is a date test, not a status. */
const subscriptionScope = (kind, now) => {
  if (kind === 'active') return { status: 'active', endsAt: { $gte: now } };
  if (kind === 'expired') return { status: 'active', endsAt: { $lt: now } };
  if (kind === 'pending') return { status: 'pending_payment' };
  if (kind === 'cancelled') return { status: 'cancelled' };
  if (kind === 'to_quote') {
    return { status: 'active', bookingType: 'inspection', 'quote.status': 'none', 'services.visitsUsed': { $gte: 1 } };
  }
  if (kind === 'needs_contractor') {
    return { status: 'active', endsAt: { $gte: now }, 'services.assignment': 'needs_admin' };
  }
  return {};
};

export const listSubscriptions = async (query = {}) => {
  const { page, limit, skip } = buildPaginationOptions(query);
  const now = new Date();
  const filter = { ...subscriptionScope(query.status, now) };
  if (query.membershipId && mongoose.Types.ObjectId.isValid(query.membershipId)) {
    filter.membershipId = oid(query.membershipId);
  }
  const search = textSearch(query.search);
  if (search) {
    filter.$or = [{ 'contact.name': search }, { 'contact.phone': search }, { 'site.city': search }, { 'plan.name': search }];
  }

  const [docs, total, active, expired, pending, all, cancelled, needsContractor, toQuote] = await Promise.all([
    AmcSubscription.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AmcSubscription.countDocuments(filter),
    AmcSubscription.countDocuments(subscriptionScope('active', now)),
    AmcSubscription.countDocuments(subscriptionScope('expired', now)),
    AmcSubscription.countDocuments(subscriptionScope('pending', now)),
    AmcSubscription.countDocuments({}),
    AmcSubscription.countDocuments(subscriptionScope('cancelled', now)),
    AmcSubscription.countDocuments(subscriptionScope('needs_contractor', now)),
    AmcSubscription.countDocuments(subscriptionScope('to_quote', now)),
  ]);

  const result = buildPaginatedResult({
    docs: docs.map((d) => toAdminSubscription(d, now)),
    total,
    page,
    limit,
  });
  return {
    ...result,
    counts: { active, expired, pending, all, cancelled, needs_contractor: needsContractor, to_quote: toQuote },
  };
};

export const getSubscription = async (id) => {
  const doc = await AmcSubscription.findById(id).lean();
  if (!doc) throw new ValidationError('Plan not found');
  return toAdminSubscription(doc);
};
