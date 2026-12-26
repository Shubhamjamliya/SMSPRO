import crypto from 'node:crypto';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { SupplierOrder } from '../models/supplierOrder.model.js';
import { round3 } from '../utils/supplierOrderMath.js';
import { notify, notifyAdmins } from './notify.service.js';
import { syncCreditsSafely } from './supplierWallet.service.js';

/**
 * The customer's side of a delivery: the code they read out to the supplier, and their complaint.
 *
 * The code goes to the customer only. No office, supplier or contractor answer carries it, and it is
 * never written into a notification or the Activity Record.
 */
export const MAX_CODE_ATTEMPTS = 5;
export const newCode = () => String(crypto.randomInt(100000, 1000000));

const customerLink = (id) => `/construction/material-requests/${id}`;
const audit = (action, extra) => recordAudit({ module: 'construction', entityType: 'supplier_order', ...extra, action });

export const tellCustomerAboutCode = async (order) => {
  const booking = await MaterialRequest.findById(order.sourceId).select('customerId').lean();
  if (!booking) return;
  notify({
    ownerType: 'USER',
    ownerId: String(booking.customerId),
    source: 'MATERIAL_DELIVERY',
    title: 'Your delivery code is ready',
    message: 'Give it to the supplier only after you have checked the material.',
    link: customerLink(order.sourceId),
    metadata: { materialRequestId: String(order.sourceId) },
  }).catch(() => {});
};

/** Checks what the supplier typed. Each try is counted in the same write that allows it. */
export const useCode = async (orderId, typed) => {
  const order = await SupplierOrder.findOneAndUpdate(
    { _id: orderId, 'deliveryOtp.required': true, 'deliveryOtp.attempts': { $lt: MAX_CODE_ATTEMPTS } },
    { $inc: { 'deliveryOtp.attempts': 1 } },
    { new: true },
  ).select('+deliveryOtp.code').lean();
  if (!order) throw new ValidationError('Too many wrong codes. Ask the customer for a new one, or call our office.');
  if (String(typed || '').replace(/\D/g, '') !== order.deliveryOtp.code) {
    const left = MAX_CODE_ATTEMPTS - order.deliveryOtp.attempts;
    throw new ValidationError(`That code is not right.${left ? ` ${left} ${left === 1 ? 'try' : 'tries'} left.` : ' Ask the customer for a new one, or call our office.'}`);
  }
  await SupplierOrder.updateOne({ _id: orderId }, { $set: { 'deliveryOtp.attempts': 0 } });
};

const canComplain = (order) => order.status === 'delivered' && !order.complaint?.status
  && Boolean(order.walletAvailableAt) && order.walletAvailableAt > new Date();

const forCustomer = (order) => ({
  id: String(order._id),
  status: order.status,
  items: order.items.map((i) => ({
    name: i.name, brand: i.brand, unit: i.unit, quantity: i.quantity, received: i.received, damaged: i.damaged,
  })),
  code: order.status === 'delivered' ? '' : order.deliveryOtp.code,
  blocked: order.status !== 'delivered' && order.deliveryOtp.attempts >= MAX_CODE_ATTEMPTS,
  deliveredAt: order.receipt?.at || null,
  complaint: order.complaint?.status
    ? { status: order.complaint.status, text: order.complaint.text, answer: order.complaint.resolution }
    : null,
  canComplain: canComplain(order),
  complainUntil: canComplain(order) ? order.walletAvailableAt : null,
});

const ownBooking = async (customerId, requestId) => {
  if (!await MaterialRequest.exists({ _id: requestId, customerId })) throw new ValidationError('Request not found');
};
const ofBooking = (requestId) => ({
  sourceType: 'material_request', sourceId: requestId, 'deliveryOtp.required': true, status: { $in: ['sent', 'confirmed', 'dispatched', 'delivered'] },
});

export const listDeliveries = async (customerId, requestId) => {
  await ownBooking(customerId, requestId);
  const orders = await SupplierOrder.find(ofBooking(requestId)).sort({ createdAt: 1 }).select('+deliveryOtp.code').lean();
  return orders.map(forCustomer);
};

export const renewCode = async (customerId, requestId, orderId) => {
  await ownBooking(customerId, requestId);
  const order = await SupplierOrder.findOneAndUpdate(
    { _id: orderId, ...ofBooking(requestId), status: { $in: ['sent', 'confirmed', 'dispatched'] } },
    { $set: { 'deliveryOtp.code': newCode(), 'deliveryOtp.attempts': 0 } },
  );
  if (!order) throw new ValidationError('This delivery is not waiting for a code');
  return listDeliveries(customerId, requestId);
};

