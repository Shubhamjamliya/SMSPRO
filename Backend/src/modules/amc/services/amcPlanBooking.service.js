import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { logger } from '../../../utils/logger.js';
import { isRazorpayConfigured } from '../../food/orders/helpers/razorpay.helper.js';
import { zonesConfigured } from '../../construction/services/serviceZone.service.js';
import { ContractorProfile } from '../../construction/models/contractorProfile.model.js';
import '../models/amcCategory.model.js';
import { AmcPlan } from '../models/amcPlan.model.js';
import { AmcSubscription } from '../models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../models/amcMembershipVisit.model.js';
import { isServiceSoldAt } from './amcCatalog.service.js';
import { pickAddons } from './amcAddon.service.js';
import { addMonths, ensureOrder, toCustomerSubscription } from './amcMembership.service.js';
import { setUpSubscription } from './amcMembershipVisits.service.js';
import { tell } from './amcMembershipJobs.service.js';
import { earliestSlot, getInstantConfig, withinOpenHours } from '../utils/instant.js';

/**
 * Booking one catalogue plan (RO repair → Silver). It is stored as the same kind of record
 * a membership purchase is, with a single service, so visits, contractors, balance and
 * refunds all work exactly as they do for memberships.
 *
 *   direct      pay the advance (or full price) -> visits start
 *   inspection  pay the fee -> one inspection visit -> office sends a price ->
 *               customer pays it -> the cover starts with the same contractor
 */

const live = { isDeleted: { $ne: true }, status: 'active' };
const INSPECTION_MONTHS = 2;

const audit = (action, entityId, after, performedBy = null) => recordAudit({
  module: 'amc', entityType: 'amc_subscription', action, entityId, after, performedBy,
}).catch(() => {});

const loadPlan = async (planId) => {
  const plan = await AmcPlan.findOne({ _id: planId, ...live })
    .populate({ path: 'subcategoryId', populate: { path: 'categoryId', select: 'name slug status isDeleted' } })
    .lean();
  const sub = plan?.subcategoryId;
  const category = sub?.categoryId;
  if (!plan || !sub || sub.isDeleted || sub.status !== 'active' || sub.membershipOnly
    || !category || category.isDeleted || category.status !== 'active') {
    throw new ValidationError('That plan is no longer available');
  }
  return { plan, service: sub, category };
};

/** Everything money-related, worked out here so nothing the browser sends can change it. */
const termsFor = (plan, type) => {
  if (type === 'inspection') {
    if (!plan.inspectionEnabled) throw new ValidationError('Inspection is not offered for this plan');
    const fee = Number(plan.inspectionFee) || 0;
    return {
      name: `${plan.name} — inspection`,
      price: fee,
      payNow: fee,
      mrp: null,
      durationMonths: INSPECTION_MONTHS,
      visits: 1,
      advanceAmount: 0,
      balanceMode: 'per_visit',
      contractorAmount: Number(plan.inspectionContractorAmount) || 0,
    };
  }
  if (!plan.directEnabled || !(plan.directPrice > 0)) throw new ValidationError('This plan cannot be booked directly');
  if (!(plan.totalVisits > 0)) throw new ValidationError('This plan cannot be booked online yet. Please contact us.');
  const price = Number(plan.directPrice);
  const advance = Number(plan.advanceAmount) || 0;
  const payNow = advance > 0 && advance < price ? advance : price;
  return {
    name: plan.name,
    price,
    payNow,
    mrp: plan.directMrp != null && plan.directMrp > price ? plan.directMrp : null,
    durationMonths: plan.durationMonths,
    visits: plan.totalVisits,
    advanceAmount: payNow < price ? payNow : 0,
    balanceMode: plan.balanceMode || 'per_visit',
    contractorAmount: Number(plan.contractorAmount) || 0,
  };
};

