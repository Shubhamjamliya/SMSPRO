import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { MaterialSupplier } from '../models/materialSupplier.model.js';
import {
  SupplierOrder, OPEN_ORDER_STATUSES, DEAD_ORDER_STATUSES,
} from '../models/supplierOrder.model.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { logger } from '../../../utils/logger.js';
import { getSettings } from './settings.service.js';
import { notify, notifyAdmins } from './notify.service.js';
import { newCode, tellCustomerAboutCode, useCode } from './supplierDelivery.service.js';
import { syncCreditsSafely } from './supplierWallet.service.js';
import { distanceKm, pinOfRequest } from '../utils/location.js';
import { addUpNeeds } from '../utils/recipe.js';
import {
  bookingMoney, lineProgress, netCost, orderTotals, paymentState, round2, round3,
} from '../utils/supplierOrderMath.js';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const audit = (action, extra) => recordAudit({
  module: 'construction', entityType: 'supplier_order', ...extra, action,
});

// ---------- The job an order is for ----------

/** Where the numbers of recipe materials start, well clear of any quotation line. */
const RECIPE_LINES = 10000;

/**
 * The company's lines of a quotation as things a shop can sell. A line with a recipe becomes its
 * materials, added up over the whole job; its money is shared over them by their usual prices.
 * An accepted quotation never changes, so neither do these numbers, and orders can point at them.
 */
const buyable = (lines) => {
  const plain = lines.filter((l) => !l.needs?.length);
  const needs = lines.filter((l) => l.needs?.length).flatMap((l) => {
    const cost = l.needs.reduce((s, n) => s + n.quantity * n.rate, 0);
    return l.needs.map((n) => ({ ...n, sell: cost > 0 ? (l.sell * n.quantity * n.rate) / cost : l.sell / l.needs.length }));
  });
  return [
    ...plain.map(({ needs: _needs, ...l }) => l),
    ...addUpNeeds(needs).map((n, i) => ({
      line: RECIPE_LINES + i, name: n.name, brand: '', category: n.category, specification: '', unit: n.unit, quantity: n.quantity, sell: n.sell,
    })),
  ];
};

/**
 * What the company must buy for a job, and where it goes.
 *   project           the company-supplied lines of the accepted quotation
 *   material_request  everything on a customer's accepted material booking
 *
 * `sell` is what the customer pays for the line before GST, after its share of any discount.
 */
const loadSource = async (sourceType, sourceId) => {
  if (sourceType === 'project') {
    const project = await ConstructionProject.findOne({ _id: sourceId, isDeleted: { $ne: true } }).lean();
    if (!project) throw new ValidationError('Project not found');
    const request = await PackageRequest.findById(project.packageRequestId).select('site contract.lineItems contract.gstPercent contract.gstAmount contract.price').lean();
    const company = (request?.contract?.lineItems || [])
      .map((l, line) => ({ ...l, line }))
      .filter((l) => l.suppliedBy === 'company');
    const listed = company.reduce((s, l) => s + l.amount, 0);
    // From the quotation's own figures: the project's `taxRatio` is rounded, which shows on a large job.
    const taxShare = request?.contract?.price > 0 ? (request.contract.gstAmount || 0) / request.contract.price : 0;
    const netValue = round2((project.companyMaterialValue || 0) * (1 - taxShare));
    const contractor = await ContractorProfile.findById(project.contractorId).select('businessName phone').lean();
    const site = request?.site || {};
    return {
      type: sourceType,
      id: String(project._id),
      label: project.projectNumber,
      project,
      taxShare,
      open: !['cancelled', 'closed'].includes(project.status),
      gstPercent: request?.contract?.gstPercent || 0,
      address: [site.address, site.area, site.city, site.pincode].filter(Boolean).join(', '),
      area: [site.area, site.city].filter(Boolean).join(', '),
      pin: pinOfRequest(request),
      siteContact: [contractor?.businessName, contractor?.phone].filter(Boolean).join(', '),
      lines: buyable(company.map((l) => ({
        needs: l.needs,
        line: l.line,
        name: l.description,
        brand: '',
        specification: l.specification || '',
        unit: l.unit || '',
        quantity: l.quantity,
        sell: listed > 0 ? round2((l.amount / listed) * netValue) : 0,
      }))),
    };
  }
  const request = await MaterialRequest.findById(sourceId).lean();
  if (!request) throw new ValidationError('Request not found');
  const d = request.delivery || {};
  return {
    type: 'material_request',
    id: String(request._id),
    label: `#${String(request._id).slice(-6).toUpperCase()}`,
    project: null,
    booking: request,
    open: ['accepted', 'dispatched'].includes(request.status),
    gstPercent: 0,
    address: [d.address, d.landmark, d.city, d.state, d.pincode].filter(Boolean).join(', '),
    area: d.city || '',
    pin: Number.isFinite(d.lat) && Number.isFinite(d.lng) ? { lat: d.lat, lng: d.lng } : null,
    siteContact: [request.contact?.name, request.contact?.phone].filter(Boolean).join(', '),
    lines: (request.items || []).map((i, line) => ({
      line,
      materialId: String(i.materialId),
      name: i.name,
      brand: i.brand || '',
      category: i.category || '',
      specification: '',
      unit: i.unit || '',
      quantity: i.quantity,
      sell: i.lineTotal,
    })),
  };
};