export const complain = async (customerId, requestId, orderId, text) => {
  await ownBooking(customerId, requestId);
  const order = await SupplierOrder.findOneAndUpdate(
    {
      _id: orderId, ...ofBooking(requestId), status: 'delivered', 'complaint.status': '', walletAvailableAt: { $gt: new Date() },
    },
    { $set: { complaint: { status: 'open', text, at: new Date() } } },
    { new: true },
  ).lean();
  if (!order) throw new ValidationError('A complaint can no longer be raised here. Please call our office.');
  await audit('supplier_order.complaint_raised', { entityId: orderId, after: { number: order.number, text }, performedBy: { userId: customerId, role: 'USER', actionAt: new Date() } });
  notifyAdmins({
    source: 'MATERIAL_DELIVERY', title: 'Complaint about a delivery', message: `${order.number} (${order.sourceLabel}): ${text}`, link: '/admin/construction/supplier-withdrawals',
  }).catch(() => {});
  notify({
    ownerType: 'MATERIAL_SUPPLIER', ownerId: String(order.supplierId), source: 'MATERIAL_DELIVERY', title: 'Complaint about your delivery', message: `${order.number}: the money for it is on hold until our office decides.`, link: `/material-supplier/orders/${order._id}`,
  }).catch(() => {});
  return listDeliveries(customerId, requestId);
};

// ---------- Office ----------

export const listComplaints = async () => {
  const orders = await SupplierOrder.find({ 'complaint.status': 'open' }).sort({ 'complaint.at': 1 }).limit(200).lean();
  return orders.map((o) => ({
    orderId: String(o._id),
    number: o.number,
    requestId: String(o.sourceId),
    job: o.sourceLabel,
    supplier: o.supplier?.name || '',
    text: o.complaint.text,
    at: o.complaint.at,
    items: o.items.map((i) => ({
      line: i.line, name: i.name, unit: i.unit, quantity: i.quantity, received: i.received, damaged: i.damaged,
    })),
  }));
};

/** A booking already called delivered goes back to "on the way", or no replacement could be ordered. */
const reopenIfShort = async (order) => {
  const orders = await SupplierOrder.find({ sourceType: 'material_request', sourceId: order.sourceId, status: { $nin: ['rejected', 'cancelled'] } }).lean();
  const booking = await MaterialRequest.findById(order.sourceId).select('items status').lean();
  if (booking?.status !== 'delivered') return;
  // Only what this complaint took away counts: the office may have closed the booking short on purpose.
  const short = order.items.some((item) => {
    const arrived = orders.flatMap((o) => o.items).filter((i) => i.line === item.line).reduce((sum, i) => sum + (Number(i.received) || 0), 0);
    return round3(arrived) < booking.items[item.line].quantity;
  });
  if (!short) return;
  await MaterialRequest.updateOne(
    { _id: order.sourceId, status: 'delivered' },
    { $set: { status: 'dispatched', 'delivery.deliveredAt': null } },
  );
  await recordAudit({ module: 'construction', entityType: 'material_request', entityId: order.sourceId, action: 'material_request.reopened_after_complaint', after: { order: order.number } });
  notifyAdmins({
    source: 'MATERIAL_DELIVERY', title: 'A replacement may be needed', message: `${order.sourceLabel} is open again after the complaint on ${order.number}. Order the balance, or settle with the customer and mark it delivered.`, link: '/admin/construction/material-requests',
  }).catch(() => {});
};

/**
 * Close a complaint. Upholding it takes the corrected quantities, and the wallet follows them;
 * dismissing it leaves the delivery as recorded.
 */
export const resolveComplaint = async (orderId, { uphold, note, items }, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const order = await SupplierOrder.findOne({ _id: orderId, 'complaint.status': 'open' }).lean();
  if (!order) throw new ValidationError('There is no open complaint on this order');
  let corrected = order.items;
  if (uphold) {
    const given = new Map(items.map((i) => [i.line, i]));
    corrected = order.items.map((item) => {
      const got = given.get(item.line);
      if (!got) return item;
      const [received, damaged] = [round3(got.received), round3(got.damaged)];
      if (round3(received + damaged) > item.quantity) throw new ValidationError(`"${item.name}": only ${item.quantity} ${item.unit} was ordered`);
      return { ...item, received, damaged };
    });
  }
  const saved = await SupplierOrder.findOneAndUpdate(
    { _id: orderId, 'complaint.status': 'open' },
    {
      $set: {
        items: corrected, 'complaint.status': uphold ? 'upheld' : 'dismissed', 'complaint.resolution': note, 'complaint.resolvedAt': new Date(), 'complaint.resolvedBy': performer,
      },
    },
    { new: true },
  ).lean();
  if (!saved) throw new ValidationError('This complaint has just been closed');
  await audit('supplier_order.complaint_resolved', {
    entityId: orderId, before: { items: order.items }, after: { number: saved.number, uphold, note, items: saved.items }, performedBy: performer,
  });
  await syncCreditsSafely(saved.sourceId);
  if (uphold) await reopenIfShort(saved);
  const booking = await MaterialRequest.findById(saved.sourceId).select('customerId').lean();
  if (booking) {
    notify({
      ownerType: 'USER', ownerId: String(booking.customerId), source: 'MATERIAL_DELIVERY', title: 'Your complaint is closed', message: note, link: customerLink(saved.sourceId),
    }).catch(() => {});
  }
  notify({
    ownerType: 'MATERIAL_SUPPLIER', ownerId: String(saved.supplierId), source: 'MATERIAL_DELIVERY', title: 'Complaint closed', message: `${saved.number}: ${note}`, link: `/material-supplier/orders/${saved._id}`,
  }).catch(() => {});
};
