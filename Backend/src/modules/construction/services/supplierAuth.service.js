import crypto from 'node:crypto';
import ms from 'ms';
import { ValidationError, AuthError } from '../../../core/auth/errors.js';
import { createOrUpdateOtp, verifyOtp } from '../../../core/otp/otp.service.js';
import { signAccessToken, signRefreshToken } from '../../../core/auth/token.util.js';
import { FoodRefreshToken } from '../../../core/refreshTokens/refreshToken.model.js';
import { assertModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { config } from '../../../config/env.js';
import { MaterialSupplier } from '../models/materialSupplier.model.js';
import { ConstructionMaterial } from '../models/constructionMaterial.model.js';
import { ConstructionBrand } from '../models/constructionBrand.model.js';
import { getSettings } from './settings.service.js';
import { notifyAdmins } from './notify.service.js';
import { keepExisting } from './supplier.service.js';

/**
 * The supplier's own way in: phone and OTP, on the supplier record the office keeps.
 *
 * A number the office has already added simply signs in. A new number can only start a registration
 * when the office allows it (settings.materialSupply.selfRegistration), and nobody receives an order
 * until the office has approved them.
 */
export const SUPPLIER_ROLE = 'MATERIAL_SUPPLIER';

const last10Of = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  if (digits.length < 10) throw new ValidationError('Enter a valid 10-digit mobile number');
  return digits;
};

const findByPhone = (phoneLast10) => MaterialSupplier.findOne({ phoneLast10, isDeleted: false });

const registrationOpen = async () => (await getSettings()).materialSupply?.selfRegistration === true;

const NOT_REGISTERED = 'This number is not registered as a supplier. Please ask our office to add you.';
const SWITCHED_OFF = 'Your supplier account is switched off. Please contact our office.';

/** What the supplier's app keeps about them. Office notes never leave the office. */
export const supplierView = (supplier) => ({
  id: String(supplier._id),
  businessName: supplier.businessName,
  ownerName: supplier.ownerName || '',
  phone: supplier.phoneLast10,
  gstNumber: supplier.gstNumber || '',
  baseLocation: supplier.baseLocation || null,
  deliveryRadiusKm: supplier.deliveryRadiusKm,
  categories: supplier.categories || [],
  materials: (supplier.materials || []).map(String),
  brands: (supplier.brands || []).map(String),
  bank: supplier.bank || {},
  documents: (supplier.documents || []).map(({ type, url }) => ({ type, url })),
  status: supplier.status,
  rejectionReason: supplier.status === 'rejected' ? supplier.rejectionReason || '' : '',
});

export const requestSupplierOtp = async (phone) => {
  await assertModuleEnabled('construction');
  const last10 = last10Of(phone);
  const supplier = await findByPhone(last10);
  // Told before the SMS goes out: a shop nobody added would otherwise wait for a code that leads nowhere.
  if (!supplier && !await registrationOpen()) throw new ValidationError(NOT_REGISTERED);
  if (supplier && !supplier.isActive) throw new ValidationError(SWITCHED_OFF);
  const otp = await createOrUpdateOtp(last10);
  const show = config.nodeEnv !== 'production' || config.useDefaultOtp;
  return show ? { phone: last10, otp } : { phone: last10 };
};

const createSession = async (supplier) => {
  const payload = { userId: String(supplier._id), role: SUPPLIER_ROLE };
  const accessToken = signAccessToken(payload);
  // Two sign-ins in the same second would otherwise make the same token, which must be unique.
  const refreshToken = signRefreshToken({ ...payload, jti: crypto.randomUUID() });
  await FoodRefreshToken.create({
    userId: supplier._id,
    token: refreshToken,
    expiresAt: new Date(Date.now() + ms(config.jwtRefreshExpiresIn || '7d')),
  });
  return { accessToken, refreshToken, supplier: supplierView(supplier) };
};

export const verifySupplierOtp = async (phone, otp) => {
  await assertModuleEnabled('construction');
  const last10 = last10Of(phone);
  if (!otp) throw new ValidationError('Enter the OTP');
  const result = await verifyOtp(last10, otp);
  if (!result.valid) throw new AuthError(result.reason || 'OTP verification failed');

  let supplier = await findByPhone(last10);
  if (!supplier) {
    if (!await registrationOpen()) throw new ValidationError(NOT_REGISTERED);
    supplier = await MaterialSupplier
      .create({ businessName: 'New supplier', phone: last10, phoneLast10: last10, status: 'registering' })
      // Two taps at once: the other one made the record.
      .catch((error) => (error?.code === 11000 ? findByPhone(last10) : Promise.reject(error)));
  }
  if (!supplier.isActive) throw new AuthError(SWITCHED_OFF);
  supplier.lastLoginAt = new Date();
  await supplier.save();
  return createSession(supplier);
};