const ordersOf = (source, session = null) => SupplierOrder
  .find({ sourceType: source.type, sourceId: source.id })
  .sort({ createdAt: 1 })
  .session(session)
  .lean();

// ---------- Money the office watches ----------

/**
 * What an order costs the company, on the same footing as what the customer pays. A project is
 * compared before GST, which is collected and paid on, never earned. A booking's prices are all-in
 * and show no GST, so there the supplier's GST counts as cost.
 */
const costOf = (source, order) => (source.booking ? paymentState(order).payable : netCost(order));

/** Charged, bought and earned on a job. */
const profitOf = (source, orders, lines) => {
  const live = orders.filter((o) => !DEAD_ORDER_STATUSES.includes(o.status));
  const extras = source.booking ? (source.booking.quotation?.transportCharge || 0) + (source.booking.quotation?.otherCharges || 0) : 0;
  const charged = round2(source.lines.reduce((s, l) => s + l.sell, 0) + extras);
  const bought = round2(live.reduce((s, o) => s + costOf(source, o), 0));
  const commission = round2(source.project?.commission?.collectedAmount || 0);
  return {
    charged,
    bought,
    margin: round2(charged - bought),
    commission,
    profit: round2(charged - bought + commission),
    /** Until everything is ordered, what is still to buy is missing from `bought`. */
    complete: lines.every((l) => l.remaining <= 0),
  };
};

const warningsFor = (source, orders, settings) => {
  const supply = settings.materialSupply || {};
  const warnings = [];
  const live = orders.filter((o) => !DEAD_ORDER_STATUSES.includes(o.status));
  if (source.project && source.project.agreedValue > 0) {
    const p = source.project;
    // The company's share of what the customer has paid in so far.
    const paidIn = round2(((p.fundedAmount - p.refundedAmount) * (p.companyMaterialValue || 0)) / p.agreedValue);
    const needed = round2((live.reduce((s, o) => s + paymentState(o).payable, 0) * (supply.fundedWarningPercent ?? 100)) / 100);
    if (needed > paidIn) {
      warnings.push(`The customer has paid ${inr(paidIn)} towards company material so far, and the orders need ${inr(needed)}. You would be paying the difference yourself.`);
    }
  }
  if (source.booking) {
    const { paid } = bookingMoney(source.booking);
    const needed = round2((live.reduce((s, o) => s + paymentState(o).payable, 0) * (supply.fundedWarningPercent ?? 100)) / 100);
    if (needed > paid) {
      warnings.push(`The customer has paid ${inr(paid)} so far, and the orders need ${inr(needed)}. You would be paying the difference yourself.`);
    }
  }
  const minimum = supply.minMarginPercent ?? 0;
  for (const order of live) {
    const sell = order.items.reduce((s, i) => {
      const line = source.lines.find((l) => l.line === i.line);
      return s + (line && line.quantity > 0 ? (line.sell / line.quantity) * i.quantity : 0);
    }, 0);
    // Transport on a booking is charged to the customer separately, so only the goods are compared.
    const cost = source.booking ? order.subtotal * (1 + (order.gstPercent || 0) / 100) : order.subtotal + (order.transportCharge || 0);
    const percent = sell > 0 ? Math.round(((sell - cost) / sell) * 1000) / 10 : 0;
    if (percent < minimum) {
      warnings.push(percent < 0
        ? `${order.number} costs ${inr(round2(cost - sell))} more than the customer pays for it.`
        : `${order.number} leaves a ${percent}% margin, below your ${minimum}% minimum.`);
    }
  }
  return warnings;
};

// ---------- Office: reading ----------

const forOffice = (order) => ({ ...order, money: paymentState(order) });

/** Everything the "Company materials" panel shows for one job. */
export const getSupplyBoard = async (sourceType, sourceId) => {
  const source = await loadSource(sourceType, sourceId);
  const [orders, settings] = await Promise.all([ordersOf(source), getSettings()]);
  const lines = lineProgress(source.lines, orders);
  return {
    source: { type: source.type, id: source.id, label: source.label, open: source.open, address: source.address, gstPercent: source.gstPercent },
    lines,
    orders: orders.map(forOffice),
    profit: profitOf(source, orders, lines),
    warnings: warningsFor(source, orders, settings),
    issueReasons: settings.materialSupply?.deliveryIssueReasons || [],
  };
};

/** Lines of a customer's booking that no order covers at all, drafts included. */
export const uncoveredLines = async (requestId) => {
  const source = await loadSource('material_request', requestId);
  if (!source.open) return [];
  return lineProgress(source.lines, await ordersOf(source)).filter((l) => l.remaining >= l.quantity).map((l) => l.line);
};

