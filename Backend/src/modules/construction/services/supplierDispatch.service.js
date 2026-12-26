import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { logger } from '../../../utils/logger.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { MaterialSupplier } from '../models/materialSupplier.model.js';
import { SupplierEnquiry } from '../models/supplierEnquiry.model.js';
import { SupplierOrder } from '../models/supplierOrder.model.js';
import { getSettings } from './settings.service.js';
import { notify, notifyAdmins } from './notify.service.js';
import { usablePrices } from './supplierPrice.service.js';
import { createOrder, markSent } from './supplierOrder.service.js';
import { bookingMoney } from '../utils/supplierOrderMath.js';
import { distanceKm } from '../utils/location.js';

/**
 * A customer's material booking, taken to the suppliers nearby:
 *
 *   booked        -> the nearest suppliers of each item are asked for a price
 *   they answer   -> or time runs out, and the next ones are asked, for as many rounds as the office set
 *   office picks  -> a supplier per item, and sends the customer the quotation as before
 *   accepted      -> an order goes to each chosen supplier; the others are told it is closed
 *   backs out     -> the next best answer gets the order
 *
 * Every step falls back to the office doing it by hand, exactly as before this existed. Asking
 * suppliers must never get in the way of a customer's booking, so callers ignore its failures.
 */
const ref = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
/** Prices are gathered before the customer has a quotation in hand, or after they turned one down. */
const SOURCING = ['new', 'rejected'];
const same = (a, b) => Boolean(a) && String(a).trim().toLowerCase() === String(b || '').trim().toLowerCase();

const audit = (action, requestId, after, performedBy = null) => recordAudit({
  module: 'construction', entityType: 'material_request', entityId: requestId, action, after, performedBy,
});

const tellOffice = (request, title, message) => notifyAdmins({
  source: 'NEW_LEAD',
  title,
  message: `${ref(request._id)}: ${message}`,
  link: '/admin/construction/material-requests',
  metadata: { materialRequestId: String(request._id) },
}).catch(() => {});

const tellSupplier = (enquiry, title, message, link = `/material-supplier/enquiries/${enquiry._id}`) => notify({
  ownerType: 'MATERIAL_SUPPLIER',
  ownerId: String(enquiry.supplierId),
  source: 'NEW_LEAD',
  title,
  message,
  link,
  metadata: { supplierEnquiryId: String(enquiry._id) },
}).catch(() => {});

// ---------- Who to ask ----------

/** Suppliers who sell at least one of `lines` and deliver to the booking's address, nearest first. */
export const matchSuppliers = async (request, lines, searchKm) => {
  const d = request.delivery || {};
  const pinned = Number.isFinite(d.lat) && Number.isFinite(d.lng);
  const suppliers = await MaterialSupplier
    .find({ isDeleted: false, isActive: true, status: 'approved' })
    .select('businessName phoneLast10 baseLocation deliveryRadiusKm categories materials')
    .lean();
  const matches = [];
  for (const supplier of suppliers) {
    const sells = lines.filter(({ item }) => supplier.categories.some((c) => same(c, item.category))
      || supplier.materials.some((m) => String(m) === String(item.materialId)));
    if (!sells.length) continue;
    const shop = supplier.baseLocation || {};
    let km = null;
    if (pinned && Number.isFinite(shop.lat) && Number.isFinite(shop.lng)) {
      km = Math.round(distanceKm(d.lat, d.lng, shop.lat, shop.lng) * 10) / 10;
      if (km > Math.min(searchKm, supplier.deliveryRadiusKm)) continue;
    } else if (!same(shop.pincode, d.pincode) && !same(shop.city, d.city)) {
      // No pin on one side: the same pincode or city is as near as can be told.
      continue;
    }
    matches.push({ supplier, sells, km });
  }
  return matches.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
};

const answeredLines = (enquiries) => new Set(enquiries
  .filter((e) => e.status === 'answered')
  .flatMap((e) => e.reply.items.filter((i) => i.available).map((i) => i.line)));

/**
 * Nearby suppliers are answered at once, without being asked, where every item they sell on this booking
 * has a price: their own approved one, or else the office's buying price. Others are asked as usual.
 */
