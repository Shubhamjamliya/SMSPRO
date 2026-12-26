import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { logger } from '../../../utils/logger.js';
import { MaterialSupplier } from '../models/materialSupplier.model.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { SupplierOrder } from '../models/supplierOrder.model.js';
import { SupplierWithdrawal, OPEN_WITHDRAWAL_STATUSES } from '../models/supplierWithdrawal.model.js';
import { bookingMoney, paidOf, payableOf, round2 } from '../utils/supplierOrderMath.js';
import { getSettings } from './settings.service.js';
import { notify, notifyAdmins } from './notify.service.js';

/**
 * The supplier's wallet.
 *
 * A credit is a payment on the supplier order marked `wallet: true`, so "what is still owed" already
 * counts it and the same goods cannot be paid twice, by the wallet or by hand. Money can be taken out
 * once the order's waiting time is over and no complaint is open.
 */
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const audit = (action, extra) => recordAudit({ module: 'construction', entityType: 'supplier_withdrawal', ...extra, action });
const walletPaid = (order) => round2(order.payments.filter((p) => p.wallet && !p.voidedAt).reduce((s, p) => s + p.amount, 0));

// ---------- Crediting ----------

/** Take `amount` back out of an order's wallet credits, newest first. */
const takeBack = (order, amount, reason) => {
  let left = amount;
  for (let i = order.payments.length - 1; i >= 0 && left > 0.004; i -= 1) {
    const p = order.payments[i];
    if (!p.wallet || p.voidedAt) continue;
    p.voidedAt = new Date();
    p.voidReason = reason;
    const keep = round2(p.amount - left);
    left = Math.max(0, round2(left - p.amount));
    if (keep > 0) order.payments.push({ amount: keep, paidAt: p.paidAt, method: 'Wallet', wallet: true });
  }
  return round2(amount - left);
};

/**
 * Bring every wallet credit of one booking in line with what arrived and what the customer has paid.
 * Safe to run any number of times: after delivery, after money comes in or is struck out, after a complaint.
 *
 * All of a booking's supplier payments, by hand or to a wallet, stay within what the customer has paid.
 */
export const syncCredits = async (requestId) => {
  if (!await SupplierOrder.exists({ sourceType: 'material_request', sourceId: requestId, walletEligible: true })) return [];
  let changes = [];
  await mongoose.connection.transaction(async (session) => {
    changes = [];
    // Every writer of this booking's money goes through this line, so two at once collide and retry.
    await MaterialRequest.updateOne({ _id: requestId }, { $inc: { supplyVersion: 1 } }, { session, timestamps: false });
    const booking = await MaterialRequest.findById(requestId).session(session).lean();
    if (!booking) return;
    const orders = await SupplierOrder.find({ sourceType: 'material_request', sourceId: requestId }).sort({ 'receipt.at': 1 }).session(session);
    const eligible = orders.filter((o) => o.walletEligible && o.status === 'delivered');
    const customerPaid = bookingMoney(booking).paid;
    const change = new Map();
    const note = (order, amount) => change.set(order, round2((change.get(order) || 0) + amount));

    for (const order of eligible) {
      const over = round2(paidOf(order) - payableOf(order));
      if (over > 0) note(order, -takeBack(order, over, 'Less arrived than was credited'));
    }
    let spent = round2(orders.reduce((s, o) => s + paidOf(o), 0));
    for (const order of [...eligible].reverse()) {
      if (spent - customerPaid <= 0.004) break;
      const back = takeBack(order, round2(spent - customerPaid), 'The customer’s payment was struck out');
      note(order, -back);
      spent = round2(spent - back);
    }
    // A cancelled booking owes the customer money back, so nothing new is promised out of it.
    if (booking.status !== 'cancelled') {
      for (const order of eligible) {
        const amount = Math.min(round2(payableOf(order) - paidOf(order)), round2(customerPaid - spent));
        if (amount <= 0.004) continue;
        order.payments.push({ amount: round2(amount), paidAt: new Date(), method: 'Wallet', wallet: true });
        note(order, round2(amount));
        spent = round2(spent + amount);
      }
    }
    for (const [order, amount] of change) {
      await order.save({ session });
      if (amount) changes.push({ orderId: order._id, supplierId: order.supplierId, number: order.number, amount });
    }
  });

  for (const c of changes) {
    await recordAudit({
      module: 'construction', entityType: 'supplier_order', entityId: c.orderId, action: c.amount > 0 ? 'supplier_order.wallet_credited' : 'supplier_order.wallet_reduced', after: { number: c.number, amount: c.amount },
    });
    notify({
      ownerType: 'MATERIAL_SUPPLIER',
      ownerId: String(c.supplierId),
      source: 'MATERIAL_DELIVERY',
      title: c.amount > 0 ? 'Added to your wallet' : 'Taken out of your wallet',
      message: `${inr(Math.abs(c.amount))} for ${c.number}.`,
      link: '/material-supplier/payments',
    }).catch(() => {});
  }
  return changes;
};

/** For callers whose own work is already saved: the sweep tries again later. */
export const syncCreditsSafely = (requestId) => syncCredits(requestId)
  .catch((error) => logger.error(`[construction] wallet not updated for booking ${requestId}: ${error.message}`));