/** Suppliers to choose from: those who sell what is needed first, then the nearest. */
export const listSupplierChoices = async (sourceType, sourceId) => {
  const source = await loadSource(sourceType, sourceId);
  const suppliers = await MaterialSupplier
    .find({ isDeleted: false, isActive: true, status: 'approved' })
    .select('businessName phone baseLocation deliveryRadiusKm categories materials')
    .lean();
  return suppliers.map((s) => {
    const sells = source.lines.filter((l) => (
      (l.materialId && s.materials.some((m) => String(m) === l.materialId))
      || (l.category && s.categories.includes(l.category))
    )).length;
    const known = source.pin && Number.isFinite(s.baseLocation?.lat) && Number.isFinite(s.baseLocation?.lng);
    const km = known ? Math.round(distanceKm(source.pin.lat, source.pin.lng, s.baseLocation.lat, s.baseLocation.lng) * 10) / 10 : null;
    return {
      id: String(s._id),
      name: s.businessName,
      phone: s.phone,
      place: [s.baseLocation?.area, s.baseLocation?.city].filter(Boolean).join(', '),
      categories: s.categories,
      sells,
      distanceKm: km,
      tooFar: km != null && km > s.deliveryRadiusKm,
    };
  }).sort((a, b) => b.sells - a.sells
    || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
    || a.name.localeCompare(b.name));
};

// ---------- Office: writing an order ----------

/**
 * Save a new or edited draft. The quantity check and the write happen in one transaction that also
 * touches the job itself, so two people ordering the same material at once cannot both succeed.
 */
const writeDraft = async ({ sourceType, sourceId, orderId = null, data, reqUser }) => {
  const performer = extractPerformer(reqUser);
  const supplier = await MaterialSupplier.findOne({ _id: data.supplierId, isDeleted: false }).lean();
  if (!supplier) throw new ValidationError('Supplier not found');
  if (supplier.status !== 'approved' || !supplier.isActive) {
    throw new ValidationError(`${supplier.businessName} is not approved or is switched off`);
  }

  let saved;
  await mongoose.connection.transaction(async (session) => {
    const Source = sourceType === 'project' ? ConstructionProject : MaterialRequest;
    await Source.updateOne({ _id: sourceId }, { $inc: { supplyVersion: 1 } }, { session, timestamps: false });
    const source = await loadSource(sourceType, sourceId);
    if (!source.open) throw new ValidationError('Material can only be ordered while the job is under way');

    const progress = lineProgress(source.lines, await ordersOf(source, session), { excludeOrderId: orderId });
    const seen = new Set();
    const over = [];
    const items = data.items.map((item) => {
      const line = progress.find((l) => l.line === item.line);
      if (!line) throw new ValidationError('One of these items is not company-supplied on this job');
      if (seen.has(item.line)) throw new ValidationError(`"${line.name}" is on this order twice`);
      seen.add(item.line);
      const quantity = round3(item.quantity);
      if (quantity > line.remaining) over.push(`${line.name} (${line.remaining} ${line.unit} left to order)`);
      return {
        line: line.line, name: line.name, brand: line.brand, specification: line.specification, unit: line.unit, quantity, buyRate: item.buyRate,
      };
    });
    if (over.length && !data.overOrderReason) {
      throw new ValidationError(`This orders more than the job needs: ${over.join(', ')}. Give a reason to order extra.`);
    }

    const fields = {
      supplierId: supplier._id,
      supplier: { name: supplier.businessName, phone: supplier.phone, gstNumber: supplier.gstNumber },
      ...orderTotals({ items, transportCharge: data.transportCharge, gstPercent: data.gstPercent }),
      transportCharge: data.transportCharge,
      gstPercent: data.gstPercent,
      overOrderReason: over.length ? data.overOrderReason : '',
      deliveryArea: source.area,
      deliveryAddress: source.address,
      siteContact: source.siteContact,
      deliveryDate: data.deliveryDate,
      notes: data.notes,
      updatedBy: performer,
    };
    if (orderId) {
      saved = await SupplierOrder.findOneAndUpdate(
        { _id: orderId, status: 'draft', sourceType, sourceId },
        { $set: fields },
        { new: true, session },
      );
      if (!saved) throw new ValidationError('Only a draft order can be edited');
    } else {
      [saved] = await SupplierOrder.create([{
        ...fields,
        sourceType,
        sourceId,
        sourceLabel: source.label,
        auto: data.auto === true,
        createdBy: performer,
        statusHistory: [{ status: 'draft', by: performer }],
      }], { session });
    }
  });

  await audit(orderId ? 'supplier_order.updated' : 'supplier_order.created', {
    entityId: saved._id,
    after: { number: saved.number, job: saved.sourceLabel, supplier: supplier.businessName, total: saved.total, overOrderReason: saved.overOrderReason },
    performedBy: performer,
  });
  return forOffice(saved.toObject());
};

export const createOrder = (sourceType, sourceId, data, reqUser) => writeDraft({ sourceType, sourceId, data, reqUser });

export const updateOrder = async (orderId, data, reqUser) => {
  const order = await SupplierOrder.findById(orderId).select('sourceType sourceId').lean();
  if (!order) throw new ValidationError('Order not found');
  return writeDraft({ sourceType: order.sourceType, sourceId: String(order.sourceId), orderId, data, reqUser });
};

// ---------- Office: sending ----------

const itemText = (i) => `- ${[i.name, i.brand].filter(Boolean).join(', ')}${i.specification ? ` (${i.specification})` : ''}: ${i.quantity} ${i.unit}`.trim();

