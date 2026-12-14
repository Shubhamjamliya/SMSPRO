import { addonsFor, pickAddons } from './amcAddon.service.js';
import { AmcPlan } from '../models/amcPlan.model.js';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { creditWallet } from '../../../core/payments/wallet.service.js';
import { Payment } from '../../../core/payments/models/payment.model.js';
import {
  createRazorpayOrder,
  getRazorpayKeyId,
  isRazorpayConfigured,
  verifyPaymentSignature,
} from '../../food/orders/helpers/razorpay.helper.js';
import { uploadImageBuffer } from '../../../services/cloudinary.service.js';
import { logger } from '../../../utils/logger.js';
import { ContractorProfile } from '../../construction/models/contractorProfile.model.js';
import { AmcSubscription } from '../models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../models/amcMembershipVisit.model.js';
import { advanceDispatch, tell } from './amcMembershipJobs.service.js';

/**
 * The visits of a bought membership, and the money still to be paid for them.
 */

const MAX_OTP_ATTEMPTS = 5;
const MAX_PHOTOS = 5;
const DAY = 24 * 60 * 60 * 1000;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const same = (a, b) => String(a) === String(b);
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const newOtp = () => String(crypto.randomInt(100000, 1000000));
const endOfDay = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

const audit = (action, entityId, after, performedBy = null) => recordAudit({
  module: 'amc', entityType: 'amc_membership_visit', action, entityId, after, performedBy,
}).catch(() => {});

// ---------------------------------------------------------------- setting up after the advance

/** Split an amount into `n` parts that add back to exactly the amount. */
export const splitAmount = (total, n) => {
  const paise = Math.round(total * 100);
  const each = Math.floor(paise / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? paise - each * (n - 1) : each) / 100);
};

/**
 * A cover paid for on the day of its inspection gets its first visit dated today, so the
 * contractor who is still there can start. Paid later, the office sets the date as usual.
 */
const startCoverToday = async (sub) => {
  if (!sub.inspectionId || !sub.services[0]?.contractorId) return;
  const inspected = await AmcMembershipVisit.exists({
    subscriptionId: sub.inspectionId, status: 'completed', completedAt: { $gte: startOfDay(Date.now()) },
  });
  if (!inspected) return;
  const first = await AmcMembershipVisit.updateOne(
    { subscriptionId: sub._id, sequence: 1, status: 'pending', date: null },
    { $set: { status: 'scheduled', date: new Date() } },
  );
  if (!first.modifiedCount) return;
  tell('CONTRACTOR', sub.services[0].contractorId, 'Customer accepted — you can start now', `${sub.plan.name}: today's visit is in My visits.`, '/contractor/amc-jobs');
};

/**
 * Create the visits (no dates yet) and the balance rows, then look for contractors.
 * Safe to call again: the unique index stops duplicate visits and dues are written once.
 */
export const setUpSubscription = async (subscriptionId) => {
  const sub = await AmcSubscription.findById(subscriptionId).lean();
  if (!sub || sub.status !== 'active') return;

  const rows = [];
  sub.services.forEach((service) => {
    for (let i = 1; i <= service.visitsTotal; i += 1) {
      rows.push({
        subscriptionId: sub._id,
        customerId: sub.customerId,
        subcategoryId: service.subcategoryId,
        serviceName: service.name,
        planName: sub.plan.name,
        sequence: i,
        totalForService: service.visitsTotal,
        contractorId: service.contractorId || null,
        otp: { code: newOtp(), attempts: 0 },
      });
    }
  });
  if (await AmcMembershipVisit.countDocuments({ subscriptionId: sub._id }) < rows.length) {
    await AmcMembershipVisit.insertMany(rows, { ordered: false }).catch((error) => {
      if (error?.code !== 11000) throw error;
    });
  }

  const balance = round2(sub.plan.price - sub.payment.amount);
  if (balance > 0 && !sub.dues?.length) {
    let dues;
    if (sub.plan.balanceMode === 'at_end') {
      dues = [{ kind: 'end', amount: balance, label: 'Balance, before the last visit' }];
    } else {
      const visits = await AmcMembershipVisit.find({ subscriptionId: sub._id })
        .sort({ subcategoryId: 1, sequence: 1 }).lean();
      const parts = splitAmount(balance, visits.length);
      dues = visits.map((v, i) => ({
        kind: 'visit',
        visitId: v._id,
        subcategoryId: v.subcategoryId,
        amount: parts[i],
        label: `${v.serviceName} — visit ${v.sequence}`,
      }));
    }
    await AmcSubscription.updateOne({ _id: sub._id, dues: { $size: 0 } }, { $set: { dues } });
  }

  // An inspection is booked for a time the customer chose: the visit starts out on it.
  if (sub.bookingType === 'inspection' && sub.schedule?.at) {
    await AmcMembershipVisit.updateOne(
      { subscriptionId: sub._id, sequence: 1, status: 'pending', date: null },
      { $set: { status: 'scheduled', date: sub.schedule.at } },
    );
  }

  await startCoverToday(sub);
  await advanceDispatch(sub._id);
};

