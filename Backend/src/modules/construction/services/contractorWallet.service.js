import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { Transaction } from '../../../core/payments/models/transaction.model.js';
import {
  getBalance,
  recordTransactionInSession,
} from '../../../core/payments/transaction.service.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';

/**
 * The office correcting a contractor's wallet by hand: waiving a fee that was charged wrongly,
 * clearing a balance after a dispute, a goodwill credit.
 *
 * Money never appears or disappears here. Every adjustment is TWO ledger entries written in ONE
 * database transaction: the contractor's wallet and the platform's own wallet take opposite
 * sides, so either both are recorded or neither is. It also needs a reason, and is written to the
 * activity record with who did it.
 */

/** A single adjustment above this is refused. A bigger correction is a conversation, not a form. */
export const MAX_ADJUSTMENT = 100000;
const MIN_REASON = 5;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const loadContractor = async (contractorId) => {
  const contractor = await ContractorProfile.findOne({ _id: contractorId, isDeleted: { $ne: true } })
    .select('businessName contractorCode')
    .lean();
  if (!contractor) throw new ValidationError('Contractor not found');
  return contractor;
};

/** The balance and the latest entries, newest first. */
export const getContractorWallet = async (contractorId, { limit = 15 } = {}) => {
  await loadContractor(contractorId);
  const entityId = new mongoose.Types.ObjectId(contractorId);
  const [balance, entries] = await Promise.all([
    getBalance('contractor', contractorId),
    Transaction.find({ entityType: 'contractor', entityId })
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 15, 1), 50))
      .lean(),
  ]);
  return {
    ...balance,
    maxAdjustment: MAX_ADJUSTMENT,
    entries: entries.map((t) => ({
      id: String(t._id),
      type: t.type,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      category: t.category,
      description: t.description,
      createdAt: t.createdAt,
      isAdjustment: t.category === 'adjustment',
    })),
  };
};

export const adjustContractorWallet = async (contractorId, body = {}, reqUser = null) => {
  const direction = body.direction;
  if (!['credit', 'debit'].includes(direction)) throw new ValidationError('Choose add money or take money');

  const amount = round2(body.amount);
  if (!(amount > 0)) throw new ValidationError('Enter an amount above zero');
  if (amount > MAX_ADJUSTMENT) {
    throw new ValidationError(`A single adjustment cannot be more than ₹${MAX_ADJUSTMENT.toLocaleString('en-IN')}`);
  }

  const reason = String(body.reason || '').trim();
  if (reason.length < MIN_REASON) throw new ValidationError('Give a reason, so the record explains itself');
  if (reason.length > 500) throw new ValidationError('Keep the reason under 500 characters');

  const contractor = await loadContractor(contractorId);
  const performer = extractPerformer(reqUser) || null;
  const before = await getBalance('contractor', contractorId);

  // Taking money must not eat into money reserved for a payout. Without a reserve it may take the
  // balance below zero, the same way the acceptance fee can: it is netted off the next credit.
  if (direction === 'debit' && before.lockedAmount > 0 && amount > before.availableBalance) {
    throw new ValidationError(
      `Only ₹${Math.max(before.availableBalance, 0).toLocaleString('en-IN')} is free. The rest is reserved for a payout.`,
    );
  }

  const description = direction === 'credit'
    ? `Adjustment by the office: ${reason}`
    : `Adjustment by the office (deducted): ${reason}`;
  const metadata = {
    adjustment: true,
    contractorId: String(contractorId),
    reason,
    direction,
    adjustedBy: performer ? { userId: performer.userId, name: performer.name } : null,
  };

  const session = await mongoose.startSession();
  let result;
  try {
    session.startTransaction();
    const contractorSide = await recordTransactionInSession(session, {
      entityType: 'contractor',
      entityId: String(contractorId),
      type: direction,
      amount,
      description,
      category: 'adjustment',
      module: 'construction',
      metadata,
      // A correction is not an earning: it must not inflate the contractor's lifetime earnings.
      countAsEarning: false,
      allowNegative: direction === 'debit',
    });
    // The platform takes the other side, so the books still balance.
    await recordTransactionInSession(session, {
      entityType: 'admin',
      entityId: 'platform',
      type: direction === 'credit' ? 'debit' : 'credit',
      amount,
      description: `Wallet adjustment for contractor ${contractor.businessName || contractorId}: ${reason}`,
      category: 'adjustment',
      module: 'construction',
      metadata: { ...metadata, counterpart: String(contractorSide.transaction._id) },
    });
    await session.commitTransaction();
    result = contractorSide;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }

  const after = round2(result.transaction.balanceAfter);
  const entry = await recordAudit({
    module: 'construction',
    entityType: 'contractor',
    entityId: contractorId,
    action: 'contractor.wallet_adjusted',
    before: { balance: before.balance },
    after: { balance: after, direction, amount, reason },
    performedBy: performer,
  });
  if (!entry) {
    // The money has moved and is in the ledger; the activity record is the second copy.
    // Nothing to roll back, but it must not pass silently.
    throw new ValidationError('The adjustment was made, but could not be written to the activity record. Please tell your developer.');
  }

  return { balance: after, previousBalance: before.balance, transactionId: String(result.transaction._id) };
};
