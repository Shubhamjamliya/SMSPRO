import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { MaterialSupplier, SUPPLIER_STATUSES } from '../models/materialSupplier.model.js';
import { SupplierOrder, OPEN_ORDER_STATUSES } from '../models/supplierOrder.model.js';
import { ConstructionMaterial } from '../models/constructionMaterial.model.js';
import { ConstructionBrand } from '../models/constructionBrand.model.js';
import { notify } from './notify.service.js';

const alive = { isDeleted: false };
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const audit = (action, extra) => recordAudit({
  module: 'construction', entityType: 'material_supplier', ...extra, action,
});

const summary = (s) => ({ name: s.businessName, phone: s.phone, status: s.status, isActive: s.isActive });

const samePhone = (error) => {
  if (error?.code === 11000) throw new ValidationError('Another supplier already uses this phone number');
  throw error;
};

/** Ids that no longer exist are dropped, so a deleted material cannot linger on a supplier. */
export const keepExisting = async (data) => {
  const out = { ...data };
  if (out.materials) out.materials = await ConstructionMaterial.distinct('_id', { _id: { $in: out.materials }, isDeleted: { $ne: true } });
  if (out.brands) out.brands = await ConstructionBrand.distinct('_id', { _id: { $in: out.brands }, isDeleted: { $ne: true } });
  return out;
};

export const listSuppliers = async ({ search, status, category } = {}) => {
  const filter = { ...alive };
  if (SUPPLIER_STATUSES.includes(status)) filter.status = status;
  if (typeof category === 'string' && category.trim()) filter.categories = category.trim();
  if (typeof search === 'string' && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    const materialIds = await ConstructionMaterial.distinct('_id', { name: rx, isDeleted: { $ne: true } });
    filter.$or = [
      { businessName: rx }, { ownerName: rx }, { phone: rx }, { categories: rx },
      { 'baseLocation.city': rx }, { 'baseLocation.area': rx },
      { materials: { $in: materialIds } },
    ];
  }
  const [rows, open] = await Promise.all([
    MaterialSupplier.find(filter).select('-fcmTokens -fcmTokenMobile').sort({ businessName: 1 }).limit(500).lean(),
    SupplierOrder.aggregate([
      { $match: { status: { $in: OPEN_ORDER_STATUSES } } },
      { $group: { _id: '$supplierId', count: { $sum: 1 } } },
    ]),
  ]);
  const byId = new Map(open.map((o) => [String(o._id), o.count]));
  return rows.map((s) => ({ ...s, openOrders: byId.get(String(s._id)) || 0 }));
};

export const createSupplier = async (data, reqUser = null) => {
  const performer = extractPerformer(reqUser);
  // A shop that started registering itself and never finished: the office takes that record over.
  const started = await MaterialSupplier.findOne({ phoneLast10: data.phoneLast10, status: 'registering', ...alive });
  if (started) return updateSupplier(started._id, { status: 'approved', ...data }, reqUser);
  const supplier = await MaterialSupplier
    .create({ ...(await keepExisting(data)), createdBy: performer, updatedBy: performer })
    .catch(samePhone);
  await audit('supplier.created', { entityId: supplier._id, after: summary(supplier), performedBy: performer });
  return supplier.toObject();
};

export const updateSupplier = async (id, data, reqUser = null) => {
  const supplier = await MaterialSupplier.findOne({ _id: id, ...alive });
  if (!supplier) throw new ValidationError('Supplier not found');
  const before = summary(supplier);
  const performer = extractPerformer(reqUser);
  if (data.status === 'rejected' && supplier.status !== 'rejected' && !data.rejectionReason) {
    throw new ValidationError('Say why, so the supplier can put it right');
  }
  Object.assign(supplier, await keepExisting(data), { updatedBy: performer });
  await supplier.save().catch(samePhone);
  if (supplier.status !== 'rejected' && supplier.rejectionReason) {
    supplier.rejectionReason = '';
    await supplier.save();
  }
  await audit('supplier.updated', { entityId: id, before, after: summary(supplier), performedBy: performer });
  if (before.status !== supplier.status && ['approved', 'rejected'].includes(supplier.status)) {
    const approved = supplier.status === 'approved';
    notify({
      ownerType: 'MATERIAL_SUPPLIER',
      ownerId: String(supplier._id),
      source: 'PROJECT_STATUS',
      title: approved ? 'You are approved' : 'Your registration needs a change',
      message: approved ? 'You will be told here when our office sends you an order.' : supplier.rejectionReason,
      link: approved ? '/material-supplier/orders' : '/material-supplier/status',
    }).catch(() => {});
  }
  return supplier.toObject();
};

export const deleteSupplier = async (id, reqUser = null) => {
  const supplier = await MaterialSupplier.findOne({ _id: id, ...alive });
  if (!supplier) throw new ValidationError('Supplier not found');
  const open = await SupplierOrder.countDocuments({ supplierId: id, status: { $in: ['draft', ...OPEN_ORDER_STATUSES] } });
  if (open > 0) {
    throw new ValidationError(`This supplier has ${open} unfinished order${open === 1 ? '' : 's'}. Finish or cancel ${open === 1 ? 'it' : 'them'} first, or switch the supplier off.`);
  }
  const { walletOf } = await import('./supplierWallet.service.js');
  const wallet = await walletOf(id);
  if (wallet.available || wallet.held || wallet.reserved) {
    throw new ValidationError('This supplier still has money in their wallet. Pay it out first, or switch the supplier off.');
  }
  const performer = extractPerformer(reqUser);
  Object.assign(supplier, { isDeleted: true, deletedAt: new Date(), deletedBy: performer });
  await supplier.save();
  await audit('supplier.deleted', { entityId: id, before: summary(supplier), performedBy: performer });
  return { id: String(id) };
};