/** The ready-written message, from the office's own wording. */
export const orderMessage = (order, template) => {
  const values = {
    orderNumber: order.number,
    supplierName: order.supplier?.name || '',
    items: order.items.map(itemText).join('\n'),
    deliveryAddress: order.deliveryAddress || '-',
    deliveryDate: order.deliveryDate
      ? new Date(order.deliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
      : 'as soon as possible',
    siteContact: order.siteContact || '-',
    total: `Rs. ${Number(order.total).toLocaleString('en-IN')}`,
    notes: order.notes || '',
  };
  // An unknown {word} is left as typed, so a mistake in the wording is easy to see.
  return String(template || '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? values[key] : whole)).trim();
};

export const getOrder = async (orderId) => {
  const order = await SupplierOrder.findById(orderId).lean();
  if (!order) throw new ValidationError('Order not found');
  const [settings, supplier] = await Promise.all([
    getSettings(),
    MaterialSupplier.findById(order.supplierId).select('phoneLast10').lean(),
  ]);
  return {
    order: forOffice(order),
    message: orderMessage(order, settings.materialSupply?.orderMessage),
    whatsappPhone: supplier?.phoneLast10 ? `91${supplier.phoneLast10}` : '',
  };
};

export const listOrders = async ({ status, supplierId } = {}) => {
  const filter = {};
  if (status === 'open') filter.status = { $in: OPEN_ORDER_STATUSES };
  else if (typeof status === 'string' && status) filter.status = status;
  if (supplierId && mongoose.isValidObjectId(supplierId)) filter.supplierId = supplierId;
  const rows = await SupplierOrder.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  return rows.map(forOffice);
};

const tellContractor = async (order, title, message) => {
  if (order.sourceType !== 'project') return;
  const project = await ConstructionProject.findById(order.sourceId).select('contractorId').lean();
  if (!project?.contractorId) return;
  notify({
    ownerType: 'CONTRACTOR',
    ownerId: String(project.contractorId),
    source: 'MATERIAL_DELIVERY',
    title,
    message,
    link: `/contractor/projects/${order.sourceId}/materials`,
    metadata: { projectId: String(order.sourceId), supplierOrderId: String(order._id) },
  }).catch(() => {});
};

const tellSupplier = (order, title, message) => notify({
  ownerType: 'MATERIAL_SUPPLIER',
  ownerId: String(order.supplierId),
  source: 'MATERIAL_DELIVERY',
  title,
  message,
  link: `/material-supplier/orders/${order._id}`,
  metadata: { supplierOrderId: String(order._id) },
}).catch(() => {});

const tellOffice = (order, title, message) => notifyAdmins({
  source: 'MATERIAL_DELIVERY',
  title,
  message,
  link: order.sourceType === 'project' ? `/admin/construction/projects/${order.sourceId}` : '/admin/construction/material-requests',
  metadata: { supplierOrderId: String(order._id) },
}).catch(() => {});

const move = async (orderId, from, to, { note = '', set = {}, reqUser = null, refusal }) => {
  const performer = extractPerformer(reqUser);
  const order = await SupplierOrder.findOneAndUpdate(
    { _id: orderId, status: { $in: from } },
    {
      $set: { ...set, status: to, updatedBy: performer },
      $push: { statusHistory: { status: to, note, at: new Date(), by: performer } },
    },
    { new: true },
  ).lean();
  if (!order) {
    if (!await SupplierOrder.exists({ _id: orderId })) throw new ValidationError('Order not found');
    throw new ValidationError(refusal);
  }
  await audit(`supplier_order.${to}`, {
    entityId: orderId, after: { number: order.number, job: order.sourceLabel, note }, performedBy: performer,
  });
  return order;
};

/** A customer's order placed while delivery codes are on gets one. Frozen then: switching off later changes nothing. */
const codeFor = (order, supply) => (order.sourceType === 'material_request' && supply?.deliveryOtp && !order.deliveryOtp?.required
  ? { deliveryOtp: { required: true, code: newCode(), attempts: 0 } }
  : {});

/** The office has sent the order to the supplier (WhatsApp, phone, by hand). */
export const markSent = async (orderId, reqUser) => {
  const draft = await SupplierOrder.findById(orderId).lean();
  if (!draft) throw new ValidationError('Order not found');
  if (!(await loadSource(draft.sourceType, draft.sourceId)).open) throw new ValidationError('This job is no longer under way');
  const { materialSupply } = await getSettings();
  const code = codeFor(draft, materialSupply);
  const order = await move(orderId, ['draft'], 'sent', {
    set: { terms: materialSupply?.orderTerms || '', ...code }, reqUser, refusal: 'This order has already been sent',
  });
  if (code.deliveryOtp) await tellCustomerAboutCode(order);
  tellSupplier(order, 'New order', `${order.number}: ${order.items.length} item(s) for ${order.deliveryArea || 'a site'}. Please accept or decline it.`);
  await tellContractor(order, 'Material has been ordered', `${order.items.length} item(s) are on order for ${order.sourceLabel}. Check them when they arrive.`);
  return forOffice(order);
};

export const markConfirmed = async (orderId, { note = '' } = {}, reqUser = null) => forOffice(
  await move(orderId, ['sent'], 'confirmed', { note, reqUser, refusal: 'Only a sent order can be confirmed' }),
);

export const markDispatched = async (orderId, { note = '' } = {}, reqUser = null) => {
  const order = await move(orderId, ['sent', 'confirmed'], 'dispatched', {
    note, set: { dispatchNote: note }, reqUser, refusal: 'Only a sent or confirmed order can be dispatched',
  });
  await tellContractor(order, 'Material is on the way', `${order.number} for ${order.sourceLabel} has left the supplier${note ? `: ${note}` : '.'}`);
  await syncBooking(order);
  return forOffice(order);
};

/**
 * Keep a customer's booking in step with its orders: on the way once the first one leaves, delivered
 * once everything has arrived. Best effort: the order itself is already saved.
 */
const syncBooking = async (order) => {
  if (order.sourceType !== 'material_request') return;
  try {
    const materials = await import('./material.service.js');
    const request = await MaterialRequest.findById(order.sourceId).select('status').lean();
    if (request?.status === 'accepted') {
      await materials.dispatchMaterialRequest(order.sourceId, { trackingNote: order.dispatchNote || '' });
    }
    if (order.status !== 'delivered') return;
    const source = await loadSource('material_request', order.sourceId);
    if (source.booking.status === 'dispatched' && lineProgress(source.lines, await ordersOf(source)).every((l) => l.received >= l.quantity)) {
      await materials.deliverMaterialRequest(order.sourceId, { trackingNote: '' });
    }
  } catch (error) {
    logger.warn(`[construction] booking ${order.sourceLabel} not updated from ${order.number}: ${error.message}`);
  }
};

/** A supplier said no: a booking's order moves on to the next best price by itself. */
const passOn = async (order) => {
  if (!order.auto || order.sourceType !== 'material_request') return;
  try {
    const { offerToNext } = await import('./supplierDispatch.service.js');
    await offerToNext(order);
  } catch (error) {
    logger.error(`[construction] ${order.number} was declined and could not be passed on: ${error.message}`);
    tellOffice(order, 'Order this again', `${order.number} for ${order.sourceLabel} was declined and could not be passed on. Please order it from someone else.`);
  }
};

/** Stopped before delivery: `rejected` when the supplier said no, `cancelled` when the office stopped it. */
export const stopOrder = async (orderId, status, reason, reqUser = null) => {
  if (!DEAD_ORDER_STATUSES.includes(status)) throw new ValidationError('Choose rejected or cancelled');
  const order = await move(orderId, status === 'rejected' ? OPEN_ORDER_STATUSES : ['draft', ...OPEN_ORDER_STATUSES], status, {
    note: reason, reqUser, refusal: 'This order is already finished',
  });
  const wasPlaced = order.statusHistory.some((h) => h.status === 'sent');
  // A supplier who declined does not need telling; one the office cancelled does.
  if (wasPlaced && status === 'cancelled') tellSupplier(order, 'Order cancelled', `${order.number} is cancelled. Please do not send it. ${reason}`);
  if (wasPlaced) await tellContractor(order, 'A material order was stopped', `${order.number} for ${order.sourceLabel} will not be delivered. The office will arrange it again.`);
  if (status === 'rejected') await passOn(order);
  return forOffice(order);
};

// ---------- Receiving ----------

const receive = async (order, data, { byRole, reqUser }) => {
  const performer = extractPerformer(reqUser);
  const given = new Map(data.items.map((i) => [i.line, i]));
  let short = false;
  const items = order.items.map((item) => {
    const got = given.get(item.line);
    if (!got) throw new ValidationError(`Say how much of "${item.name}" arrived`);
    const received = round3(got.received);
    const damaged = round3(got.damaged);
    if (round3(received + damaged) > item.quantity) {
      throw new ValidationError(`"${item.name}": only ${item.quantity} ${item.unit} was ordered`);
    }
    if (received < item.quantity) short = true;
    return { ...item, received, damaged };
  });
  if (!items.some((i) => i.received > 0 || i.damaged > 0)) {
    throw new ValidationError('Nothing has arrived yet, so there is nothing to confirm');
  }
  if (short && !data.reason) throw new ValidationError('Choose why some of it is short or damaged');
  const { materialSupply } = await getSettings();
  if (byRole === 'contractor' && materialSupply?.deliveryPhotoRequired !== false && !data.photos.length) {
    throw new ValidationError('Add at least one photo of what arrived');
  }

  const at = new Date();
  const coded = order.deliveryOtp?.required === true;
  const overrideReason = coded && byRole === 'office' ? String(data.overrideReason || '').trim() : '';
  if (coded && byRole === 'office' && !overrideReason) {
    throw new ValidationError('The supplier confirms this with the customer’s code. To confirm it yourself, say why.');
  }
  const saved = await move(order._id, OPEN_ORDER_STATUSES, 'delivered', {
    note: [short ? data.reason : '', overrideReason ? `Without the code: ${overrideReason}` : ''].filter(Boolean).join('. '),
    set: {
      items,
      receipt: {
        at, byRole, by: performer, reason: short ? data.reason : '', note: data.note, photos: data.photos, overrideReason,
      },
      ...(coded ? {
        walletEligible: materialSupply?.supplierWallet === true,
        walletAvailableAt: new Date(at.getTime() + (materialSupply?.walletHoldHours ?? 24) * 3600000),
      } : {}),
    },
    reqUser,
    refusal: 'This order is not waiting for delivery',
  });

  tellSupplier(saved, short ? 'Delivered, with a problem' : 'Delivery confirmed', `${saved.number}: ${short ? `${data.reason}. Open the order to see what arrived.` : 'everything arrived. Thank you.'}`);
  if (byRole === 'contractor') {
    notifyAdmins({
      source: 'MATERIAL_DELIVERY',
      title: short ? 'Material arrived short or damaged' : 'Material delivered',
      message: `${saved.number} for ${saved.sourceLabel}${short ? `: ${data.reason}. Order the balance again if it is still needed.` : ' arrived in full.'}`,
      link: `/admin/construction/projects/${saved.sourceId}`,
      metadata: { projectId: String(saved.sourceId), supplierOrderId: String(saved._id) },
    }).catch(() => {});
  }
  await syncBooking(saved);
  if (saved.walletEligible) await syncCreditsSafely(saved.sourceId);
  return saved;
};

export const receiveByOffice = async (orderId, data, reqUser = null) => {
  const order = await SupplierOrder.findById(orderId).lean();
  if (!order) throw new ValidationError('Order not found');
  await receive(order, data, { byRole: 'office', reqUser });
  return forOffice(await SupplierOrder.findById(orderId).lean());
};

/** The supplier hands over the goods and types the code the customer reads out. */
export const deliverAsSupplier = async (supplier, orderId, data) => {
  const own = await ownOrder(supplier.id, orderId);
  if (!own.deliveryOtp?.required) throw new ValidationError('Our office or the site confirms this delivery');
  if (!['confirmed', 'dispatched'].includes(own.status)) throw new ValidationError('This order is not waiting for delivery');
  await useCode(orderId, data.code);
  const saved = await receive(own, data, { byRole: 'supplier', reqUser: performerOf(supplier) });
  tellOffice(saved, 'Material delivered', `${saved.number} for ${saved.sourceLabel} was confirmed with the customer’s code${saved.receipt.reason ? `: ${saved.receipt.reason}` : '.'}`);
  return getOwnOrder(supplier.id, orderId);
};

// ---------- Contractor ----------

const ownProject = async (contractorId, projectId) => {
  const project = await ConstructionProject
    .findOne({ _id: projectId, contractorId, isDeleted: { $ne: true } })
    .select('_id')
    .lean();
  if (!project) throw new ValidationError('Project not found');
};

/** The company's material for a job as its contractor sees it: what and how much, never a price. */
export const getContractorMaterials = async (contractorId, projectId) => {
  await ownProject(contractorId, projectId);
  const source = await loadSource('project', projectId);
  const [orders, settings] = await Promise.all([ordersOf(source), getSettings()]);
  const placed = orders.filter((o) => ['delivered', ...OPEN_ORDER_STATUSES].includes(o.status));
  return {
    // Counted from placed orders only: a draft is the office still thinking.
    lines: lineProgress(source.lines, placed).map((l) => ({
      line: l.line, name: l.name, specification: l.specification, unit: l.unit, quantity: l.quantity, ordered: l.ordered, received: l.received,
    })),
    orders: placed.map((o) => ({
      id: String(o._id),
      number: o.number,
      status: o.status,
      supplier: { name: o.supplier?.name || '', phone: o.supplier?.phone || '' },
      deliveryDate: o.deliveryDate,
      dispatchNote: o.dispatchNote || '',
      canReceive: OPEN_ORDER_STATUSES.includes(o.status),
      items: o.items.map((i) => ({
        line: i.line, name: i.name, specification: i.specification, unit: i.unit, quantity: i.quantity, received: i.received, damaged: i.damaged,
      })),
      receipt: o.receipt ? { at: o.receipt.at, reason: o.receipt.reason, note: o.receipt.note, photos: o.receipt.photos } : null,
    })),
    issueReasons: settings.materialSupply?.deliveryIssueReasons || [],
    photoRequired: settings.materialSupply?.deliveryPhotoRequired !== false,
  };
};

export const receiveByContractor = async (contractorId, projectId, orderId, data, reqUser = null) => {
  await ownProject(contractorId, projectId);
  const order = await SupplierOrder.findOne({ _id: orderId, sourceType: 'project', sourceId: projectId }).lean();
  if (!order || order.status === 'draft') throw new ValidationError('Order not found');
  await receive(order, data, { byRole: 'contractor', reqUser });
  return getContractorMaterials(contractorId, projectId);
};

// ---------- Paying the supplier (a record only) ----------

export const addPayment = async (orderId, data, reqUser = null) => {
  const order = await SupplierOrder.findById(orderId).lean();
  if (!order) throw new ValidationError('Order not found');
  if (order.status === 'draft' || DEAD_ORDER_STATUSES.includes(order.status)) {
    throw new ValidationError('Payments can be recorded once an order has been sent');
  }
  const { due } = paymentState(order);
  if (data.amount > due) throw new ValidationError(`Only ${inr(due)} is still owed on this order`);
  const performer = extractPerformer(reqUser);
  // Matched on the payments already read, so two people recording at once cannot pay the same money twice.
  const updated = await SupplierOrder.findOneAndUpdate(
    { _id: orderId, status: order.status, payments: { $size: order.payments.length }, updatedAt: order.updatedAt },
    { $push: { payments: { ...data, by: performer } } },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('This order has just changed. Reload and try again.');
  tellSupplier(updated, 'Payment sent', `${inr(data.amount)} for ${order.number}${data.reference ? ` (ref ${data.reference})` : ''}.`);
  await audit('supplier_order.payment_recorded', {
    entityId: orderId, after: { number: order.number, amount: data.amount, method: data.method, reference: data.reference }, performedBy: performer,
  });
  if (order.sourceType === 'material_request') await syncCreditsSafely(order.sourceId);
  return forOffice(updated);
};

export const voidPayment = async (orderId, paymentId, reason, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const updated = await SupplierOrder.findOneAndUpdate(
    { _id: orderId, payments: { $elemMatch: { _id: paymentId, voidedAt: null, wallet: { $ne: true } } } },
    { $set: { 'payments.$.voidedAt': new Date(), 'payments.$.voidReason': reason, 'payments.$.voidedBy': performer } },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('That payment was not found, or is already struck out');
  await audit('supplier_order.payment_voided', { entityId: orderId, after: { number: updated.number, paymentId: String(paymentId), reason }, performedBy: performer });
  if (updated.sourceType === 'material_request') await syncCreditsSafely(updated.sourceId);
  return forOffice(updated);
};

// ---------- Bills ----------

const addBill = async (order, url, byRole, performer) => {
  const updated = await SupplierOrder.findOneAndUpdate(
    { _id: order._id, status: { $in: ['confirmed', 'dispatched', 'delivered'] }, 'bills.9': { $exists: false } },
    { $push: { bills: { url, byRole, at: new Date() } } },
    { new: true },
  ).lean();
  if (!updated) {
    throw new ValidationError((order.bills || []).length >= 10 ? 'An order can hold 10 bills' : 'A bill can be added once the order is accepted');
  }
  await audit('supplier_order.bill_added', { entityId: order._id, after: { number: order.number, byRole }, performedBy: performer });
  return updated;
};

export const addBillByOffice = async (orderId, url, reqUser = null) => {
  const order = await SupplierOrder.findById(orderId).lean();
  if (!order) throw new ValidationError('Order not found');
  return forOffice(await addBill(order, url, 'office', extractPerformer(reqUser)));
};

// ---------- The supplier's own app ----------

const performerOf = (supplier) => ({ userId: supplier.id, name: supplier.name, role: 'MATERIAL_SUPPLIER' });

/**
 * An order as its supplier sees it: their own prices and what they are owed. Nothing about the
 * customer's price, the margin, the job or other suppliers, and no address until they accept.
 */
const forSupplier = (order) => {
  const accepted = ['confirmed', 'dispatched', 'delivered'].includes(order.status);
  const money = paymentState(order);
  return {
    id: String(order._id),
    number: order.number,
    status: order.status,
    needsCode: order.deliveryOtp?.required === true,
    complaint: order.complaint?.status ? { status: order.complaint.status, text: order.complaint.text, answer: order.complaint.resolution } : null,
    items: order.items.map((i) => ({
      line: i.line, name: i.name, brand: i.brand, specification: i.specification, unit: i.unit, quantity: i.quantity, rate: i.buyRate, amount: i.amount, received: i.received, damaged: i.damaged,
    })),
    subtotal: order.subtotal,
    transportCharge: order.transportCharge || 0,
    gstPercent: order.gstPercent || 0,
    gstAmount: order.gstAmount || 0,
    total: order.total,
    area: order.deliveryArea || '',
    address: accepted ? order.deliveryAddress : '',
    siteContact: accepted ? order.siteContact : '',
    deliveryDate: order.deliveryDate,
    notes: order.notes || '',
    terms: order.terms || '',
    dispatchNote: order.dispatchNote || '',
    stoppedReason: DEAD_ORDER_STATUSES.includes(order.status) ? order.statusHistory?.[order.statusHistory.length - 1]?.note || '' : '',
    receipt: order.receipt ? { at: order.receipt.at, reason: order.receipt.reason, note: order.receipt.note, photos: order.receipt.photos } : null,
    bills: (order.bills || []).map((b) => ({ id: String(b._id), url: b.url, at: b.at })),
    money,
    payments: (order.payments || []).filter((p) => !p.voidedAt).map((p) => ({
      id: String(p._id), amount: p.amount, paidAt: p.paidAt, method: p.method, reference: p.reference, wallet: p.wallet === true,
    })),
    sentAt: order.statusHistory?.find((h) => ['sent', 'confirmed'].includes(h.status))?.at || null,
  };
};

/** A draft is the office still thinking, and a draft cancelled before it was sent was never theirs to see. */
// Sent to them, or taken by them as the first to accept. Never one the office dropped as a draft.
const OWN = (supplierId) => ({ supplierId, status: { $ne: 'draft' }, 'statusHistory.status': { $in: ['sent', 'confirmed'] } });

const ownOrder = async (supplierId, orderId) => {
  const order = await SupplierOrder.findOne({ _id: orderId, ...OWN(supplierId) }).lean();
  if (!order) throw new ValidationError('Order not found');
  return order;
};

export const listOwnOrders = async (supplierId) => (
  await SupplierOrder.find(OWN(supplierId)).sort({ createdAt: -1 }).limit(200).lean()
).map(forSupplier);

export const getOwnOrder = async (supplierId, orderId) => forSupplier(await ownOrder(supplierId, orderId));

/** The PDF carries the full address, so it waits for the same moment the address does. */
export const assertSupplierMayPrint = async (supplierId, orderId) => {
  const { status } = await ownOrder(supplierId, orderId);
  if (!['confirmed', 'dispatched', 'delivered'].includes(status)) throw new ValidationError('Accept the order first');
};

/** They accepted the offer, so the order made from it needs no second answer. */
export const confirmTaken = async (orderId, supplier) => {
  const [{ materialSupply }, draft] = await Promise.all([getSettings(), SupplierOrder.findById(orderId).lean()]);
  if (!draft) throw new ValidationError('Order not found');
  const code = codeFor(draft, materialSupply);
  const order = await move(orderId, ['draft', 'sent'], 'confirmed', {
    note: 'First to accept', set: { terms: materialSupply?.orderTerms || '', ...code }, reqUser: performerOf(supplier), refusal: 'This order has just changed',
  });
  if (code.deliveryOtp) await tellCustomerAboutCode(order);
  return order;
};

export const acceptAsSupplier = async (supplier, orderId) => {
  await ownOrder(supplier.id, orderId);
  const order = await move(orderId, ['sent'], 'confirmed', { reqUser: performerOf(supplier), refusal: 'This order is no longer waiting for your answer' });
  tellOffice(order, 'Supplier accepted an order', `${supplier.name} accepted ${order.number} for ${order.sourceLabel}.`);
  return forSupplier(order);
};

export const rejectAsSupplier = async (supplier, orderId, reason) => {
  await ownOrder(supplier.id, orderId);
  const order = await move(orderId, ['sent'], 'rejected', { note: reason, reqUser: performerOf(supplier), refusal: 'This order is no longer waiting for your answer' });
  tellOffice(order, 'Supplier declined an order', `${supplier.name} declined ${order.number} for ${order.sourceLabel}: ${reason}.${order.auto ? '' : ' Order it from someone else.'}`);
  await passOn(order);
  return forSupplier(order);
};

export const dispatchAsSupplier = async (supplier, orderId, note) => {
  const own = await ownOrder(supplier.id, orderId);
  if (own.status !== 'confirmed') throw new ValidationError('Only an order you have accepted can be sent out');
  if (!note) throw new ValidationError('Add the vehicle number or driver, so the site knows who to expect');
  const order = await markDispatched(orderId, { note }, performerOf(supplier));
  tellOffice(order, 'Material is on the way', `${order.number} for ${order.sourceLabel}: ${note}`);
  return getOwnOrder(supplier.id, orderId);
};

export const addBillAsSupplier = async (supplier, orderId, url) => forSupplier(
  await addBill(await ownOrder(supplier.id, orderId), url, 'supplier', performerOf(supplier)),
);

// ---------- Cancelling the project ----------

/**
 * What cancelling a project has to settle first.
 *   open       orders still with a supplier: each must be cancelled or received before the project can go
 *   delivered  what the customer was charged, GST included, for material already on their site and not yet released
 * The office decides how much of `delivered` to keep; it is a suggestion and an upper limit, not a rule.
 */
export const cancellationMaterial = async (projectId) => {
  const source = await loadSource('project', projectId);
  const orders = await ordersOf(source);
  const { project } = source;
  const taxed = 1 - source.taxShare;
  const delivered = lineProgress(source.lines, orders).reduce((s, l) => {
    const share = l.quantity > 0 ? Math.min(l.received, l.quantity) / l.quantity : 0;
    return s + (taxed > 0 ? (l.sell * share) / taxed : 0);
  }, 0);
  const held = round2(project.fundedAmount - project.releasedAmount - project.refundedAmount);
  return {
    openOrders: orders.filter((o) => OPEN_ORDER_STATUSES.includes(o.status)).map((o) => ({ id: String(o._id), number: o.number, status: o.status })),
    delivered: Math.max(0, Math.min(held, round2(delivered - (project.companyMaterialReleased || 0)))),
  };
};

/** Orders still with a supplier: a booking cannot be cancelled underneath them. */
export const openOrderNumbers = async (sourceType, sourceId) => (await SupplierOrder
  .find({ sourceType, sourceId, status: { $in: OPEN_ORDER_STATUSES } }).select('number').lean()).map((x) => x.number);

/** A booking's orders that only the customer's code (or the office, with a reason) may call delivered. */
export const codedOrderNumbers = async (requestId) => (await SupplierOrder
  .find({ sourceType: 'material_request', sourceId: requestId, status: { $in: OPEN_ORDER_STATUSES }, 'deliveryOtp.required': true })
  .select('number').lean()).map((x) => x.number);

/** Drafts were never placed, so they simply go when the job does. */
export const dropDrafts = (sourceId, performer, sourceType = 'project') => SupplierOrder.updateMany(
  { sourceType, sourceId, status: 'draft' },
  {
    $set: { status: 'cancelled', updatedBy: performer },
    $push: { statusHistory: { status: 'cancelled', note: 'Job cancelled', at: new Date(), by: performer } },
  },
);
