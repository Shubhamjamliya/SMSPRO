import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { creditWallet, debitWallet } from '../../../core/payments/wallet.service.js';
import { refundWalletBalance } from '../../food/user/services/userWallet.service.js';
import { logger } from '../../../utils/logger.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { AmcSubscription } from '../../amc/models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../../amc/models/amcMembershipVisit.model.js';
import { refundVisitingFee } from './packageRequest.service.js';
import { notify } from './notify.service.js';
import { customerVisitLink } from '../utils/packageLinks.js';

/**
 * The office cancels a booking.
 *
 * Money moves only as the office asked: the customer's refund goes to their wallet, and a
 * contractor who paid an acceptance fee for a visit that will now never happen gets it back.
 * The booking is claimed with one conditional update BEFORE any money moves, so pressing the
 * button twice cannot pay twice.
 */
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const reference = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const sum = (rows) => round2(rows.reduce((t, r) => t + (Number(r.amount) || 0), 0));

const tell = (ownerType, ownerId, title, message, link) => notify({
  ownerType, ownerId: String(ownerId), source: 'NEW_LEAD', title, message, link,
}).catch(() => {});

// ---------------------------------------------------------------- what can be cancelled

export const planMoney = (sub) => {
  const received = round2(
    (sub.payment?.status === 'paid' ? sub.payment.amount : 0) + sum((sub.dues || []).filter((d) => d.status === 'paid')),
  );
  return { received, refundable: Math.max(0, round2(received - sum(sub.refunds || []))) };
};

/** Null when the booking cannot be cancelled any more. */
export const cancelOptions = (kind, doc, visits = []) => {
  if (kind === 'plan') {
    if (!['active', 'pending_payment'].includes(doc.status)) return null;
    if (visits.some((v) => v.status === 'in_progress')) return null;
    return { refundable: planMoney(doc).refundable, partial: true, contractorFee: 0 };
  }
  if (['lost', 'won'].includes(doc.status) || doc.contract?.status === 'accepted') return null;
  if (doc.payment?.status === 'refunded') return null;
  const fee = doc.acceptanceFee || {};
  return {
    refundable: doc.payment?.status === 'paid' ? doc.payment.amount || 0 : 0,
    partial: false,
    contractorFee: fee.amount > 0 && !fee.refundedAt ? fee.amount : 0,
  };
};

// ---------------------------------------------------------------- AMC plan

const cancelPlan = async (id, { reason }, reqUser) => {
  const sub = await AmcSubscription.findById(id).lean();
  if (!sub) throw new ValidationError('Booking not found');
  const visits = await AmcMembershipVisit.find({ subscriptionId: id }).select('status contractorId').lean();
  const options = cancelOptions('plan', sub, visits);
  if (!options) {
    throw new ValidationError(sub.status === 'cancelled'
      ? 'This booking is already cancelled'
      : 'A visit is in progress. Close it before cancelling.');
  }

  // Everything the customer paid and has not had back goes to their wallet.
  const amount = options.refundable;

  const claim = await AmcSubscription.updateOne(
    { _id: id, status: sub.status },
    { $set: { status: 'cancelled', cancelledAt: new Date(), cancelReason: reason } },
  );
  if (!claim.modifiedCount) throw new ValidationError('This booking has just changed. Open it again.');

  let transactionId = '';
  if (amount > 0) {
    try {
      // Balance, wallet history and the profile balance together, so the customer can see it.
      await refundWalletBalance(sub.customerId, amount, `Refund: ${sub.plan.name} cancelled ${reference(id)}`, {
        module: 'construction',
        reasonCode: 'CANCELLATION_REFUND',
        refundTransactionId: `booking-cancel-${id}`,
        subscriptionId: String(id),
      });
      transactionId = `booking-cancel-${id}`;
    } catch (error) {
      await AmcSubscription.updateOne({ _id: id }, { $set: { status: sub.status, cancelledAt: null, cancelReason: '' } });
      logger.error(`[amc] cancel refund failed for ${id}: ${error.message}`);
      throw new ValidationError('The money could not be added to the wallet, so nothing was changed. Try again.');
    }
  }

  const doc = await AmcSubscription.findById(id);
  doc.services.forEach((s) => { s.assignment = 'cancelled'; });
  doc.offers.forEach((o) => { if (o.status === 'pending') o.status = 'closed'; });
  doc.dues.forEach((d) => { if (d.status === 'due') d.status = 'cancelled'; });
  if (doc.quote?.status === 'sent') doc.quote.status = 'declined';
  if (amount > 0) {
    doc.refunds.push({
      subcategoryId: doc.services[0]?.subcategoryId || new mongoose.Types.ObjectId(),
      serviceName: doc.plan.name,
      amount,
      reason,
      by: reqUser ? extractPerformer(reqUser) : null,
      at: new Date(),
      walletTransactionId: transactionId,
    });
  }
  await doc.save();
  await AmcMembershipVisit.updateMany(
    { subscriptionId: id, status: { $in: ['pending', 'scheduled'] } },
    { $set: { status: 'cancelled' } },
  );

  const contractors = new Set([
    ...(sub.services || []).map((s) => s.contractorId),
    ...(sub.offers || []).filter((o) => o.status === 'pending').map((o) => o.contractorId),
  ].filter(Boolean).map(String));
  contractors.forEach((contractorId) => tell(
    'CONTRACTOR', contractorId, 'AMC booking cancelled',
    `${sub.plan.name} (${reference(id)}) has been cancelled. Do not visit.`, '/contractor/amc-jobs',
  ));
  tell(
    'USER', sub.customerId, 'Your booking was cancelled',
    `${sub.plan.name} was cancelled.${amount > 0 ? ` ₹${amount} is in your wallet.` : ''}`, `/amc/my-plans/${id}`,
  );
  return { refunded: amount, contractorFeeReturned: 0 };
};

