import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { logger } from '../../../utils/logger.js';
import { ConstructionMaterial } from '../models/constructionMaterial.model.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { SupplierOffer } from '../models/supplierOffer.model.js';
import { bookingMoney, round2 } from '../utils/supplierOrderMath.js';
import { notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';
import { matchSuppliers } from './supplierDispatch.service.js';
import { confirmTaken, createOrder, uncoveredLines } from './supplierOrder.service.js';
import { usablePrices } from './supplierPrice.service.js';

/**
 * A fixed-price material booking, given to the first nearby supplier who accepts:
 *
 *   checkout   -> the customer is shown one price with GST and delivery, only when a nearby supplier can do
 *                 every item and still leave the company its margin; otherwise it is quoted as always
 *   booked     -> already agreed, so the booking starts as `accepted`
 *   offered    -> to every such supplier at once, as soon as the advance (if any) is in
 *   accepted   -> each item goes to whoever takes it first; the order is confirmed there and then
 *   time's up  -> what nobody took goes to the office
 *
 * "First" is decided by the supplier order itself: orders for one booking are written one at a time and
 * never for more than was booked, so two suppliers can never both get the same item.
 */
const OPEN_BOOKING = ['accepted', 'dispatched'];
const ref = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const totalOf = (items) => round2(items.reduce((s, i) => s + round2(i.rate * i.quantity), 0));

const audit = (action, requestId, after, performedBy = null) => recordAudit({
  module: 'construction', entityType: 'material_request', entityId: requestId, action, after, performedBy,
});

const tellOffice = (requestId, title, message) => notifyAdmins({
  source: 'NEW_LEAD', title, message: `${ref(requestId)}: ${message}`, link: '/admin/construction/material-requests', metadata: { materialRequestId: String(requestId) },
}).catch(() => {});

const rules = async () => {
  const { materialSupply: s = {} } = await getSettings();
  return {
    // Without price lists there is no price to offer.
    on: s.firstAccept === true && s.supplierPriceList === true,
    minutes: Number(s.firstAcceptMinutes) || 15,
    maxTotal: Number(s.firstAcceptMaxTotal) || 0,
    searchKm: s.supplierSearchKm ?? 10,
    minMargin: Number(s.minMarginPercent) || 0,
  };
};

/** Nearby suppliers and the items of `lines` each could take without eating into the company's margin. */
const whoCould = async (booking, lines, own, skip = new Set()) => {
  const wanted = lines.map((line) => ({ item: booking.items[line], line }));
  const matches = (await matchSuppliers(booking, wanted, own.searchKm)).filter(({ supplier }) => !skip.has(String(supplier._id))).slice(0, 50);
  const prices = await usablePrices(matches.map((m) => m.supplier._id), wanted.map(({ item }) => item.materialId));
  return matches.map(({ supplier, sells, km }) => ({
    supplier,
    km,
    items: sells.flatMap(({ item, line }) => {
      const price = prices.get(String(supplier._id))?.get(String(item.materialId));
      if (!price || price.rate > item.price * (1 - own.minMargin / 100) + 1e-6) return [];
      return [{ line, name: item.name, brand: item.brand || '', unit: item.unit || '', quantity: item.quantity, rate: price.rate }];
    }),
  })).filter((m) => m.items.length);
};

/**
 * May this basket be booked at a fixed price? Asked by the checkout page before the customer commits, and
 * again when the booking is made. `items`: [{ materialId, price, quantity, category }].
 */
export const canFixPrice = async ({ delivery, items }) => {
  const own = await rules();
  if (!own.on || !items.length) return false;
  const total = round2(items.reduce((s, i) => s + round2(i.price * i.quantity), 0));
  if (own.maxTotal > 0 && total > own.maxTotal) return false;
  const covered = new Set((await whoCould({ delivery, items }, items.map((_, line) => line), own)).flatMap((m) => m.items.map((i) => i.line)));
  return covered.size === items.length;
};

export const checkBasket = async ({ delivery, items }) => {
  const rows = await ConstructionMaterial.find({ _id: { $in: items.map((i) => i.materialId) }, isDeleted: { $ne: true }, status: 'active', inStock: true })
    .select('category price').lean();
  const byId = new Map(rows.map((m) => [String(m._id), m]));
  if (items.some((i) => !byId.has(String(i.materialId)))) return { fixedPrice: false, total: 0 };
  const basket = items.map((i) => ({ ...byId.get(String(i.materialId)), materialId: i.materialId, quantity: i.quantity }));
  const fixedPrice = await canFixPrice({ delivery, items: basket });
  return { fixedPrice, total: fixedPrice ? round2(basket.reduce((s, i) => s + round2(i.price * i.quantity), 0)) : 0 };
};

// ---------- Offering ----------

/**
 * Offer everything nobody supplies yet. Safe to call at any time: it does nothing while the advance is
 * missing, while an offer is already out, or when there is nothing left to supply.
 */
export const offerBooking = async (requestId) => {
  const request = await MaterialRequest.findById(requestId).lean();
  if (!request || request.sourcing?.mode !== 'first' || !OPEN_BOOKING.includes(request.status)) return 0;
  if (bookingMoney(request).advanceDue > 0) {
    await MaterialRequest.updateOne({ _id: requestId, 'sourcing.state': 'off' }, { $set: { 'sourcing.state': 'waiting' } });
    return 0;
  }
  const lines = await uncoveredLines(requestId);
  if (!lines.length) return 0;

  const own = await rules();
  const expiresAt = new Date(Date.now() + own.minutes * 60000);
  const round = (request.sourcing.round || 0) + 1;
  // Claimed first, so two triggers at once send one set of offers.
  const claimed = await MaterialRequest.updateOne(
    { _id: requestId, 'sourcing.state': { $ne: 'offering' }, 'sourcing.round': round - 1 },
    { $set: { 'sourcing.state': 'offering', 'sourcing.round': round, 'sourcing.offersUntil': expiresAt } },
  );
  if (!claimed.modifiedCount) return 0;

  const no = await SupplierOffer.distinct('supplierId', { requestId, status: { $in: ['declined', 'backed_out'] } });
  const able = await whoCould(request, lines, own, new Set(no.map(String)));
  const area = [request.delivery?.city, request.delivery?.pincode].filter(Boolean).join(' ');
  if (able.length) {
    await SupplierOffer.insertMany(able.map(({ supplier, km, items }) => ({
      requestId, supplierId: supplier._id, round, area, distanceKm: km, items, expiresAt,
    })));
  }
  await audit('material_request.offered', requestId, { round, suppliers: able.length });

  const covered = new Set(able.flatMap((a) => a.items.map((i) => i.line)));
  const alone = lines.filter((line) => !covered.has(line)).map((line) => request.items[line].name);
  if (!able.length) {
    await MaterialRequest.updateOne({ _id: requestId, 'sourcing.state': 'offering', 'sourcing.round': round }, { $set: { 'sourcing.state': 'none' } });
    tellOffice(requestId, 'No supplier to offer this to', `please order ${alone.join(', ')} yourself.`);
    return 0;
  }
  if (alone.length) tellOffice(requestId, 'Order part of this yourself', `no nearby supplier can take ${alone.join(', ')}.`);
  able.forEach(({ supplier, items }) => notify({
    ownerType: 'MATERIAL_SUPPLIER',
    ownerId: String(supplier._id),
    source: 'NEW_LEAD',
    title: `New order: earn ${inr(totalOf(items))}`,
    message: `${items.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(', ')} for ${area}. The first to accept gets it.`.slice(0, 300),
    link: '/material-supplier/orders',
    metadata: { materialRequestId: String(requestId) },
  }).catch(() => {}));
  return able.length;
};

/** The office's button, after nobody took it. */
export const offerAgain = async (requestId, reqUser = null) => {
  const request = await MaterialRequest.findById(requestId).select('sourcing').lean();
  if (request?.sourcing?.mode !== 'first') throw new ValidationError('This booking is not a first-to-accept booking');
  if (request.sourcing.state === 'offering') throw new ValidationError('Suppliers are looking at it right now');
  const count = await offerBooking(requestId);
  await audit('material_request.offered_again', requestId, { suppliers: count }, extractPerformer(reqUser));
  if (!count) throw new ValidationError('There is no other nearby supplier who can take it at a good price. Please order it yourself.');
  return { suppliers: count, request: await MaterialRequest.findById(requestId).lean() };
};

/** After an order is made: finish the offers when nothing is left to take. */
const settle = async (requestId) => {
  if ((await uncoveredLines(requestId)).length) return;
  const done = await MaterialRequest.findOneAndUpdate(
    { _id: requestId, 'sourcing.state': 'offering' }, { $set: { 'sourcing.state': 'taken' } }, { new: true },
  ).lean();
  await SupplierOffer.updateMany({ requestId, status: 'open' }, { $set: { status: 'taken' } });
  if (!done) return;
  notify({
    ownerType: 'USER',
    ownerId: String(done.customerId),
    source: 'MATERIAL_DELIVERY',
    title: 'Your order is confirmed',
    message: `${ref(requestId)}: your materials are being prepared for delivery.`,
    link: `/construction/material-requests/${requestId}`,
    metadata: { materialRequestId: String(requestId) },
  }).catch(() => {});
};

/** Every minute: offers whose time is up. */
export const expireOffers = async () => {
  const late = await MaterialRequest.find({ 'sourcing.state': 'offering', 'sourcing.offersUntil': { $lte: new Date() } }).select('_id').limit(200).lean();
  let expired = 0;
  for (const { _id } of late) {
    try {
      const request = await MaterialRequest.findOneAndUpdate(
        { _id, 'sourcing.state': 'offering', 'sourcing.offersUntil': { $lte: new Date() } }, { $set: { 'sourcing.state': 'none' } }, { new: true },
      ).lean();
      if (!request) continue;
      await SupplierOffer.updateMany({ requestId: _id, status: 'open' }, { $set: { status: 'expired' } });
      const left = (await uncoveredLines(_id)).map((line) => request.items[line].name);
      if (left.length) {
        expired += 1;
        tellOffice(_id, 'Nobody took this order', `${left.join(', ')}. Order it yourself, or offer it again.`);
      } else {
        await MaterialRequest.updateOne({ _id, 'sourcing.state': 'none' }, { $set: { 'sourcing.state': 'taken' } });
      }
    } catch (error) {
      logger.warn(`[construction] offers of ${ref(_id)} not closed: ${error.message}`);
    }
  }
  return expired;
};

export const closeOffers = (requestId) => SupplierOffer.updateMany({ requestId, status: 'open' }, { $set: { status: 'closed' } });

/** An order from an accepted offer was turned down after all: offer those items to the others. */
export const offerAfterRefusal = async (order) => {
  await SupplierOffer.updateMany({ requestId: order.sourceId, supplierId: order.supplierId, status: { $in: ['won', 'open'] } }, { $set: { status: 'backed_out' } });
  const count = await offerBooking(order.sourceId);
  if (count) tellOffice(order.sourceId, 'Offered to other suppliers', `${order.supplier?.name || 'The supplier'} turned down ${order.number}, so ${count} other${count === 1 ? ' is' : 's are'} asked.`);
};

// ---------- Supplier ----------

/** Offers this supplier can still take, showing only the items nobody has taken yet. No customer details. */
export const listOffers = async (supplierId) => {
  const offers = await SupplierOffer.find({ supplierId, status: 'open', expiresAt: { $gt: new Date() } }).sort({ expiresAt: 1 }).limit(50).lean();
  const rows = await Promise.all(offers.map(async (o) => {
    const free = new Set(await uncoveredLines(o.requestId));
    const items = o.items.filter((i) => free.has(i.line));
    return { id: String(o._id), area: o.area, distanceKm: o.distanceKm, expiresAt: o.expiresAt, items, total: totalOf(items) };
  }));
  return rows.filter((o) => o.items.length);
};

const ownOffer = async (supplierId, offerId) => {
  const offer = await SupplierOffer.findOne({ _id: offerId, supplierId }).lean();
  if (!offer) throw new ValidationError('Order not found');
  if (offer.status === 'open' && offer.expiresAt > new Date()) return offer;
  throw new ValidationError({
    won: 'You already have this order',
    taken: 'Another supplier was faster. This order is already taken.',
    declined: 'You said no to this order',
    closed: 'The customer has cancelled this order',
  }[offer.status] || 'The time to accept this order is over');
};

const TAKEN = 'Another supplier was faster. This order is already taken.';

/** Take the chosen items. All or nothing: they never end up with less than they agreed to. */
export const acceptOffer = async (supplier, offerId, lines) => {
  const offer = await ownOffer(supplier.id, offerId);
  const items = offer.items.filter((i) => lines.includes(i.line));
  if (!items.length || items.length !== lines.length) throw new ValidationError('Choose at least one item');
  const partly = (free) => {
    const left = offer.items.filter((i) => free.includes(i.line));
    return new ValidationError(left.length ? `Some of it was just taken. Still open: ${left.map((i) => i.name).join(', ')}.` : TAKEN);
  };
  const before = await uncoveredLines(offer.requestId);
  if (!items.every((i) => before.includes(i.line))) throw partly(before);

  let order;
  try {
    order = await createOrder('material_request', String(offer.requestId), {
      supplierId: String(supplier.id),
      items: items.map((i) => ({ line: i.line, quantity: i.quantity, buyRate: i.rate })),
      transportCharge: 0,
      gstPercent: 0, // the rate has GST in it
      deliveryDate: null,
      notes: '',
      overOrderReason: '',
      auto: true,
    }, null);
  } catch (error) {
    // Somebody's order got in between the look above and this one.
    const now = await uncoveredLines(offer.requestId);
    if (!items.every((i) => now.includes(i.line))) throw partly(now);
    throw error;
  }
  await confirmTaken(order._id, supplier);
  await SupplierOffer.updateOne({ _id: offer._id }, { $set: { status: 'won', orderId: order._id } });
  await settle(offer.requestId);
  tellOffice(offer.requestId, 'A supplier took the order', `${supplier.name} took ${items.map((i) => i.name).join(', ')} for ${inr(totalOf(items))} (${order.number}).`);
  return { orderId: String(order._id) };
};

export const declineOffer = async (supplier, offerId) => {
  const offer = await ownOffer(supplier.id, offerId);
  await SupplierOffer.updateOne({ _id: offer._id, status: 'open' }, { $set: { status: 'declined' } });
  // Nobody left to wait for: tell the office now instead of when the time is up.
  if (!await SupplierOffer.exists({ requestId: offer.requestId, status: 'open' })) {
    await MaterialRequest.updateOne({ _id: offer.requestId, 'sourcing.state': 'offering' }, { $set: { 'sourcing.offersUntil': new Date() } });
    await expireOffers();
  }
  return { ok: true };
};