// ---------------------------------------------------------------- what has to be paid first

/** The due that blocks this visit from starting, or null. */
const blockingDue = async (sub, visit) => {
  const perVisit = sub.dues.find((d) => d.kind === 'visit' && same(d.visitId, visit._id) && d.status === 'due');
  if (perVisit) return perVisit;
  const end = sub.dues.find((d) => d.kind === 'end' && d.status === 'due');
  if (!end) return null;
  const others = await AmcMembershipVisit.countDocuments({
    subscriptionId: sub._id, _id: { $ne: visit._id }, status: { $in: ['pending', 'scheduled', 'in_progress'] },
  });
  return others === 0 ? end : null;
};

// ---------------------------------------------------------------- paying a due

const dueCheckout = (sub, due) => ({
  key: getRazorpayKeyId(),
  orderId: due.gatewayOrderId,
  amount: Math.round(due.amount * 100),
  currency: 'INR',
  name: 'AMC plan',
  description: `${sub.plan.name} — ${due.label}`,
  notes: { subscriptionId: String(sub._id), dueId: String(due._id) },
});

export const getDueCheckout = async (customerId, subscriptionId, dueId) => {
  if (!isRazorpayConfigured()) throw new ValidationError('Online payment is not available right now.');
  const sub = await AmcSubscription.findOne({ _id: subscriptionId, customerId, status: 'active' }).lean();
  const due = sub?.dues.find((d) => same(d._id, dueId));
  if (!due || due.status !== 'due') throw new ValidationError('There is nothing to pay here');
  if (due.amount < 1) throw new ValidationError('This amount is too small to pay online. Contact support.');

  // One order per due, reused on retry. (It is cleared if the amount ever changes.)
  if (!due.gatewayOrderId) {
    const order = await createRazorpayOrder(Math.round(due.amount * 100), 'INR', `AMCD-${String(due._id).slice(-8)}`, {
      module: 'amc', type: 'amc_membership_due', subscriptionId: String(sub._id), dueId: String(due._id),
    });
    await AmcSubscription.updateOne({ _id: sub._id, 'dues._id': due._id }, { $set: { 'dues.$.gatewayOrderId': order.id } });
    due.gatewayOrderId = order.id;
  }
  return { razorpay: dueCheckout(sub, due) };
};

export const confirmDuePayment = async (
  subscriptionId,
  dueId,
  { orderId, paymentId, signature } = {},
  { customerId = null, viaWebhook = false } = {},
) => {
  const sub = await AmcSubscription.findById(subscriptionId).lean();
  if (!sub || (customerId && !same(sub.customerId, customerId))) throw new ValidationError('Plan not found');
  const due = sub.dues.find((d) => same(d._id, dueId));
  if (!due) throw new ValidationError('There is nothing to pay here');
  if (due.status === 'paid') return { paid: true };

  const order = String(orderId || '').trim();
  const payment = String(paymentId || '').trim();
  if (!order || !payment || due.gatewayOrderId !== order) throw new ValidationError('That payment does not belong to this amount');
  if (!viaWebhook && !verifyPaymentSignature(order, payment, String(signature || '').trim())) {
    throw new ValidationError('Payment verification failed');
  }
  const used = await AmcSubscription.exists({
    $or: [{ 'payment.gatewayPaymentId': payment }, { 'dues.gatewayPaymentId': payment }],
  });
  if (used) throw new ValidationError('That payment has already been used');

  const claimed = await AmcSubscription.updateOne(
    { _id: sub._id, dues: { $elemMatch: { _id: due._id, status: 'due' } } },
    { $set: { 'dues.$.status': 'paid', 'dues.$.gatewayPaymentId': payment, 'dues.$.paidAt': new Date() } },
  );
  if (!claimed.modifiedCount) return { paid: true };

  await Payment.create({
    refType: 'amc_subscription',
    refId: sub._id,
    userId: sub.customerId,
    amount: due.amount,
    method: 'razorpay',
    gateway: 'razorpay',
    gatewayOrderId: order,
    gatewayPaymentId: payment,
    status: 'success',
    module: 'amc',
    metadata: { type: 'amc_membership_due', dueId: String(due._id), viaWebhook },
  }).catch((error) => logger.error(`[amc] payment record not written for due ${due._id}: ${error.message}`));
  return { paid: true };
};