/** What the booking screen shows before the customer pays. */
export const getPlanCheckout = async (planId, type, { lat, lng } = {}) => {
  const { plan, service } = await loadPlan(planId);
  if (!(await isServiceSoldAt(service, lat, lng))) {
    throw new ValidationError('That service is not available in your area yet');
  }
  const terms = termsFor(plan, type);
  const instant = type === 'inspection' ? await getInstantConfig() : null;
  return {
    // The contractor's share is the office's business, not the customer's.
    instant: instant ? { windowHours: instant.windowHours, charge: instant.charge, slotMinutes: instant.slotMinutes, openTime: instant.openTime, closeTime: instant.closeTime } : null,
    id: String(plan._id),
    type,
    name: `${service.name} · ${terms.name}`,
    tier: plan.tier,
    durationMonths: terms.durationMonths,
    price: terms.price,
    advanceAmount: terms.advanceAmount,
    balanceMode: terms.balanceMode,
    serviceCount: 1,
    totalVisits: terms.visits,
    services: [{ id: String(service._id), name: service.name, icon: service.icon, visits: terms.visits }],
  };
};

const snapshotOf = ({ plan, service, category }, terms, { contact, site, location, schedule, instant }) => ({
  schedule: schedule || { mode: '', at: null },
  instant: instant || { charge: 0, contractorShare: 0 },
  plan: {
    name: `${service.name} · ${terms.name}`,
    tier: plan.tier,
    tagline: plan.tagline || '',
    durationMonths: terms.durationMonths,
    price: terms.price,
    mrp: terms.mrp,
    advanceAmount: terms.advanceAmount,
    balanceMode: terms.balanceMode,
  },
  services: [{
    subcategoryId: service._id,
    categoryId: category._id,
    name: service.name,
    icon: service.icon,
    visitsTotal: terms.visits,
    visitsUsed: 0,
    contractorAmount: terms.contractorAmount,
  }],
  contact,
  site: {
    ...site,
    ...(location ? { location: { type: 'Point', coordinates: [location.lng, location.lat] } } : {}),
  },
});

const openCheckout = async (doc, created) => {
  try {
    const razorpay = await ensureOrder(doc);
    return { subscription: toCustomerSubscription(doc.toObject()), razorpay };
  } catch (error) {
    logger.error(`[amc] could not open payment for subscription ${doc._id}: ${error.message}`);
    if (created) await AmcSubscription.deleteOne({ _id: doc._id, 'payment.status': 'pending' });
    throw new ValidationError('Could not start the payment. Please try again.');
  }
};

export const bookPlan = async (customerId, planId, type, dto) => {
  const found = await loadPlan(planId);
  if (!dto.location && await zonesConfigured()) {
    throw new ValidationError('Pin your address on the map so we can confirm we serve your area.');
  }
  if (!(await isServiceSoldAt(found.service, dto.location?.lat, dto.location?.lng))) {
    throw new ValidationError('That service is not available at your address yet.');
  }

  let terms = termsFor(found.plan, type);
  if (type === 'inspection' && dto.schedule) {
    const config = await getInstantConfig();
    if (dto.schedule.mode === 'instant') {
      dto.schedule = { ...dto.schedule, windowHours: config.windowHours };
      dto.instant = { charge: config.charge, contractorShare: config.contractorShare };
      terms = { ...terms, price: round2(terms.price + config.charge), payNow: round2(terms.payNow + config.charge) };
    } else if (dto.schedule.at < earliestSlot(config.windowHours)) {
      throw new ValidationError(`Slots start ${config.windowHours} hours from now. To be visited sooner, choose Instant.`);
    } else if (!withinOpenHours(dto.schedule.at, config)) {
      throw new ValidationError('That time is outside our visiting hours. Choose another slot.');
    }
  }
  const free = terms.payNow <= 0;
  if (!free && !isRazorpayConfigured()) {
    throw new ValidationError('Online payment is not available right now. Please try again later.');
  }
  const snapshot = snapshotOf(found, terms, dto);
  const base = { customerId, planId: found.plan._id, bookingType: type === 'inspection' ? 'inspection' : 'plan' };

  if (free) {
    // One open free inspection at a time, so contractors cannot be flooded at no cost.
    const open = await AmcSubscription.exists({ ...base, status: 'active', 'services.visitsUsed': 0, endsAt: { $gte: new Date() } });
    if (open) throw new ValidationError('You already have this inspection booked. See "My plans".');
    const now = new Date();
    const doc = await AmcSubscription.create({
      ...base,
      ...snapshot,
      status: 'active',
      startsAt: now,
      endsAt: addMonths(now, terms.durationMonths),
      payment: { status: 'paid', amount: 0, paidAt: now },
    });
    await setUpSubscription(doc._id).catch((error) => logger.error(`[amc] set-up failed for ${doc._id}: ${error.message}`));
    await audit('amc_subscription.created', doc._id, { plan: snapshot.plan.name, amount: 0 });
    return { subscription: toCustomerSubscription(doc.toObject()), razorpay: null };
  }

  // Paid twice or came back after closing checkout: carry on with the unpaid one.
  let doc = await AmcSubscription.findOne({
    ...base, inspectionId: null, status: 'pending_payment', 'payment.status': 'pending', 'payment.amount': terms.payNow,
  });
  const created = !doc;
  if (doc) {
    doc.set(snapshot);
    await doc.save();
  } else {
    doc = await AmcSubscription.create({ ...base, ...snapshot, payment: { status: 'pending', amount: terms.payNow } });
    await audit('amc_subscription.created', doc._id, { plan: snapshot.plan.name, amount: terms.price });
  }
  return openCheckout(doc, created);
};