/** Catches anything an event missed. */
export const sweepCredits = async () => {
  const ids = await SupplierOrder.distinct('sourceId', {
    sourceType: 'material_request', walletEligible: true, status: 'delivered', 'receipt.at': { $gte: new Date(Date.now() - 60 * 86400000) },
  });
  for (const id of ids) await syncCreditsSafely(id);
  return ids.length;
};

// ---------- Balance ----------

const isHeld = (order, now) => order.complaint?.status === 'open' || !order.walletAvailableAt || order.walletAvailableAt > now;

/**
 *   held       credited, but still in its waiting time or under a complaint
 *   reserved   asked for and not paid yet
 *   available  what may be asked for now. Below zero when credit already taken out was later cancelled.
 */
export const walletOf = async (supplierId, session = null) => {
  const [orders, withdrawals] = [
    await SupplierOrder.find({ supplierId, walletEligible: true }).sort({ 'receipt.at': -1 }).session(session).lean(),
    await SupplierWithdrawal.find({ supplierId }).sort({ createdAt: -1 }).session(session).lean(),
  ];
  const now = new Date();
  const credits = orders.map((o) => ({
    orderId: String(o._id), number: o.number, amount: walletPaid(o), availableAt: o.walletAvailableAt, complaint: o.complaint?.status === 'open',
  })).filter((c) => c.amount > 0);
  const sum = (rows) => round2(rows.reduce((s, r) => s + r.amount, 0));
  const credited = sum(credits);
  const held = sum(orders.filter((o) => isHeld(o, now)).map((o) => ({ amount: walletPaid(o) })));
  const reserved = sum(withdrawals.filter((w) => OPEN_WITHDRAWAL_STATUSES.includes(w.status)));
  const paidOut = sum(withdrawals.filter((w) => w.status === 'paid'));
  return {
    held, reserved, paidOut, available: round2(credited - held - reserved - paidOut), credits, withdrawals,
  };
};

const hasBank = (bank = {}) => Boolean((bank.accountNumber && bank.ifsc) || bank.upi);
export const bankKey = (bank = {}) => crypto.createHash('sha256')
  .update([bank.accountName, bank.accountNumber, bank.ifsc, bank.upi].map((v) => String(v || '').trim().toLowerCase()).join('|'))
  .digest('hex');

const forSupplier = (w) => ({
  id: String(w._id), amount: w.amount, status: w.status, reference: w.reference, reason: w.rejectionReason, askedAt: w.createdAt, paidAt: w.paidAt,
});

export const getOwnWallet = async (supplierId) => {
  const [wallet, supplier, settings] = await Promise.all([walletOf(supplierId), MaterialSupplier.findById(supplierId).select('bank').lean(), getSettings()]);
  return {
    // Still shown after the office switches it off, so money already in it can be taken out.
    on: settings.materialSupply?.supplierWallet === true || wallet.credits.length > 0 || wallet.withdrawals.length > 0,
    available: wallet.available,
    held: wallet.held,
    reserved: wallet.reserved,
    paidOut: wallet.paidOut,
    hasBank: hasBank(supplier?.bank),
    credits: wallet.credits,
    withdrawals: wallet.withdrawals.map(forSupplier),
  };
};

export const requestWithdrawal = async (supplierId, amount) => {
  const supplier = await MaterialSupplier.findById(supplierId).select('businessName bank').lean();
  if (!hasBank(supplier?.bank)) throw new ValidationError('Add your bank account or UPI in your profile first');
  let row;
  try {
    await mongoose.connection.transaction(async (session) => {
      await MaterialSupplier.updateOne({ _id: supplierId }, { $inc: { walletVersion: 1 } }, { session, timestamps: false });
      const wallet = await walletOf(supplierId, session);
      if (wallet.reserved > 0) throw new ValidationError('Your last request is still with our office');
      if (amount > wallet.available) throw new ValidationError(`You can take out ${inr(Math.max(0, wallet.available))} now`);
      [row] = await SupplierWithdrawal.create([{ supplierId, amount }], { session });
    });
  } catch (error) {
    if (error?.code === 11000) throw new ValidationError('Your last request is still with our office');
    throw error;
  }
  await audit('supplier_withdrawal.requested', { entityId: row._id, after: { amount, supplier: supplier.businessName }, performedBy: { userId: supplierId, name: supplier.businessName, role: 'MATERIAL_SUPPLIER', actionAt: new Date() } });
  notifyAdmins({
    source: 'MATERIAL_DELIVERY', title: 'A supplier wants their money', message: `${supplier.businessName} asked for ${inr(amount)}.`, link: '/admin/construction/supplier-withdrawals',
  }).catch(() => {});
  return forSupplier(row.toObject());
};

// ---------- Office ----------

