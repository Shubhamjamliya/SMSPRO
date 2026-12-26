import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { logger } from '../../../utils/logger.js';
import {
  createRazorpayOrder, getRazorpayInstance, getRazorpayKeyId, isRazorpayConfigured, verifyPaymentSignature,
} from '../../food/orders/helpers/razorpay.helper.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { bookingMoney, round2 } from '../utils/supplierOrderMath.js';
import { notifyAdmins } from './notify.service.js';

/**
 * A customer paying for a material booking online.
 *
 * Every checkout that was opened is kept in `online`, so money that arrives for an older one still counts.
 * A payment is recorded and its checkout marked paid in ONE update, so it can never be counted twice, and
 * `checkOpenPayments` asks Razorpay about customers who paid and closed the app before we heard of it.
 */
const PAYABLE = ['accepted', 'dispatched', 'delivered'];
const ref = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const own = async (customerId, id) => {
  const request = await MaterialRequest.findOne({ _id: id, customerId }).lean();
  if (!request) throw new ValidationError('Request not found');
  return request;
};

/** What is asked for now: the advance while one is due, otherwise the rest. */
export const amountToPay = (request) => {
  const money = bookingMoney(request);
  return money.advanceDue > 0 ? money.advanceDue : money.due;
};

export const openPayment = async (customerId, id) => {
  const request = await own(customerId, id);
  if (!PAYABLE.includes(request.status)) throw new ValidationError('There is nothing to pay on this booking');
  const amount = amountToPay(request);
  if (!(amount >= 1)) throw new ValidationError('This booking is already paid');
  if (!isRazorpayConfigured()) throw new ValidationError('Online payment is not available right now. Our team will contact you about how to pay.');
  const paise = Math.round(amount * 100);
  const order = await createRazorpayOrder(paise, 'INR', `MAT-${String(id).slice(-8)}-${Date.now().toString(36)}`, {
    module: 'construction', type: 'material_booking', materialRequestId: String(id),
  });
  await MaterialRequest.updateOne({ _id: id }, { $push: { online: { orderId: order.id, amount } } });
  return {
    razorpay: {
      key: getRazorpayKeyId(), orderId: order.id, amount: paise, currency: 'INR', name: 'Material order', description: `Order ${ref(id)}`, notes: { materialRequestId: String(id) },
    },
  };
};

/** Record a payment already proven genuine, once, then let the suppliers have the order. */
const settle = async (id, orderId, paymentId) => {
  const request = await MaterialRequest.findOne({ _id: id, 'online.orderId': orderId }).lean();
  const entry = request?.online.find((o) => o.orderId === orderId);
  if (!entry) throw new ValidationError('That payment does not belong to this booking');
  const updated = await MaterialRequest.findOneAndUpdate(
    { _id: id, online: { $elemMatch: { orderId, paidAt: null } } },
    {
      $set: { 'online.$.paidAt': new Date() },
      $push: { payments: { amount: entry.amount, paidAt: new Date(), method: 'Online', reference: paymentId } },
    },
    { new: true },
  ).lean();
  if (!updated) return false;
  await recordAudit({
    module: 'construction', entityType: 'material_request', entityId: id, action: 'material_request.paid_online', after: { amount: entry.amount, paymentId },
  });
  const paid = round2(updated.payments.filter((p) => !p.voidedAt).reduce((s, p) => s + p.amount, 0));
  const over = round2(paid - bookingMoney(updated).total);
  const refund = updated.status === 'cancelled' || over > 0.005;
  notifyAdmins({
    source: 'NEW_LEAD',
    title: refund ? 'Refund due on a material order' : 'Material order paid online',
    message: `${ref(id)}: ₹${entry.amount.toLocaleString('en-IN')} received${updated.status === 'cancelled' ? ', but the order was cancelled' : refund ? `, ₹${over.toLocaleString('en-IN')} more than the total` : ''}.`,
    link: '/admin/construction/material-requests',
    metadata: { materialRequestId: String(id) },
  }).catch(() => {});
  // The money is on record whatever happens next.
  await (await import('./supplierWallet.service.js')).syncCreditsSafely(id);
  try {
    const { releaseWaitingOrders } = await import('./supplierDispatch.service.js');
    await releaseWaitingOrders(id);
    if (updated.sourcing?.state === 'waiting') await (await import('./firstAccept.service.js')).offerBooking(id);
  } catch (error) {
    logger.error(`[construction] suppliers not told that ${ref(id)} is paid: ${error.message}`);
  }
  return true;
};

export const confirmPayment = async (customerId, id, { orderId, paymentId, signature } = {}) => {
  await own(customerId, id);
  const [order, payment] = [String(orderId || '').trim(), String(paymentId || '').trim()];
  if (!order || !payment || !verifyPaymentSignature(order, payment, String(signature || '').trim())) throw new ValidationError('Payment verification failed');
  await settle(id, order, payment);
};

/** `ask` is replaced in tests. Looks at checkouts opened 2 minutes to 2 days ago. */
export const checkOpenPayments = async (ask = (orderId) => getRazorpayInstance().orders.fetchPayments(orderId)) => {
  if (!isRazorpayConfigured()) return 0;
  const window = { $gte: new Date(Date.now() - 2 * 86400000), $lte: new Date(Date.now() - 120000) };
  const rows = await MaterialRequest.find({ online: { $elemMatch: { paidAt: null, at: window } } }).select('online').limit(50).lean();
  let found = 0;
  for (const row of rows) {
    for (const o of row.online.filter((x) => !x.paidAt && x.at >= window.$gte && x.at <= window.$lte)) {
      try {
        const captured = (await ask(o.orderId))?.items?.find((p) => p.status === 'captured');
        if (captured && await settle(row._id, o.orderId, captured.id)) found += 1;
      } catch (error) {
        logger.warn(`[construction] payment check for ${ref(row._id)} failed: ${error.message}`);
      }
    }
  }
  return found;
};