// ---------------------------------------------------------------- after the inspection

const round2 = (n) => Math.round(n * 100) / 100;

export const sendQuote = async (subscriptionId, { price, addons, deductFee = false, note = '' }, performer = null) => {
  const coverPrice = round2(Number(price));
  if (!Number.isFinite(coverPrice) || coverPrice < 1 || coverPrice > 10000000) throw new ValidationError('Enter the price for the yearly cover');
  const items = await pickAddons(addons);
  const doc = await AmcSubscription.findOne({ _id: subscriptionId, bookingType: 'inspection', status: 'active' }).lean();
  if (!doc) throw new ValidationError('This is not an inspection booking');
  if (!(doc.services[0]?.visitsUsed > 0)) throw new ValidationError('Send the price after the inspection visit is done');
  if (doc.quote?.status === 'accepted') throw new ValidationError('The customer has already paid for this price');

  const extras = round2(items.reduce((n, a) => n + a.price * a.qty, 0));
  // Only the inspection fee can be given back; the instant charge paid for the speed.
  const feeDiscount = deductFee ? Math.max(0, round2((doc.payment.amount || 0) - (doc.instant?.charge || 0))) : 0;
  const amount = round2(coverPrice + extras - feeDiscount);
  if (!(amount >= 1)) throw new ValidationError('The total has to be at least ₹1');

  await AmcSubscription.updateOne(
    { _id: doc._id, 'quote.status': { $ne: 'accepted' } },
    { $set: { 'quote.coverPrice': coverPrice, 'quote.addons': items, 'quote.feeDiscount': feeDiscount, 'quote.status': 'sent', 'quote.price': amount, 'quote.note': String(note).trim().slice(0, 600), 'quote.sentAt': new Date(), 'quote.respondedAt': null } },
  );
  await audit('amc_subscription.quote_sent', doc._id, { price: amount }, performer);
  tell('USER', doc.customerId, 'Your AMC price is ready', `₹${amount} after inspection. Open your plan to accept.`, `/amc/my-plans/${doc._id}`);
};

/**
 * Send the price the moment the contractor finishes inspecting, so the customer can accept on
 * the spot: the plan's price plus the add-ons picked, both from the office's own lists.
 * Anything unusual is left for the office under "To quote".
 */
