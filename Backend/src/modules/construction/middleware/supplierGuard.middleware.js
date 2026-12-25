import { MaterialSupplier } from '../models/materialSupplier.model.js';
import { AuthError, ForbiddenError } from '../../../core/auth/errors.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';

/**
 * Runs after authMiddleware + requireRoles('MATERIAL_SUPPLIER').
 *
 * `authMiddleware` does not re-check the database for this role, so without these guards a supplier
 * the office has switched off would keep working until their token ran out.
 *
 * Pins `req.supplier`, which every query downstream is limited to.
 */
const load = async (req) => {
  const supplier = await MaterialSupplier.findById(req.user?.userId)
    .select('businessName status isActive isDeleted')
    .lean();
  if (!supplier || supplier.isDeleted) throw new AuthError('Supplier account not found');
  if (supplier.isActive === false) {
    throw new AuthError('Your supplier account is switched off. Please contact our office.');
  }
  req.supplier = { id: String(supplier._id), name: supplier.businessName, status: supplier.status };
};

/** Signed in, whatever the registration has got to: the registration and status screens need this. */
export const requireSupplierAccount = asyncHandler(async (req, _res, next) => {
  await load(req);
  next();
});

export const requireApprovedSupplier = asyncHandler(async (req, _res, next) => {
  await load(req);
  // 403, not 401: they ARE signed in, so the app must not try to sign them in again.
  if (req.supplier.status !== 'approved') throw new ForbiddenError('Our office has not approved your account yet');
  next();
});