// ---------------------------------------------------------------- views

const otpVisible = (v) => v.status === 'scheduled' && v.date && new Date(v.date) <= endOfDay(Date.now() + DAY);

const baseVisit = (v) => ({
  id: String(v._id),
  subscriptionId: String(v.subscriptionId),
  subcategoryId: String(v.subcategoryId),
  serviceName: v.serviceName,
  planName: v.planName,
  sequence: v.sequence,
  totalForService: v.totalForService,
  date: v.date,
  status: v.status,
  beforePhotos: v.beforePhotos || [],
  afterPhotos: v.afterPhotos || [],
  note: v.note || '',
  startedAt: v.startedAt,
  completedAt: v.completedAt,
});

const contractorNames = async (ids) => {
  const rows = await ContractorProfile.find({ _id: { $in: ids.filter(Boolean) } })
    .select('businessName ownerName phone').lean();
  return new Map(rows.map((c) => [String(c._id), { name: c.businessName || c.ownerName, phone: c.phone }]));
};

/** Visits, dues, technicians and refunds of one plan, as its owner sees them. */
export const customerPlanExtras = async (customerId, subscriptionId) => {
  const sub = await AmcSubscription.findOne({ _id: subscriptionId, customerId }).lean();
  if (!sub) throw new ValidationError('Plan not found');
  const visits = await AmcMembershipVisit.find({ subscriptionId: sub._id }).select('+otp.code')
    .sort({ date: 1, serviceName: 1, sequence: 1 }).lean();
  const names = await contractorNames(sub.services.map((s) => s.contractorId));
  const blocking = new Map();
  for (const v of visits.filter((x) => x.status === 'scheduled')) {
    const due = await blockingDue(sub, v);
    if (due) blocking.set(String(v._id), String(due._id));
  }
  return {
    visits: visits.map((v) => ({
      ...baseVisit(v),
      payFirstDueId: blocking.get(String(v._id)) || null,
      otp: otpVisible(v) ? v.otp?.code || null : null,
    })),
    dues: sub.dues.filter((d) => d.status !== 'cancelled').map((d) => ({
      id: String(d._id), kind: d.kind, label: d.label, amount: d.amount, status: d.status, visitId: d.visitId ? String(d.visitId) : null,
    })),
    technicians: sub.services.map((s) => ({
      subcategoryId: String(s.subcategoryId),
      serviceName: s.name,
      cancelled: s.assignment === 'cancelled',
      technician: s.contractorId ? names.get(String(s.contractorId)) || null : null,
    })),
    refunds: (sub.refunds || []).map((r) => ({ serviceName: r.serviceName, amount: r.amount, reason: r.reason, at: r.at })),
  };
};

export const adminPlanExtras = async (subscriptionId) => {
  const sub = await AmcSubscription.findById(subscriptionId).lean();
  if (!sub) throw new ValidationError('Plan not found');
  const visits = await AmcMembershipVisit.find({ subscriptionId: sub._id }).sort({ serviceName: 1, sequence: 1 }).lean();
  const names = await contractorNames([
    ...sub.services.map((s) => s.contractorId),
    ...visits.map((v) => v.contractorId),
    ...sub.offers.map((o) => o.contractorId),
  ]);
  const inspecting = sub.bookingType === 'inspection';
  const plan = inspecting && sub.planId ? await AmcPlan.findById(sub.planId).select('directPrice').lean() : null;
  return {
    // Where the office's price after inspection starts from.
    suggestedPrice: plan?.directPrice || 0,
    inspectionFee: inspecting ? sub.payment?.amount || 0 : 0,
    services: sub.services.map((s) => ({
      subcategoryId: String(s.subcategoryId),
      name: s.name,
      visitsTotal: s.visitsTotal,
      visitsUsed: s.visitsUsed,
      contractorAmount: s.contractorAmount || 0,
      assignment: s.assignment,
      contractor: s.contractorId ? names.get(String(s.contractorId)) || null : null,
      offers: sub.offers
        .filter((o) => o.subcategoryIds.some((id) => same(id, s.subcategoryId)))
        .map((o) => ({ name: names.get(String(o.contractorId))?.name || 'Contractor', status: o.status, wholePlan: o.stage === 'all' })),
    })),
    visits: visits.map((v) => ({
      ...baseVisit(v),
      addons: v.addons || [],
      needsOffice: Boolean(v.needsOffice),
      contractor: v.contractorId ? names.get(String(v.contractorId))?.name || '' : '',
      payout: v.payout,
      otpAttempts: v.otp?.attempts || 0,
    })),
    dues: sub.dues.map((d) => ({ id: String(d._id), label: d.label, amount: d.amount, status: d.status, paidAt: d.paidAt })),
    refunds: (sub.refunds || []).map((r) => ({ serviceName: r.serviceName, amount: r.amount, reason: r.reason, at: r.at })),
  };
};