export const autoQuote = async (subscriptionId) => {
  try {
    const doc = await AmcSubscription.findOne({ _id: subscriptionId, bookingType: 'inspection', status: 'active', 'quote.status': 'none' }).lean();
    if (!doc?.planId) return false;
    const visit = await AmcMembershipVisit.findOne({ subscriptionId: doc._id, status: 'completed' }).lean();
    const plan = await AmcPlan.findOne({ _id: doc.planId, ...live }).select('directPrice').lean();
    if (!visit || visit.needsOffice || !(plan?.directPrice > 0)) return false;
    await sendQuote(doc._id, { price: plan.directPrice, addons: visit.addons.map((a) => ({ addonId: String(a.addonId), qty: a.qty })) });
    return true;
  } catch (error) {
    logger.error(`[amc] automatic price not sent for ${subscriptionId}: ${error.message}`);
    return false;
  }
};

const ownQuote = async (customerId, subscriptionId) => {
  const doc = await AmcSubscription.findOne({ _id: subscriptionId, customerId, bookingType: 'inspection' }).lean();
  if (!doc || doc.quote?.status !== 'sent') throw new ValidationError('There is no price waiting for your answer');
  return doc;
};

export const declineQuote = async (customerId, subscriptionId) => {
  const doc = await ownQuote(customerId, subscriptionId);
  await AmcSubscription.updateOne(
    { _id: doc._id, 'quote.status': 'sent' },
    { $set: { 'quote.status': 'declined', 'quote.respondedAt': new Date() } },
  );
  await audit('amc_subscription.quote_declined', doc._id, {});
  return { declined: true };
};

/** Accepting is paying: the cover is created unpaid and becomes real when the money arrives. */
export const acceptQuote = async (customerId, subscriptionId) => {
  const doc = await ownQuote(customerId, subscriptionId);
  if (!isRazorpayConfigured()) throw new ValidationError('Online payment is not available right now. Please try again later.');
  const plan = await AmcPlan.findById(doc.planId).lean();
  if (!plan) throw new ValidationError('This plan is no longer available. Please contact us.');

  const price = doc.quote.price;
  const advance = Number(plan.advanceAmount) || 0;
  const payNow = advance > 0 && advance < price ? advance : price;

  // The person who inspected carries on, if they can still take work.
  const inspector = doc.services[0].contractorId
    ? await ContractorProfile.findOne({
      _id: doc.services[0].contractorId, isDeleted: { $ne: true }, status: 'approved', isActive: { $ne: false },
    }).select('_id').lean()
    : null;

  const { subcategoryId, categoryId, name, icon } = doc.services[0];
  const snapshot = {
    plan: {
      name: `${name} · ${plan.name}`,
      tier: plan.tier,
      tagline: plan.tagline || '',
      durationMonths: plan.durationMonths,
      price,
      mrp: null,
      advanceAmount: payNow < price ? payNow : 0,
      balanceMode: plan.balanceMode || 'per_visit',
    },
    services: [{
      subcategoryId,
      categoryId,
      name,
      icon,
      visitsTotal: Math.max(1, plan.totalVisits || 1),
      visitsUsed: 0,
      contractorAmount: Number(plan.contractorAmount) || 0,
      contractorId: inspector?._id || null,
      assignment: inspector ? 'assigned' : 'offering',
      assignedAt: inspector ? new Date() : null,
    }],
    addons: doc.quote.addons || [],
    contact: doc.contact,
    site: doc.site,
  };

  let cover = await AmcSubscription.findOne({
    inspectionId: doc._id, status: 'pending_payment', 'payment.status': 'pending', 'plan.price': price, 'payment.amount': payNow,
  });
  const created = !cover;
  if (!cover) {
    cover = await AmcSubscription.create({
      customerId,
      planId: plan._id,
      bookingType: 'plan',
      inspectionId: doc._id,
      ...snapshot,
      payment: { status: 'pending', amount: payNow },
    });
    await AmcSubscription.updateOne({ _id: doc._id }, { $set: { 'quote.coverId': cover._id } });
  } else {
    // The office may have re-sent the same total with different add-ons.
    cover.addons = snapshot.addons;
    await cover.save();
  }
  return openCheckout(cover, created);
};