export const listWithdrawals = async (status = 'open') => {
  const filter = status === 'open' ? { status: { $in: OPEN_WITHDRAWAL_STATUSES } } : { status: { $in: ['paid', 'rejected'] } };
  const rows = await SupplierWithdrawal.find(filter).sort({ createdAt: status === 'open' ? 1 : -1 }).limit(200).lean();
  const suppliers = await MaterialSupplier.find({ _id: { $in: rows.map((r) => r.supplierId) } }).select('businessName phone bank bankCheckedKey').lean();
  const byId = new Map(suppliers.map((s) => [String(s._id), s]));
  return Promise.all(rows.map(async (w) => {
    const s = byId.get(String(w.supplierId)) || {};
    const open = OPEN_WITHDRAWAL_STATUSES.includes(w.status);
    const key = bankKey(s.bank);
    return {
      id: String(w._id),
      amount: w.amount,
      status: w.status,
      reference: w.reference,
      reason: w.rejectionReason,
      askedAt: w.createdAt,
      paidAt: w.paidAt,
      supplier: { id: String(w.supplierId), name: s.businessName || '', phone: s.phone || '' },
      bank: open ? s.bank || {} : w.paidTo,
      bankKey: open ? key : '',
      /** New or changed since the office last looked: it must be checked before any money goes. */
      bankToCheck: open && key !== s.bankCheckedKey,
      /** Below zero: credit was cancelled after they asked, so this much cannot be paid. */
      short: open ? Math.min(0, (await walletOf(w.supplierId)).available) : 0,
    };
  }));
};

const openRow = async (id, statuses, refusal) => {
  const row = await SupplierWithdrawal.findById(id).lean();
  if (!row) throw new ValidationError('Request not found');
  if (!statuses.includes(row.status)) throw new ValidationError(refusal);
  const supplier = await MaterialSupplier.findById(row.supplierId).select('businessName bank bankCheckedKey').lean();
  return { row, supplier };
};

const checkMoney = async (row) => {
  const { available } = await walletOf(row.supplierId);
  if (available < -0.004) throw new ValidationError(`Their wallet is short by ${inr(-available)}: reject this and let them ask again`);
};

const moveRow = async (row, set, action, performer) => {
  const saved = await SupplierWithdrawal.findOneAndUpdate({ _id: row._id, status: row.status }, { $set: set }, { new: true }).lean();
  if (!saved) throw new ValidationError('This request has just changed. Reload and try again.');
  await audit(`supplier_withdrawal.${action}`, { entityId: row._id, after: { amount: row.amount, reference: saved.reference, reason: saved.rejectionReason }, performedBy: performer });
  return saved;
};

const tell = (row, title, message) => notify({
  ownerType: 'MATERIAL_SUPPLIER', ownerId: String(row.supplierId), source: 'MATERIAL_DELIVERY', title, message, link: '/material-supplier/payments',
}).catch(() => {});

/** `seenKey` is the bank details the office had on screen, so a change made meanwhile is not waved through. */
export const markBankChecked = async (id, seenKey, reqUser = null) => {
  const { supplier } = await openRow(id, OPEN_WITHDRAWAL_STATUSES, 'This request is finished');
  if (bankKey(supplier.bank) !== seenKey) throw new ValidationError('The bank details have just changed. Reload and check them again.');
  await MaterialSupplier.updateOne({ _id: supplier._id }, { $set: { bankCheckedKey: seenKey } });
  await audit('supplier_withdrawal.bank_checked', { entityId: id, after: { supplier: supplier.businessName }, performedBy: extractPerformer(reqUser) });
};

export const approveWithdrawal = async (id, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const { row, supplier } = await openRow(id, ['requested'], 'Only a new request can be approved');
  const key = bankKey(supplier.bank);
  if (!hasBank(supplier.bank)) throw new ValidationError('This supplier has no bank account or UPI');
  if (key !== supplier.bankCheckedKey) throw new ValidationError('The bank details are new or have changed. Check them first.');
  await checkMoney(row);
  await moveRow(row, { status: 'approved', approvedBankKey: key, approvedAt: new Date(), approvedBy: performer }, 'approved', performer);
  tell(row, 'Withdrawal approved', `${inr(row.amount)} will be sent to your bank.`);
};

export const payWithdrawal = async (id, reference, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const { row, supplier } = await openRow(id, ['approved'], 'Approve the request before paying it');
  if (bankKey(supplier.bank) !== row.approvedBankKey) {
    await moveRow(row, { status: 'requested', approvedBankKey: '' }, 'sent_back', performer);
    throw new ValidationError('The bank details changed after you approved. Check them and approve again, and do not pay the old account.');
  }
  await checkMoney(row);
  const { accountName, accountNumber, ifsc, upi } = supplier.bank;
  await moveRow(row, {
    status: 'paid', reference, paidTo: { accountName, accountNumber, ifsc, upi }, paidAt: new Date(), paidBy: performer,
  }, 'paid', performer);
  tell(row, 'Money sent', `${inr(row.amount)} was sent to your bank (ref ${reference}).`);
};

export const rejectWithdrawal = async (id, reason, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const { row } = await openRow(id, OPEN_WITHDRAWAL_STATUSES, 'This request is finished');
  await moveRow(row, { status: 'rejected', rejectionReason: reason, rejectedBy: performer }, 'rejected', performer);
  tell(row, 'Withdrawal not approved', `${inr(row.amount)} is back in your wallet. ${reason}`);
};