export const listContractorVisits = async (contractorId) => {
  const visits = await AmcMembershipVisit.find({ contractorId, status: { $ne: 'cancelled' } })
    .sort({ date: 1, createdAt: 1 }).lean();
  // Address and phone are shown only here: a visit has a contractorId only once the job is theirs.
  const subs = await AmcSubscription.find({ _id: { $in: visits.map((v) => v.subscriptionId) } })
    .select('contact site dues bookingType instant addons addonPayoutVisitId services.subcategoryId services.contractorAmount').lean();
  const byId = new Map(subs.map((s) => [String(s._id), s]));
  const out = [];
  for (const v of visits) {
    const sub = byId.get(String(v.subscriptionId));
    if (!sub) continue;
    const [lng, lat] = sub.site?.location?.coordinates || [];
    out.push({
      ...baseVisit(v),
      customer: { name: sub.contact?.name || '', phone: sub.contact?.phone || '' },
      address: [sub.site?.address, sub.site?.landmark, sub.site?.area, sub.site?.city].filter(Boolean).join(', '),
      location: lat != null ? { lat, lng } : null,
      amount: round2(
        (sub.services.find((s) => same(s.subcategoryId, v.subcategoryId))?.contractorAmount || 0)
        + (same(sub.addonPayoutVisitId, v._id) ? addonPay(sub.addons) : 0)
        + (v.sequence === 1 ? sub.instant?.contractorShare || 0 : 0),
      ),
      isInspection: sub.bookingType === 'inspection',
      // Inspection: what they reported. Paid cover: what still has to be fitted.
      reported: (v.addons || []).map((a) => ({ name: a.name, qty: a.qty })),
      toFit: !sub.addonPayoutVisitId && v.status !== 'completed'
        ? (sub.addons || []).map((a) => ({ name: a.name, qty: a.qty, amount: round2(a.contractorPrice * a.qty) }))
        : [],
      paymentPending: v.status === 'scheduled' ? Boolean(await blockingDue(sub, v)) : false,
      otpLocked: (v.otp?.attempts || 0) >= MAX_OTP_ATTEMPTS,
    });
  }
  // Dated visits first, then the ones still waiting for a date.
  return out.sort((a, b) => (a.date ? new Date(a.date).getTime() : Infinity) - (b.date ? new Date(b.date).getTime() : Infinity));
};

// ---------------------------------------------------------------- the office sets the date

export const scheduleVisit = async (visitId, { date }, performer = null) => {
  const when = new Date(date);
  if (!date || Number.isNaN(when.getTime())) throw new ValidationError('Choose a date');
  if (startOfDay(when) < startOfDay(Date.now())) throw new ValidationError('The date cannot be in the past');

  const visit = await AmcMembershipVisit.findById(visitId);
  if (!visit || !['pending', 'scheduled'].includes(visit.status)) throw new ValidationError('This visit cannot be rescheduled');
  const sub = await AmcSubscription.findById(visit.subscriptionId).lean();
  if (sub?.endsAt && startOfDay(when) > endOfDay(sub.endsAt)) throw new ValidationError('The date is after the plan ends');

  visit.date = when;
  visit.status = 'scheduled';
  visit.otp = { code: newOtp(), attempts: 0 };
  visit.beforePhotos = [];
  await visit.save();

  // Keep the booking's own time in step, so lists show what the office set.
  if (sub?.bookingType === 'inspection' && visit.sequence === 1) {
    await AmcSubscription.updateOne({ _id: sub._id }, { $set: { schedule: { mode: 'slot', at: when } } });
  }

  const label = when.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
  await audit('amc_membership_visit.scheduled', visit._id, { date: when }, performer);
  tell('USER', visit.customerId, 'Visit scheduled', `${visit.serviceName} on ${label}.`, `/amc/my-plans/${visit.subscriptionId}`);
  if (visit.contractorId) tell('CONTRACTOR', visit.contractorId, 'AMC visit scheduled', `${visit.serviceName} on ${label}.`, '/contractor/amc-jobs');
};