const fillFromLists = async (request) => {
  const { materialSupply: supply = {} } = await getSettings();
  if (supply.supplierPriceList !== true || !SOURCING.includes(request.status)) return 0;
  const lines = request.items.map((item, line) => ({ item, line }));
  const already = new Set((await SupplierEnquiry.distinct('supplierId', { requestId: request._id })).map(String));
  const matches = (await matchSuppliers(request, lines, supply.supplierSearchKm ?? 10))
    .filter(({ supplier }) => !already.has(String(supplier._id))).slice(0, 50);
  const prices = await usablePrices(matches.map((m) => m.supplier._id), request.items.map((i) => i.materialId).filter(Boolean));
  let count = 0;
  for (const { supplier, sells, km } of matches) {
    const own = prices.get(String(supplier._id));
    if (!own || !sells.every(({ item }) => own.has(String(item.materialId)))) continue;
    try {
      await SupplierEnquiry.create({
        requestId: request._id,
        supplierId: supplier._id,
        supplier: { name: supplier.businessName, phone: supplier.phoneLast10 },
        area: [request.delivery?.city, request.delivery?.pincode].filter(Boolean).join(' '),
        distanceKm: km,
        items: sells.map(({ item, line }) => ({ line, name: item.name, brand: item.brand, unit: item.unit, quantity: item.quantity })),
        round: 0,
        status: 'answered',
        expiresAt: new Date(),
        reply: { items: sells.map(({ item, line }) => ({ line, available: true, ...own.get(String(item.materialId)) })), byRole: 'list' },
      });
      count += 1;
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  return count;
};

/**
 * Ask the next suppliers for every line nobody has priced yet. Returns how many were asked, or null
 * when something else has just moved this booking on.
 * The round number is claimed first, so two sweeps at once cannot both start the same round, and the
 * booking is `sending` until the last supplier is asked, so neither can call the round a failure early.
 */
const askRound = async (request) => {
  const { materialSupply: supply = {} } = await getSettings();
  const round = request.sourcing?.round || 0;
  const claimed = await MaterialRequest.updateOne(
    { _id: request._id, status: { $in: SOURCING }, ...(round ? { 'sourcing.round': round } : { 'sourcing.round': { $in: [0, null] } }) },
    { $set: { 'sourcing.round': round + 1, 'sourcing.state': 'sending' } },
  );
  if (!claimed.modifiedCount) return null;

  await fillFromLists(request);
  const existing = await SupplierEnquiry.find({ requestId: request._id }).lean();
  // The first round still asks the others, so the office can compare; later ones only fill the gaps.
  const priced = answeredLines(round ? existing : existing.filter((e) => e.reply?.byRole !== 'list'));
  // Nobody has agreed to the office's own price yet, so give them the chance to say otherwise.
  if (!round) {
    existing.filter((e) => e.reply?.byRole === 'list' && e.reply.items.some((i) => i.office))
      .forEach((e) => tellSupplier(e, 'A customer near you needs material', `Our price is used for ${e.area} unless you send your own. Please check it.`));
  }
  const open = request.items.map((item, line) => ({ item, line })).filter(({ line }) => !priced.has(line));
  const already = new Set(existing.map((e) => String(e.supplierId)));
  const perItem = supply.suppliersPerRound ?? 5;
  const asked = new Map(open.map(({ line }) => [line, 0]));

  const expiresAt = new Date(Date.now() + (supply.supplierReplyHours ?? 2) * 3600000);
  let count = 0;
  for (const { supplier, sells, km } of await matchSuppliers(request, open, supply.supplierSearchKm ?? 10)) {
    if (already.has(String(supplier._id))) continue;
    // Skipped only when every item they sell already has enough suppliers looking at it.
    if (sells.every(({ line }) => asked.get(line) >= perItem)) continue;
    sells.forEach(({ line }) => asked.set(line, asked.get(line) + 1));
    try {
      const enquiry = await SupplierEnquiry.create({
        requestId: request._id,
        supplierId: supplier._id,
        supplier: { name: supplier.businessName, phone: supplier.phoneLast10 },
        area: [request.delivery?.city, request.delivery?.pincode].filter(Boolean).join(' '),
        distanceKm: km,
        items: sells.map(({ item, line }) => ({ line, name: item.name, brand: item.brand, unit: item.unit, quantity: item.quantity })),
        round: round + 1,
        expiresAt,
      });
      count += 1;
      tellSupplier(enquiry, 'What is your price?', `${enquiry.items.length} item(s) for ${enquiry.area}. Please answer within ${supply.supplierReplyHours ?? 2} hour(s).`);
    } catch (error) {
      if (error?.code !== 11000) throw error; // asked already, by a sweep running beside this one
    }
  }
  await MaterialRequest.updateOne({ _id: request._id, 'sourcing.state': 'sending' }, { $set: { 'sourcing.state': 'asking' } });
  await audit('material_request.suppliers_asked', request._id, { round: round + 1, suppliers: count });
  return count;
};

const finish = async (request, state, title, message) => {
  const done = await MaterialRequest.updateOne({ _id: request._id, 'sourcing.state': 'asking' }, { $set: { 'sourcing.state': state } });
  if (done.modifiedCount) tellOffice(request, title, message);
};

/** After an answer or a lapse: wait, ask the next round, or hand over to the office. */
const advance = async (requestId) => {
  const request = await MaterialRequest.findById(requestId).lean();
  if (!request || !SOURCING.includes(request.status) || request.sourcing?.state !== 'asking') return;
  const enquiries = await SupplierEnquiry.find({ requestId }).lean();
  if (enquiries.some((e) => e.status === 'asked')) return;

  const priced = answeredLines(enquiries);
  const complete = request.items.every((_, line) => priced.has(line));
  if (!complete) {
    const { materialSupply: supply = {} } = await getSettings();
    if (request.sourcing.round < (supply.supplierRounds ?? 2)) {
      const asked = await askRound(request);
      if (asked === null) return; // another sweep has taken it from here
      // Look again: someone may have answered while the round was still going out.
      if (asked > 0) {
        await advance(requestId);
        return;
      }
    }
  }
  if (priced.size) {
    await finish(request, 'ready', 'Supplier prices are in', complete
      ? 'choose the suppliers and send the customer a quotation.'
      : `${priced.size} of ${request.items.length} items have a price. Arrange the rest yourself.`);
  } else {
    await finish(request, 'none', 'No supplier price', 'no nearby supplier has given a price. Please arrange it yourself.');
  }
};

/** A new booking. Asks nobody unless the office has switched it on. */
export const startSourcing = async (requestId) => {
  const { materialSupply: supply = {} } = await getSettings();
  const request = await MaterialRequest.findById(requestId).lean();
  if (supply.sendBookingsToSuppliers !== true) {
    // Nobody is asked, but prices already approved are there when the office opens the booking.
    if (request && !request.sourcing?.round && await fillFromLists(request)) {
      await MaterialRequest.updateOne({ _id: requestId, 'sourcing.round': { $in: [0, null] } }, { $set: { 'sourcing.state': 'ready' } });
    }
    return;
  }
  if (request && !request.sourcing?.round) {
    await askRound(request);
    await advance(requestId);
  }
};

/** The office asking (more) suppliers with a button, whatever the automatic rounds have done. */
export const askMoreSuppliers = async (requestId) => {
  const request = await MaterialRequest.findById(requestId).lean();
  if (!request) throw new ValidationError('Request not found');
  if (!SOURCING.includes(request.status)) throw new ValidationError('Prices can only be asked for before the quotation is with the customer');
  const count = await askRound(request);
  if (count === null) throw new ValidationError('This request has just changed. Reload and try again');
  if (!count) {
    const waiting = await SupplierEnquiry.exists({ requestId, status: 'asked' });
    const answered = await SupplierEnquiry.exists({ requestId, status: 'answered' });
    await MaterialRequest.updateOne({ _id: requestId }, { $set: { 'sourcing.state': waiting ? 'asking' : answered ? 'ready' : 'none' } });
    throw new ValidationError('There is no other supplier nearby who sells the items still without a price');
  }
  await advance(requestId);
  return getSourcing(requestId);
};

/** Every minute: enquiries nobody answered in time. */
export const expireEnquiries = async () => {
  // A round cut off halfway (a restart, say) would wait for ever: pick it up again after two minutes.
  const stuck = await MaterialRequest
    .find({ 'sourcing.state': 'sending', updatedAt: { $lte: new Date(Date.now() - 120000) } }).select('_id').limit(100).lean();
  for (const { _id } of stuck) {
    await MaterialRequest.updateOne({ _id, 'sourcing.state': 'sending' }, { $set: { 'sourcing.state': 'asking' } });
    await advance(_id).catch((error) => logger.warn(`[construction] sourcing ${_id} failed: ${error.message}`));
  }

  const late = await SupplierEnquiry.find({ status: 'asked', expiresAt: { $lte: new Date() } }).select('requestId').limit(500).lean();
  if (!late.length) return 0;
  await SupplierEnquiry.updateMany({ _id: { $in: late.map((e) => e._id) }, status: 'asked' }, { $set: { status: 'expired' } });
  for (const requestId of new Set(late.map((e) => String(e.requestId)))) {
    await advance(requestId).catch((error) => logger.warn(`[construction] sourcing ${requestId} failed: ${error.message}`));
  }
  return late.length;
};

// ---------- Answering ----------

const saveReply = async (enquiry, data, byRole) => {
  const request = await MaterialRequest.findById(enquiry.requestId).select('status').lean();
  // Once the customer has a quotation the price behind it must not move.
  if (!request || !SOURCING.includes(request.status)) throw new ValidationError('This request is closed for prices');
  const given = new Map(data.items.map((i) => [i.line, i]));
  const items = enquiry.items.map((item) => {
    const reply = given.get(item.line);
    if (!reply) throw new ValidationError(`Say whether you have "${item.name}"`);
    if (reply.available && !(reply.rate > 0)) throw new ValidationError(`Enter your price for "${item.name}"`);
    return { line: item.line, available: reply.available, rate: reply.available ? reply.rate : null };
  });
  const any = items.some((i) => i.available);
  const updated = await SupplierEnquiry.findOneAndUpdate(
    // A late answer is still an answer.
    { _id: enquiry._id, status: { $in: ['asked', 'answered', 'expired', 'declined'] } },
    {
      $set: any
        ? {
          status: 'answered',
          declineReason: '',
          reply: { items, transportCharge: data.transportCharge, deliveryDate: data.deliveryDate, note: data.note, at: new Date(), byRole },
        }
        : { status: 'declined', declineReason: data.note || 'Not available', reply: null },
    },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('This request is closed for prices');
  // An answer after the rounds were given up on puts the booking back to "ready".
  if (any) {
    await MaterialRequest.updateOne({ _id: enquiry.requestId, 'sourcing.state': 'none' }, { $set: { 'sourcing.state': 'ready' } });
  }
  await advance(enquiry.requestId);
  return updated;
};

const forSupplier = (e) => ({
  id: String(e._id),
  status: e.status,
  area: e.area,
  distanceKm: e.distanceKm,
  items: e.items.map(({ line, name, brand, unit, quantity }) => ({ line, name, brand, unit, quantity })),
  expiresAt: e.expiresAt,
  reply: e.reply ? {
    items: e.reply.items, officePrice: e.reply.items.some((i) => i.office), transportCharge: e.reply.transportCharge, deliveryDate: e.reply.deliveryDate, note: e.reply.note,
  } : null,
  canAnswer: ['asked', 'answered', 'expired', 'declined'].includes(e.status),
  createdAt: e.createdAt,
});

/** `canAnswer` also needs the booking itself to still be open for prices. */
const withOpenState = async (rows) => {
  const open = new Set((await MaterialRequest
    .find({ _id: { $in: rows.map((e) => e.requestId) }, status: { $in: SOURCING } }).select('_id').lean()).map((r) => String(r._id)));
  return rows.map((e) => {
    const view = forSupplier(e);
    return { ...view, canAnswer: view.canAnswer && open.has(String(e.requestId)) };
  });
};

export const listOwnEnquiries = async (supplierId) => withOpenState(
  await SupplierEnquiry.find({ supplierId }).sort({ createdAt: -1 }).limit(100).lean(),
);

const ownEnquiry = async (supplierId, enquiryId) => {
  const enquiry = await SupplierEnquiry.findOne({ _id: enquiryId, supplierId }).lean();
  if (!enquiry) throw new ValidationError('Price request not found');
  return enquiry;
};
export const getOwnEnquiry = async (supplierId, enquiryId) => (await withOpenState([await ownEnquiry(supplierId, enquiryId)]))[0];

export const replyAsSupplier = async (supplierId, enquiryId, data) => {
  await saveReply(await ownEnquiry(supplierId, enquiryId), data, 'supplier');
  return getOwnEnquiry(supplierId, enquiryId);
};

/** The office typing in a price it was given over the phone. */
export const replyByOffice = async (enquiryId, data) => {
  const enquiry = await SupplierEnquiry.findById(enquiryId).lean();
  if (!enquiry) throw new ValidationError('Price request not found');
  await saveReply(enquiry, data, 'office');
  return getSourcing(enquiry.requestId);
};

// ---------- Choosing ----------

const SORTS = {
  price: (a, b) => a.rate - b.rate,
  distance: (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
  date: (a, b) => new Date(a.deliveryDate || 8.64e15) - new Date(b.deliveryDate || 8.64e15),
};

/** Every price for one line, best first by the office's own idea of best; price settles a tie. */
const offersFor = (line, enquiries, sort, statuses = ['answered', 'won']) => enquiries
  .filter((e) => statuses.includes(e.status) && e.reply)
  .map((e) => ({ e, item: e.reply.items.find((i) => i.line === line && i.available) }))
  .filter(({ item }) => item)
  .map(({ e, item }) => ({
    supplierId: String(e.supplierId),
    supplierName: e.supplier.name,
    rate: item.rate,
    transportCharge: e.reply.transportCharge,
    deliveryDate: e.reply.deliveryDate,
    distanceKm: e.distanceKm,
    note: e.reply.note,
    fromList: e.reply.byRole === 'list',
    officePrice: item.office === true,
  }))
  // At the same price, one the supplier agreed to comes first.
  .sort((a, b) => (SORTS[sort] || SORTS.price)(a, b) || SORTS.price(a, b) || Number(a.officePrice) - Number(b.officePrice));

/** Everything the office compares before quoting the customer. */
export const getSourcing = async (requestId) => {
  const request = await MaterialRequest.findById(requestId).lean();
  if (!request) throw new ValidationError('Request not found');
  const [enquiries, { materialSupply: supply = {} }] = await Promise.all([
    SupplierEnquiry.find({ requestId }).sort({ createdAt: 1 }).lean(), getSettings(),
  ]);
  return {
    state: request.sourcing?.state === 'sending' ? 'asking' : request.sourcing?.state || 'off',
    canAsk: SOURCING.includes(request.status),
    lines: request.items.map((item, line) => ({
      line,
      name: [item.name, item.brand].filter(Boolean).join(', '),
      unit: item.unit,
      quantity: item.quantity,
      customerPays: item.lineTotal,
      chosen: String(request.sourcing?.plan?.find((p) => p.line === line)?.supplierId || ''),
      offers: offersFor(line, enquiries, supply.supplierReplySort),
    })),
    enquiries: enquiries.map((e) => ({
      id: String(e._id), supplier: e.supplier, status: e.status, distanceKm: e.distanceKm, expiresAt: e.expiresAt, declineReason: e.declineReason, items: e.items, reply: e.reply,
    })),
  };
};

/** The office's pick, checked against real answers. Lines left out stay with the office to arrange. */
export const checkPlan = async (requestId, plan) => {
  if (!plan?.length) return [];
  const enquiries = await SupplierEnquiry.find({ requestId, status: 'answered' }).lean();
  const seen = new Set();
  return plan.map(({ line, supplierId }) => {
    if (seen.has(line)) throw new ValidationError('An item can only go to one supplier');
    seen.add(line);
    if (!offersFor(line, enquiries).some((o) => o.supplierId === String(supplierId))) {
      throw new ValidationError('One of the suppliers you chose has not given a price for that item. Reload and choose again');
    }
    return { line, supplierId };
  });
};

// ---------- After the customer accepts ----------

/** One order per supplier, at the price they gave. Prices were all-in, so no GST is added on top. */
const orderFrom = async (request, enquiry, lines) => createOrder('material_request', String(request._id), {
  supplierId: String(enquiry.supplierId),
  items: lines.map((line) => ({
    line, quantity: request.items[line].quantity, buyRate: enquiry.reply.items.find((i) => i.line === line).rate,
  })),
  transportCharge: enquiry.reply.transportCharge || 0,
  gstPercent: 0,
  deliveryDate: enquiry.reply.deliveryDate,
  notes: '',
  overOrderReason: '',
  auto: true,
}, null);

/** Send the orders that are only waiting for the customer's advance. Safe to call any number of times. */
export const releaseWaitingOrders = async (requestId) => {
  const request = await MaterialRequest.findById(requestId).lean();
  if (!request || !['accepted', 'dispatched'].includes(request.status)) return 0;
  if (bookingMoney(request).advanceDue > 0) return 0;
  const waiting = await SupplierOrder.find({ sourceType: 'material_request', sourceId: requestId, status: 'draft', auto: true }).select('_id').lean();
  for (const { _id } of waiting) await markSent(_id, null);
  return waiting.length;
};

export const placeChosenOrders = async (requestId) => {
  const request = await MaterialRequest.findById(requestId).lean();
  const plan = request?.sourcing?.plan || [];
  const enquiries = await SupplierEnquiry.find({ requestId }).lean();
  const bySupplier = new Map();
  plan.forEach((p) => bySupplier.set(String(p.supplierId), [...(bySupplier.get(String(p.supplierId)) || []), p.line]));

  const failed = [];
  for (const [supplierId, lines] of bySupplier) {
    const enquiry = enquiries.find((e) => String(e.supplierId) === supplierId);
    try {
      await orderFrom(request, enquiry, lines);
      await SupplierEnquiry.updateOne({ _id: enquiry._id }, { $set: { status: 'won' } });
    } catch (error) {
      logger.error(`[construction] order for ${ref(requestId)} to ${supplierId} failed: ${error.message}`);
      failed.push(`${enquiry?.supplier?.name || 'a supplier'} (${error.message})`);
    }
  }
  if (failed.length) tellOffice(request, 'An order was not created', `place it yourself: ${failed.join('; ')}`);
  await closeEnquiries(requestId);
  await releaseWaitingOrders(requestId);
};

/** Tell everyone still in the running that it is over. */
export const closeEnquiries = async (requestId) => {
  const open = await SupplierEnquiry.find({ requestId, status: { $in: ['asked', 'answered'] } }).lean();
  if (!open.length) return;
  await SupplierEnquiry.updateMany({ _id: { $in: open.map((e) => e._id) } }, { $set: { status: 'closed' } });
  open.forEach((e) => tellSupplier(e, 'Price request closed', `The request for ${e.area} is closed. Thank you for answering.`));
};

/**
 * A supplier turned down an order from a booking. The next best answer gets it, unless that would
 * cost more than the customer pays for those items: then it waits as a draft for the office to decide.
 */
export const offerToNext = async (order) => {
  if (order.sourceType !== 'material_request' || !order.auto) return;
  const requestId = order.sourceId;
  const request = await MaterialRequest.findById(requestId).lean();
  if (!request || !['accepted', 'dispatched'].includes(request.status)) return;
  if (request.sourcing?.mode === 'first') {
    const { offerAfterRefusal } = await import('./firstAccept.service.js');
    await offerAfterRefusal(order);
    return;
  }
  await SupplierEnquiry.updateOne({ requestId, supplierId: order.supplierId }, { $set: { status: 'declined', declineReason: 'Turned down the order' } });
  const [enquiries, { materialSupply: supply = {} }] = await Promise.all([SupplierEnquiry.find({ requestId }).lean(), getSettings()]);

  const next = new Map();
  const nobody = [];
  for (const { line, name } of order.items) {
    const best = offersFor(line, enquiries, supply.supplierReplySort, ['closed', 'won'])[0];
    if (best) next.set(best.supplierId, [...(next.get(best.supplierId) || []), line]);
    else nobody.push(name);
  }
  for (const [supplierId, lines] of next) {
    const enquiry = enquiries.find((e) => String(e.supplierId) === supplierId);
    const made = await orderFrom(request, enquiry, lines);
    await SupplierEnquiry.updateOne({ _id: enquiry._id }, { $set: { status: 'won' } });
    const customerPays = lines.reduce((s, line) => s + request.items[line].lineTotal, 0);
    if (made.subtotal > customerPays) {
      await SupplierOrder.updateOne({ _id: made._id }, { $set: { auto: false } });
      tellOffice(request, 'The next supplier costs more', `${enquiry.supplier.name} asks ${inr(made.subtotal)} and the customer pays ${inr(customerPays)}. ${made.number} is a draft: send it or choose someone else.`);
    } else {
      tellOffice(request, 'Order moved to the next supplier', `${order.supplier?.name} declined, so ${made.number} goes to ${enquiry.supplier.name}.`);
    }
  }
  if (nobody.length) tellOffice(request, 'No other supplier', `${order.supplier?.name} declined and nobody else priced ${nobody.join(', ')}. Please arrange it.`);
  await releaseWaitingOrders(requestId);
};