// ---------------------------------------------------------------- site visit

/** The contractor paid to take a visit that will not happen: give it back, once. */
const returnAcceptanceFee = async (request) => {
  const now = new Date();
  const claimed = await PackageRequest.findOneAndUpdate(
    { _id: request._id, 'acceptanceFee.amount': { $gt: 0 }, 'acceptanceFee.refundedAt': null },
    { $set: { 'acceptanceFee.refundedAt': now } },
    { new: true },
  ).lean();
  if (!claimed || !claimed.assignedContractorId) return 0;

  const amount = claimed.acceptanceFee.amount;
  const contractorId = String(claimed.assignedContractorId);
  const metadata = { packageRequestId: String(request._id) };
  try {
    const { transaction } = await creditWallet({
      entityType: 'contractor',
      entityId: contractorId,
      amount,
      description: `Site visit acceptance fee refunded — ${reference(request._id)} cancelled`,
      category: 'site_visit_acceptance_fee',
      module: 'construction',
      metadata,
      countAsEarning: false,
    });
    await PackageRequest.updateOne({ _id: request._id }, { $set: { 'acceptanceFee.refundTransactionId': transaction._id } });
  } catch (error) {
    await PackageRequest.updateOne({ _id: request._id }, { $set: { 'acceptanceFee.refundedAt': null } });
    logger.error(`[construction] fee return failed for ${request._id}: ${error.message}`);
    return 0;
  }
  debitWallet({
    entityType: 'admin',
    entityId: 'platform',
    amount,
    description: `Site visit acceptance fee refunded to contractor ${contractorId}`,
    category: 'site_visit_acceptance_fee',
    module: 'construction',
    metadata: { ...metadata, contractorId },
  }).catch((error) => logger.error(`[construction] admin debit for fee return failed (${request._id}): ${error.message}`));
  return amount;
};

const cancelVisit = async (id, { reason }, reqUser) => {
  const request = await PackageRequest.findById(id).lean();
  if (!request) throw new ValidationError('Booking not found');
  const options = cancelOptions('visit', request);
  if (!options) {
    throw new ValidationError(request.status === 'won' || request.contract?.status === 'accepted'
      ? 'The customer has accepted the quotation. Manage it from Projects.'
      : 'This booking is already cancelled');
  }
  const refund = options.refundable > 0;
  const now = new Date();

  // The fee refund is its own claim (and closes the booking); without one, close it here.
  if (refund) {
    await refundVisitingFee(id, { reason }, reqUser);
  } else {
    const claim = await PackageRequest.updateOne(
      { _id: id, status: { $nin: ['lost', 'won'] } },
      { $set: { status: 'lost' } },
    );
    if (!claim.modifiedCount) throw new ValidationError('This booking has just changed. Open it again.');
  }
  await PackageRequest.updateOne(
    { _id: id },
    { $set: { status: 'lost', cancelledAt: now, cancelReason: reason, 'offers.$[o].status': 'withdrawn', 'offers.$[o].respondedAt': now } },
    { arrayFilters: [{ 'o.status': 'offered' }] },
  );
  const fee = await returnAcceptanceFee(request);

  const contractors = new Set([
    request.assignedContractorId,
    ...(request.offers || []).filter((o) => o.status === 'offered').map((o) => o.contractorId),
  ].filter(Boolean).map(String));
  contractors.forEach((contractorId) => tell(
    'CONTRACTOR', contractorId, 'Site visit cancelled',
    `${request.package?.name || 'Package'} (${reference(id)}) has been cancelled. Do not visit.`,
    `/contractor/package-requests/${id}`,
  ));
  tell(
    'USER', request.customerId, 'Your booking was cancelled',
    `${request.package?.name || 'Your site visit'} was cancelled.${refund ? ` ₹${options.refundable} is in your wallet.` : ''}`,
    customerVisitLink(request, id),
  );
  return { refunded: refund ? options.refundable : 0, contractorFeeReturned: fee };
};

export const cancelBooking = async (kind, id, body = {}, reqUser = null) => {
  if (!['visit', 'plan'].includes(kind) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Booking not found');
  }
  const reason = String(body.reason || '').trim().slice(0, 300);
  if (!reason) throw new ValidationError('Write why you are cancelling');

  const input = { reason };
  const result = kind === 'plan' ? await cancelPlan(id, input, reqUser) : await cancelVisit(id, input, reqUser);
  await recordAudit({
    module: kind === 'plan' ? 'amc' : 'construction',
    entityType: kind === 'plan' ? 'amc_subscription' : 'package_request',
    entityId: id,
    action: 'booking.cancelled_by_office',
    after: { reason, ...result },
    performedBy: reqUser ? extractPerformer(reqUser) : undefined,
  });
  return result;
};