// ---------------------------------------------------------------- the contractor does the work

const ownVisit = async (contractorId, visitId) => {
  const visit = await AmcMembershipVisit.findOne({ _id: visitId, contractorId }).select('+otp.code');
  if (!visit) throw new ValidationError('Visit not found');
  return visit;
};

/** Photos are uploaded straight onto the visit; the app never supplies a URL. */
export const addVisitPhoto = async (contractorId, visitId, kind, file) => {
  if (!['before', 'after'].includes(kind)) throw new ValidationError('Choose before or after');
  if (!file?.buffer || !String(file.mimetype || '').startsWith('image/')) throw new ValidationError('Add a photo');
  const visit = await ownVisit(contractorId, visitId);
  const needed = kind === 'before' ? 'scheduled' : 'in_progress';
  if (visit.status !== needed) {
    throw new ValidationError(kind === 'before'
      ? 'A before photo is added before starting the visit'
      : 'Start the visit first, then add the after photo');
  }
  const field = kind === 'before' ? 'beforePhotos' : 'afterPhotos';
  if (visit[field].length >= MAX_PHOTOS) throw new ValidationError(`At most ${MAX_PHOTOS} photos`);
  const url = await uploadImageBuffer(file.buffer, 'amc/visits');
  await AmcMembershipVisit.updateOne({ _id: visit._id, status: needed }, { $push: { [field]: url } });
  return { url };
};

export const startVisit = async (contractorId, visitId, { otp }) => {
  const visit = await ownVisit(contractorId, visitId);
  if (visit.status !== 'scheduled') throw new ValidationError('This visit cannot be started');
  if (new Date(visit.date) > endOfDay(Date.now())) throw new ValidationError('This visit is not due yet');
  if (!visit.beforePhotos.length) throw new ValidationError('Add the before photo first');

  const sub = await AmcSubscription.findById(visit.subscriptionId).lean();
  const due = await blockingDue(sub, visit);
  if (due) throw new ValidationError(`The customer has to pay ₹${due.amount} before this visit can start`);

  // Count the attempt before comparing, so parallel guesses cannot dodge the limit.
  const counted = await AmcMembershipVisit.updateOne(
    { _id: visit._id, status: 'scheduled', 'otp.attempts': { $lt: MAX_OTP_ATTEMPTS } },
    { $inc: { 'otp.attempts': 1 } },
  );
  if (!counted.modifiedCount) throw new ValidationError('Too many wrong OTPs. Ask the office to reschedule the visit.');
  if (String(otp || '').trim() !== visit.otp?.code) throw new ValidationError('Wrong OTP. Ask the customer to read it again.');

  await AmcMembershipVisit.updateOne(
    { _id: visit._id, status: 'scheduled' },
    { $set: { status: 'in_progress', startedAt: new Date() } },
  );
  tell('USER', visit.customerId, 'Visit started', `${visit.serviceName} work has started.`, `/amc/my-plans/${visit.subscriptionId}`);
};

/** Pay the contractor for a completed visit, once. */
const addonPay = (addons = []) => round2(addons.reduce((n, a) => n + a.contractorPrice * a.qty, 0));

