import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ConstructionMaterial } from '../models/constructionMaterial.model.js';
import { MaterialSupplier } from '../models/materialSupplier.model.js';
import { SupplierPrice } from '../models/supplierPrice.model.js';
import { notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';
import '../models/constructionBrand.model.js'; // its name is read through a material's brandId

const DAY = 86400000;
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const working = { isDeleted: false, isActive: true, status: 'approved' };

const rules = async () => {
  const { materialSupply: s = {} } = await getSettings();
  return {
    on: s.supplierPriceList === true,
    autoPercent: Number(s.supplierPriceAutoPercent) || 0,
    validDays: Number(s.supplierPriceValidDays ?? 7),
    minMargin: Number(s.minMarginPercent) || 0,
  };
};

/** Prices the supplier has stood by recently enough to be used. */
const current = ({ validDays }) => ({
  approvedRate: { $gt: 0 },
  ...(validDays > 0 ? { confirmedAt: { $gte: new Date(Date.now() - validDays * DAY) } } : {}),
});
const isCurrent = (row, { validDays }) => row.approvedRate > 0
  && (!(validDays > 0) || new Date(row.confirmedAt).getTime() >= Date.now() - validDays * DAY);

const audit = (action, supplierId, after, performedBy) => recordAudit({
  module: 'construction', entityType: 'material_supplier', entityId: supplierId, action, after, performedBy,
});

/**
 * { supplierId -> { materialId -> { rate, office } } }: the supplier's approved price where it may be used
 * now, otherwise the office's own buying price (`office: true`, not agreed by them yet). Empty when switched off.
 */
export const usablePrices = async (supplierIds, materialIds) => {
  const own = await rules();
  const map = new Map();
  if (!own.on || !supplierIds.length) return map;
  const [rows, priced] = await Promise.all([
    SupplierPrice.find({ supplierId: { $in: supplierIds }, materialId: { $in: materialIds }, ...current(own) })
      .select('supplierId materialId approvedRate').lean(),
    ConstructionMaterial.find({ _id: { $in: materialIds }, buyingPrice: { $gt: 0 } }).select('+buyingPrice').lean(),
  ]);
  supplierIds.forEach((id) => map.set(String(id), new Map(priced.map((m) => [String(m._id), { rate: m.buyingPrice, office: true }]))));
  rows.forEach((r) => map.get(String(r.supplierId)).set(String(r.materialId), { rate: r.approvedRate, office: false }));
  return map;
};

// ---------- Supplier ----------

const ownSupplier = async (supplierId) => {
  const supplier = await MaterialSupplier.findOne({ _id: supplierId, isDeleted: false })
    .select('businessName phoneLast10 categories materials deliveryRadiusKm').lean();
  if (!supplier) throw new ValidationError('Supplier not found');
  return supplier;
};

const materialsSoldBy = (supplier) => ConstructionMaterial.find({
  isDeleted: { $ne: true },
  status: 'active',
  $or: [{ category: { $in: supplier.categories || [] } }, { _id: { $in: supplier.materials || [] } }],
}).select('name category unit brandId +buyingPrice').populate('brandId', 'name').sort({ category: 1, name: 1 }).lean();

/** Everything they sell, with their own prices. What the customer pays is never part of it. */
export const listOwnPrices = async (supplierId) => {
  const own = await rules();
  if (!own.on) return { on: false, items: [] };
  const supplier = await ownSupplier(supplierId);
  const [materials, rows] = await Promise.all([materialsSoldBy(supplier), SupplierPrice.find({ supplierId }).lean()]);
  const byMaterial = new Map(rows.map((r) => [String(r.materialId), r]));
  return {
    on: true,
    validDays: own.validDays,
    deliveryKm: supplier.deliveryRadiusKm,
    items: materials.map((m) => {
      const row = byMaterial.get(String(m._id)) || {};
      return {
        materialId: String(m._id),
        name: m.name,
        brand: m.brandId?.name || '',
        category: m.category,
        unit: m.unit,
        rate: row.approvedRate ?? null,
        officeRate: m.buyingPrice || null,
        inUse: isCurrent(row, own),
        confirmedAt: row.confirmedAt || null,
        waitingRate: row.pendingRate ?? null,
        rejected: row.rejectedRate != null ? { rate: row.rejectedRate, reason: row.rejectionReason } : null,
      };
    }),
  };
};

const NOT_ON = 'Price lists are not in use right now';

/** Save the prices that were changed. A null price takes the item off their list at once. */
export const saveOwnPrices = async (supplierId, items) => {
  const own = await rules();
  if (!own.on) throw new ValidationError(NOT_ON);
  const supplier = await ownSupplier(supplierId);
  const sold = new Map((await materialsSoldBy(supplier)).map((m) => [String(m._id), m]));
  const unknown = items.find((i) => i.rate != null && !sold.has(i.materialId));
  if (unknown) throw new ValidationError('You can only price what you sell. Add it under Profile first.');

  const rows = new Map((await SupplierPrice.find({ supplierId, materialId: { $in: items.map((i) => i.materialId) } }).lean())
    .map((r) => [String(r.materialId), r]));
  const now = new Date();
  const nothingWaiting = { pendingRate: null, pendingAt: null, rejectedRate: null, rejectionReason: '' };
  let waiting = 0;
  for (const { materialId, rate } of items) {
    const key = { supplierId, materialId };
    const row = rows.get(materialId);
    if (rate == null) {
      await SupplierPrice.deleteOne(key);
    } else if (row?.approvedRate === rate) {
      await SupplierPrice.updateOne({ ...key, approvedRate: rate }, { $set: { ...nothingWaiting, confirmedAt: now, remindedAt: null } });
    } else if (own.autoPercent > 0 && row?.checkedRate > 0 && row.approvedRate > 0
      && Math.abs(rate - row.checkedRate) * 100 <= own.autoPercent * row.checkedRate + 1e-6) {
      await SupplierPrice.updateOne(key, {
        $set: { ...nothingWaiting, approvedRate: rate, approvedAt: now, approvedBy: null, confirmedAt: now, remindedAt: null },
      });
    } else if (row?.pendingRate !== rate) {
      await SupplierPrice.updateOne(
        key,
        { $set: { ...nothingWaiting, pendingRate: rate, pendingAt: now } },
        { upsert: true, setDefaultsOnInsert: true },
      );
      waiting += 1;
    }
  }
  await audit('supplier.prices_sent', supplierId, { items: items.map((i) => ({ name: sold.get(i.materialId)?.name || i.materialId, rate: i.rate })) }, {
    userId: supplier._id, name: supplier.businessName, role: 'MATERIAL_SUPPLIER', actionAt: now,
  });
  if (waiting) {
    notifyAdmins({
      source: 'PROJECT_STATUS',
      title: 'Supplier prices to check',
      message: `${supplier.businessName} sent ${waiting} new price${waiting === 1 ? '' : 's'}.`,
      link: '/admin/construction/supplier-prices',
      metadata: { supplierId: String(supplierId) },
    }).catch(() => {});
  }
  return listOwnPrices(supplierId);
};

/** "My prices are still the same." */
export const confirmOwnPrices = async (supplierId) => {
  if (!(await rules()).on) throw new ValidationError(NOT_ON);
  await SupplierPrice.updateMany({ supplierId, approvedRate: { $gt: 0 } }, { $set: { confirmedAt: new Date(), remindedAt: null } });
  return listOwnPrices(supplierId);
};

/** Once a day: suppliers whose prices have just become too old to use. Each price is mentioned once. */
export const remindOldPrices = async () => {
  const own = await rules();
  if (!own.on || !(own.validDays > 0)) return { reminded: 0 };
  const old = { approvedRate: { $gt: 0 }, confirmedAt: { $lt: new Date(Date.now() - own.validDays * DAY) }, remindedAt: null };
  const ids = await SupplierPrice.distinct('supplierId', old);
  const suppliers = await MaterialSupplier.find({ _id: { $in: ids }, ...working }).select('_id').lean();
  let reminded = 0;
  for (const { _id } of suppliers) {
    // Marked first, so a second server running the same timer sends nothing.
    const { modifiedCount } = await SupplierPrice.updateMany({ ...old, supplierId: _id }, { $set: { remindedAt: new Date() } });
    if (!modifiedCount) continue;
    reminded += 1;
    await notify({
      ownerType: 'MATERIAL_SUPPLIER',
      ownerId: String(_id),
      source: 'PROJECT_STATUS',
      title: 'Are your prices still the same?',
      message: `${modifiedCount} of your prices ${modifiedCount === 1 ? 'is' : 'are'} older than ${own.validDays} day${own.validDays === 1 ? '' : 's'} and not used until you confirm or change ${modifiedCount === 1 ? 'it' : 'them'}.`,
      link: '/material-supplier/prices',
    });
  }
  return { reminded };
};

// ---------- Office ----------

/** `status`: 'waiting' (to check, oldest first) or 'approved'. */
export const listForOffice = async (status = 'waiting') => {
  const own = await rules();
  const waiting = status !== 'approved';
  const rows = await SupplierPrice.find(waiting ? { pendingRate: { $ne: null } } : { approvedRate: { $gt: 0 } })
    .sort(waiting ? { pendingAt: 1 } : { approvedAt: -1 })
    .limit(500)
    .populate({ path: 'supplierId', select: 'businessName phoneLast10 isDeleted isActive' })
    .populate({ path: 'materialId', select: 'name unit price isDeleted brandId +buyingPrice', populate: { path: 'brandId', select: 'name' } })
    .lean();
  return {
    on: own.on,
    prices: rows.filter((r) => r.supplierId && !r.supplierId.isDeleted && r.materialId && !r.materialId.isDeleted).map((r) => {
      const rate = waiting ? r.pendingRate : r.approvedRate;
      const customer = r.materialId.price;
      const margin = customer > 0 ? Math.round(((customer - rate) / customer) * 1000) / 10 : 0;
      return {
        id: String(r._id),
        supplier: { name: r.supplierId.businessName, phone: r.supplierId.phoneLast10, isActive: r.supplierId.isActive },
        material: [r.materialId.name, r.materialId.brandId?.name].filter(Boolean).join(', '),
        unit: r.materialId.unit,
        rate,
        oldRate: waiting ? r.approvedRate : null,
        customerPrice: customer,
        officeRate: r.materialId.buyingPrice || null,
        marginPercent: margin,
        lowMargin: margin < own.minMargin,
        at: waiting ? r.pendingAt : r.approvedAt,
        automatic: !waiting && !r.approvedBy,
        inUse: !waiting && isCurrent(r, own),
      };
    }),
  };
};

const tellDecision = async (rows, approve, reason) => {
  const bySupplier = new Map();
  rows.forEach((r) => bySupplier.set(String(r.supplierId), [...(bySupplier.get(String(r.supplierId)) || []), r]));
  const names = new Map((await ConstructionMaterial.find({ _id: { $in: rows.map((r) => r.materialId) } }).select('name').lean())
    .map((m) => [String(m._id), m.name]));
  await Promise.all([...bySupplier].map(([supplierId, own]) => {
    const list = own.slice(0, 3).map((r) => `${names.get(String(r.materialId)) || 'Item'} ${inr(r.pendingRate)}`).join(', ');
    return notify({
      ownerType: 'MATERIAL_SUPPLIER',
      ownerId: supplierId,
      source: 'PROJECT_STATUS',
      title: approve ? 'Your prices are approved' : 'A price was not approved',
      message: `${list}${own.length > 3 ? ` and ${own.length - 3} more` : ''}.${approve ? '' : ` ${reason}`}`,
      link: '/material-supplier/prices',
    });
  }));
};

/**
 * Approve or reject waiting prices. Each comes with the price the office was looking at, and one the
 * supplier has changed since is left alone, so nobody approves a number they have not seen.
 */
export const decidePrices = async ({ items, approve, reason }, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  const now = new Date();
  const done = [];
  for (const { id, rate } of items) {
    const row = await SupplierPrice.findOneAndUpdate(
      { _id: id, pendingRate: rate },
      {
        $set: {
          pendingRate: null,
          pendingAt: null,
          ...(approve
            ? { approvedRate: rate, checkedRate: rate, approvedAt: now, approvedBy: performer, confirmedAt: now, remindedAt: null, rejectedRate: null, rejectionReason: '' }
            : { rejectedRate: rate, rejectionReason: reason }),
        },
      },
    ).lean(); // as it was before, which is what the message and the record need
    if (!row) continue;
    done.push(row);
    await audit(approve ? 'supplier.price_approved' : 'supplier.price_rejected', row.supplierId, {
      materialId: row.materialId, rate, oldRate: row.approvedRate, ...(approve ? {} : { reason }),
    }, performer);
  }
  if (!done.length) throw new ValidationError('The supplier has changed or removed this price. Look at it again.');
  tellDecision(done, approve, reason).catch(() => {});
  return { done: done.length, changed: items.length - done.length };
};

/** Stop using an approved price now, for example after a phone call. The supplier can send a new one. */
export const stopPrice = async (id, reason, reqUser = null) => {
  const row = await SupplierPrice.findOneAndUpdate(
    { _id: id, approvedRate: { $gt: 0 } },
    [{ $set: { rejectedRate: '$approvedRate', rejectionReason: { $literal: reason.slice(0, 300) }, approvedRate: null, checkedRate: null, approvedAt: null } }],
  ).lean();
  if (!row) throw new ValidationError('This price is no longer in use');
  await audit('supplier.price_stopped', row.supplierId, { materialId: row.materialId, rate: row.approvedRate, reason }, extractPerformer(reqUser));
  tellDecision([{ ...row, pendingRate: row.approvedRate }], false, reason).catch(() => {});
  return { id: String(id) };
};