/** Signs this device out for good. Only ever the caller's own token. */
export const endSupplierSession = async (supplierId, refreshToken) => {
  if (typeof refreshToken === 'string' && refreshToken) {
    await FoodRefreshToken.deleteOne({ token: refreshToken, userId: supplierId });
  }
};

export const getSupplierProfile = async (supplierId) => {
  const supplier = await MaterialSupplier.findOne({ _id: supplierId, isDeleted: false }).lean();
  if (!supplier) throw new ValidationError('Supplier not found');
  return { ...supplierView(supplier), priceList: (await getSettings()).materialSupply?.supplierPriceList === true };
};

/** What there is to pick from in the forms. No prices. */
export const getSupplierOptions = async () => {
  const [materials, brands, settings] = await Promise.all([
    ConstructionMaterial.find({ isDeleted: { $ne: true }, status: 'active' }).select('name category').sort({ category: 1, name: 1 }).lean(),
    ConstructionBrand.find({ isDeleted: { $ne: true }, status: 'active' }).select('name').sort({ name: 1 }).lean(),
    getSettings(),
  ]);
  return {
    materials: materials.map((m) => ({ id: String(m._id), name: m.name, category: m.category })),
    brands: brands.map((b) => ({ id: String(b._id), name: b.name })),
    documents: settings.materialSupply?.supplierDocuments || [],
  };
};

const audit = (action, supplier, extra = {}) => recordAudit({
  module: 'construction',
  entityType: 'material_supplier',
  entityId: supplier._id,
  action,
  performedBy: { userId: supplier._id, name: supplier.businessName, role: SUPPLIER_ROLE, actionAt: new Date() },
  ...extra,
});

/** Send the registration to the office: a first one, or a corrected one after it was turned down. */
export const submitRegistration = async (supplierId, data) => {
  const current = await MaterialSupplier.findOne({ _id: supplierId, isDeleted: false });
  if (!current) throw new ValidationError('Supplier not found');
  if (!['registering', 'rejected'].includes(current.status)) {
    throw new ValidationError(current.status === 'approved' ? 'You are already approved' : 'Our office is already checking your registration');
  }
  if (current.status === 'registering' && !await registrationOpen()) {
    throw new ValidationError('New registrations are closed right now. Please contact our office.');
  }
  if (!Number.isFinite(data.baseLocation?.lat)) throw new ValidationError('Pin your shop on the map');
  if (!data.categories?.length && !data.materials?.length) throw new ValidationError('Choose what you sell');
  const needed = (await getSettings()).materialSupply?.supplierDocuments || [];
  const missing = needed.filter((type) => !data.documents?.some((d) => d.type === type));
  if (missing.length) throw new ValidationError(`Please add: ${missing.join(', ')}`);

  Object.assign(current, await keepExisting(data), { status: 'pending', rejectionReason: '', submittedAt: new Date() });
  await current.save();
  await audit('supplier.registration_sent', current, { after: { name: current.businessName, phone: current.phoneLast10 } });
  notifyAdmins({
    source: 'PROJECT_STATUS',
    title: 'A supplier is waiting for approval',
    message: `${current.businessName} (${current.phoneLast10}) has registered.`,
    link: '/admin/construction/suppliers',
    metadata: { supplierId: String(current._id) },
  }).catch(() => {});
  return supplierView(current);
};

/** An approved supplier keeping their own details up to date. The phone is how they sign in, so the office changes that. */
export const updateOwnProfile = async (supplierId, data) => {
  const supplier = await MaterialSupplier.findOne({ _id: supplierId, isDeleted: false });
  if (!supplier) throw new ValidationError('Supplier not found');
  const bankBefore = JSON.stringify(supplier.toObject().bank || {});
  Object.assign(supplier, await keepExisting(data));
  await supplier.save();
  const bankChanged = JSON.stringify(supplier.toObject().bank || {}) !== bankBefore;
  await audit('supplier.updated_own_profile', supplier, { after: { fields: Object.keys(data), bankChanged } });
  if (bankChanged) {
    // The usual way to steal a supplier payment is to change where it goes, so the office always hears of it.
    notifyAdmins({
      source: 'PROJECT_STATUS',
      title: 'A supplier changed their bank details',
      message: `${supplier.businessName} (${supplier.phoneLast10}) has new bank details. Call them to check before the next payment.`,
      link: '/admin/construction/suppliers',
      metadata: { supplierId: String(supplier._id) },
    }).catch(() => {});
  }
  return supplierView(supplier);
};