const payContractor = async (visit) => {
  if (!visit.contractorId) return;
  const sub = await AmcSubscription.findById(visit.subscriptionId).select('services plan addons instant').lean();
  let amount = sub?.services.find((s) => same(s.subcategoryId, visit.subcategoryId))?.contractorAmount || 0;
  // The contractor's part of an instant charge comes with the visit that was wanted quickly.
  if (visit.sequence === 1) amount = round2(amount + (sub?.instant?.contractorShare || 0));
  // Add-ons are fitted once, so they are paid with whichever visit is completed first.
  const extra = addonPay(sub?.addons);
  if (extra > 0) {
    const mine = await AmcSubscription.updateOne(
      { _id: visit.subscriptionId, $or: [{ addonPayoutVisitId: null }, { addonPayoutVisitId: visit._id }] },
      { $set: { addonPayoutVisitId: visit._id } },
    );
    if (mine.matchedCount) amount = round2(amount + extra);
  }
  if (!(amount > 0)) return;
  const claim = await AmcMembershipVisit.updateOne(
    { _id: visit._id, 'payout.status': { $in: ['none', 'failed'] } },
    { $set: { 'payout.status': 'paying', 'payout.amount': amount } },
  );
  if (!claim.modifiedCount) return;
  try {
    const { transaction } = await creditWallet({
      entityType: 'contractor',
      entityId: String(visit.contractorId),
      amount,
      description: `AMC visit: ${visit.serviceName} (${visit.planName}) visit ${visit.sequence}`,
      category: 'other',
      module: 'amc',
      metadata: { visitId: String(visit._id), subscriptionId: String(visit.subscriptionId) },
    });
    await AmcMembershipVisit.updateOne(
      { _id: visit._id },
      { $set: { 'payout.status': 'paid', 'payout.transactionId': String(transaction?._id || '') } },
    );
  } catch (error) {
    await AmcMembershipVisit.updateOne({ _id: visit._id }, { $set: { 'payout.status': 'failed' } });
    logger.error(`[amc] payout failed for visit ${visit._id}: ${error.message}`);
  }
};

/** Close a visit: count it against the plan and pay for it. */
const finishVisit = async (visit, { role, note = '', performer = null }) => {
  const from = role === 'ADMIN' ? { $in: ['scheduled', 'in_progress'] } : 'in_progress';
  const done = await AmcMembershipVisit.findOneAndUpdate(
    { _id: visit._id, status: from },
    { $set: { status: 'completed', completedAt: new Date(), completedByRole: role, note: String(note).trim().slice(0, 1000) } },
    { new: true },
  ).lean();
  if (!done) throw new ValidationError('This visit cannot be completed');

  await AmcSubscription.updateOne(
    { _id: done.subscriptionId, 'services.subcategoryId': done.subcategoryId },
    {
      $inc: { 'services.$.visitsUsed': 1 },
      $push: {
        visitLog: {
          subcategoryId: done.subcategoryId, serviceName: done.serviceName, action: 'used', note: done.note.slice(0, 300), by: performer, at: new Date(),
        },
      },
    },
  );
  await payContractor(done);
  await audit('amc_membership_visit.completed', done._id, { role }, performer);
  tell('USER', done.customerId, 'Visit completed', `${done.serviceName} visit ${done.sequence} is done.`, `/amc/my-plans/${done.subscriptionId}`);
};

/** The add-on list a contractor picks from while inspecting: this service's first. */
export const contractorAddonOptions = async (contractorId, visitId) => {
  const visit = await ownVisit(contractorId, visitId);
  return addonsFor(visit.subcategoryId, { forContractor: true });
};

export const completeVisit = async (contractorId, visitId, { note = '', addons, needsOffice = false } = {}) => {
  const visit = await ownVisit(contractorId, visitId);
  if (visit.status !== 'in_progress') throw new ValidationError('Start the visit first');
  if (!visit.afterPhotos.length) throw new ValidationError('Add the after photo first');
  const sub = await AmcSubscription.findById(visit.subscriptionId).select('bookingType').lean();
  const inspecting = sub?.bookingType === 'inspection';
  if (!inspecting && (addons?.length || needsOffice)) throw new ValidationError('Add-ons are reported on inspection visits only');
  if (needsOffice && !String(note).trim()) throw new ValidationError('Write what is needed that is not in the list');
  if (inspecting) {
    await AmcMembershipVisit.updateOne(
      { _id: visit._id, status: 'in_progress' },
      { $set: { addons: await pickAddons(addons), needsOffice: Boolean(needsOffice) } },
    );
  }
  await finishVisit(visit, { role: 'CONTRACTOR', note });
  return { subscriptionId: visit.subscriptionId, inspecting };
};

/** The office closing a visit itself (for example when the contractor's phone failed). */
export const adminCompleteVisit = async (visitId, { note = '' } = {}, performer = null) => {
  const visit = await AmcMembershipVisit.findById(visitId);
  if (!visit) throw new ValidationError('Visit not found');
  if (!String(note).trim()) throw new ValidationError('Say why the office is closing this visit');
  const sub = await AmcSubscription.findById(visit.subscriptionId).lean();
  if (await blockingDue(sub, visit)) throw new ValidationError('The customer has not paid for this visit yet');
  await finishVisit(visit, { role: 'ADMIN', note, performer });
};
