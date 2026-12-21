import { upload } from '../../../middleware/upload.js';
import * as ops from '../controllers/amcMembershipOps.controller.js';
import express from 'express';
import { authMiddleware, checkPermission } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { assertModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { buildFieldOpsRoutes } from '../../construction/routes/fieldOps.routes.js';

import {
  listServicesController,
  createServiceController,
  updateServiceController,
  updateServiceStatusController,
  deleteServiceController,
  listPackagesController,
  createPackageController,
  updatePackageController,
  updatePackageStatusController,
  deletePackageController,
  getCustomerPackagesController,
  createAmcRequestController,
  listMyAmcRequestsController,
  requireAmcRequestParam,
  listMyAmcVisitsController,
  getContractorQuoteController,
  saveContractorQuoteController,
  listContractorAmcVisitsController,
  completeContractorAmcVisitController,
  getAdminQuoteController,
  updateAdminQuoteController,
  approveAdminQuoteController,
  cancelAdminQuoteController,
  listAdminAmcVisitContractsController,
  listAdminAmcVisitsController,
  rescheduleAdminAmcVisitController,
  completeAdminAmcVisitController,
  cancelAdminAmcVisitController,
  listAmcContractorsController,
  getAmcContractorController,
  setAmcContractorLocationController,
  updateAmcContractorController,
  startContractorAmcVisitController,
  progressContractorAmcVisitController,
  listContractorCashController,
  confirmContractorCashController,
  regenerateCustomerCashOtpController,
  getAmcDashboardController,
  getAmcSettingsController,
  updateAmcSettingsController,
  getAmcContentController,
} from '../controllers/amc.controller.js';
import {
  listCategoriesController,
  getCategoryController,
  createCategoryController,
  updateCategoryController,
  updateCategoryStatusController,
  deleteCategoryController,
  listSubcategoriesController,
  getSubcategoryController,
  createSubcategoryController,
  updateSubcategoryController,
  updateSubcategoryStatusController,
  deleteSubcategoryController,
  listPlansController,
  getPlanController,
  createPlanController,
  updatePlanController,
  updatePlanStatusController,
  deletePlanController,
  customerCategoriesController,
  customerCategoryController,
  customerSubcategoryController,
  customerPlanController,
} from '../controllers/amcCatalog.controller.js';
import {
  listMembershipsController,
  membershipCategoriesController,
  membershipZonesController,
  createMembershipServiceController,
  getMembershipController,
  createMembershipController,
  updateMembershipController,
  updateMembershipStatusController,
  deleteMembershipController,
  listSubscriptionsController,
  getSubscriptionController,
  customerMembershipsController,
  customerMembershipController,
  purchaseMembershipController,
  mySubscriptionsController,
  mySubscriptionController,
  subscriptionPaymentController,
  cancelMySubscriptionController,
  verifySubscriptionPaymentController,
} from '../controllers/amcMembership.controller.js';
import { requireApprovedContractor } from '../../construction/middleware/contractorGuard.middleware.js';

// The booking engine is Construction's. These routes are the AMC-scoped front door to it:
// the same controllers, but every per-booking route first proves the booking is an AMC one,
// so neither side can reach the other's requests by guessing an id.
import {
  getPackageRequestPaymentController,
  verifyPackageRequestPaymentController,
  getMyPackageRequestController,
  regenerateVisitOtpController,
  acceptContractController,
  declineContractController,
  listPackageRequestsController,
  updatePackageRequestStatusController,
  redispatchPackageRequestController,
  listAssignableContractorsController,
  assignPackageRequestController,
  sendPackageContractController,
  refundPackageRequestController,
} from '../../construction/controllers/packageRequest.controller.js';

import { financeSummaryController, financeTransactionsController } from '../controllers/amcFinance.controller.js';

const router = express.Router();

/**
 * Module kill-switch. Like Construction's, it gates NEW demand only: browsing and
 * booking. Everything an open booking or running project still needs (paying a
 * project's stages, approving work) goes through the project routes, which have no
 * module gate on purpose — switching AMC off must never strand customer money.
 */
const requireAmcEnabled = asyncHandler(async (_req, _res, next) => {
  await assertModuleEnabled('amc');
  next();
});

const customerAuth = [authMiddleware, requireRoles('USER'), requireAmcEnabled];
const adminAuth = [authMiddleware, requireRoles('ADMIN', 'EMPLOYEE')];
// Visits and quotations of bookings that already exist are never behind the kill-switch.
const customerLiveAuth = [authMiddleware, requireRoles('USER')];
const contractorLiveAuth = [authMiddleware, requireRoles('CONTRACTOR'), requireApprovedContractor];

/** The office's request queue is AMC-only here, whatever the caller asks for. */
const onlyAmcSegment = (req, _res, next) => {
  req.query.segment = 'amc';
  next();
};

// ---------- Customer: the catalogue (Category -> Service -> Plan) ----------
// Browsing is behind the module kill-switch, like every other way a NEW booking starts.

// The wording around the catalogue (banner, steps, footer note), set in AMC settings.
router.get('/content', ...customerAuth, getAmcContentController);
router.get('/categories', ...customerAuth, customerCategoriesController);
router.get('/categories/:slug', ...customerAuth, customerCategoryController);
router.get('/services/:slug', ...customerAuth, customerSubcategoryController);
router.get('/plans/:id', ...customerAuth, customerPlanController);
router.get('/plans/:id/checkout', ...customerAuth, ops.planCheckoutController);
router.post('/plans/:id/book', ...customerAuth, ops.bookPlanController);

// ---------- Customer: membership plans (the Silver / Gold / Diamond boxes) ----------
// Browsing and starting a purchase are new demand, so they sit behind the kill-switch.
// Following a purchase, and paying for one already started, never are: switching AMC
// off must not strand a customer's money or hide cover they have already paid for.

router.get('/memberships', ...customerAuth, customerMembershipsController);
router.get('/memberships/:id', ...customerAuth, customerMembershipController);
router.post('/subscriptions', ...customerAuth, purchaseMembershipController);
router.get('/subscriptions', ...customerLiveAuth, mySubscriptionsController);
router.get('/subscriptions/:id', ...customerLiveAuth, mySubscriptionController);
router.post('/subscriptions/:id/cancel', ...customerLiveAuth, cancelMySubscriptionController);
router.post('/subscriptions/:id/payment', ...customerLiveAuth, subscriptionPaymentController);
router.post('/subscriptions/:id/verify-payment', ...customerLiveAuth, verifySubscriptionPaymentController);
router.get('/subscriptions/:id/visits', ...customerLiveAuth, ops.myPlanExtrasController);
router.post('/subscriptions/:id/quote/accept', ...customerLiveAuth, ops.acceptQuoteController);
router.post('/subscriptions/:id/quote/decline', ...customerLiveAuth, ops.declineQuoteController);
router.post('/subscriptions/:id/dues/:dueId/payment', ...customerLiveAuth, ops.duePaymentController);
router.post('/subscriptions/:id/dues/:dueId/verify-payment', ...customerLiveAuth, ops.verifyDuePaymentController);

// ---------- Contractor: membership jobs ----------
router.get('/contractor/membership/jobs', ...contractorLiveAuth, ops.contractorJobsController);
router.post('/contractor/membership/offers/:id/:offerId/accept', ...contractorLiveAuth, ops.acceptOfferController);
router.post('/contractor/membership/offers/:id/:offerId/reject', ...contractorLiveAuth, ops.rejectOfferController);
router.post('/contractor/membership/visits/:id/photos', ...contractorLiveAuth, upload.single('file'), ops.visitPhotoController);
router.get('/contractor/membership/visits/:id/addons', ...contractorLiveAuth, ops.visitAddonOptionsController);
router.post('/contractor/membership/visits/:id/start', ...contractorLiveAuth, ops.startMembershipVisitController);
router.post('/contractor/membership/visits/:id/complete', ...contractorLiveAuth, ops.completeMembershipVisitController);
router.post('/contractor/membership/zone-request', ...contractorLiveAuth, ops.requestZoneController);

// ---------- Customer ----------
// Legacy catalogue. Superseded by /categories above; kept so a booking made before the
// new catalogue shipped can still be opened and followed.

router.get('/packages', ...customerAuth, getCustomerPackagesController);
router.post('/package-requests', ...customerAuth, createAmcRequestController);
router.get('/package-requests', ...customerAuth, listMyAmcRequestsController);
router.get('/package-requests/:id', ...customerAuth, requireAmcRequestParam, getMyPackageRequestController);
router.post('/package-requests/:id/payment', ...customerAuth, requireAmcRequestParam, getPackageRequestPaymentController);
router.post('/package-requests/:id/verify-payment', ...customerAuth, requireAmcRequestParam, verifyPackageRequestPaymentController);
router.post('/package-requests/:id/visit-otp', ...customerAuth, requireAmcRequestParam, regenerateVisitOtpController);
router.post('/package-requests/:id/contract/accept', ...customerAuth, requireAmcRequestParam, acceptContractController);
router.post('/package-requests/:id/contract/decline', ...customerAuth, requireAmcRequestParam, declineContractController);

router.get('/visits', ...customerLiveAuth, listMyAmcVisitsController);
// Cash for a running project is never behind the kill-switch.
router.post('/cash-requests/:id/otp', ...customerLiveAuth, regenerateCustomerCashOtpController);

// ---------- Contractor: the room-wise quotation and the maintenance visits ----------

router.get('/contractor/package-requests/:id/quote', ...contractorLiveAuth, requireAmcRequestParam, getContractorQuoteController);
router.put('/contractor/package-requests/:id/quote', ...contractorLiveAuth, requireAmcRequestParam, saveContractorQuoteController);
router.get('/contractor/visits', ...contractorLiveAuth, listContractorAmcVisitsController);
router.post('/contractor/visits/:id/start', ...contractorLiveAuth, startContractorAmcVisitController);
router.patch('/contractor/visits/:id/progress', ...contractorLiveAuth, progressContractorAmcVisitController);
router.post('/contractor/visits/:id/complete', ...contractorLiveAuth, completeContractorAmcVisitController);
router.get('/contractor/cash-requests', ...contractorLiveAuth, listContractorCashController);
router.post('/contractor/cash-requests/:id/confirm', ...contractorLiveAuth, confirmContractorCashController);

// ---------- Admin: the catalogue ----------
// Categories (Home AMC, Onsite AMC, IT AMC) -> services (RO repair ...) -> plans
// (Silver / Gold / Diamond). All three sit behind the one `amc::catalog` permission,
// because an office that may price a plan may name the thing it prices.

router.get('/admin/categories', ...adminAuth, checkPermission('amc::catalog', 'view'), listCategoriesController);
router.post('/admin/categories', ...adminAuth, checkPermission('amc::catalog', 'create'), createCategoryController);
router.get('/admin/categories/:id', ...adminAuth, checkPermission('amc::catalog', 'view'), getCategoryController);
router.patch('/admin/categories/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateCategoryController);
router.patch('/admin/categories/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateCategoryStatusController);
router.delete('/admin/categories/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deleteCategoryController);

router.get('/admin/catalog-zones', ...adminAuth, checkPermission('amc::catalog', 'view'), membershipZonesController);
router.get('/admin/subcategories', ...adminAuth, checkPermission('amc::catalog', 'view'), listSubcategoriesController);
router.post('/admin/subcategories', ...adminAuth, checkPermission('amc::catalog', 'create'), createSubcategoryController);
router.get('/admin/subcategories/:id', ...adminAuth, checkPermission('amc::catalog', 'view'), getSubcategoryController);
router.patch('/admin/subcategories/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateSubcategoryController);
router.patch('/admin/subcategories/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateSubcategoryStatusController);
router.delete('/admin/subcategories/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deleteSubcategoryController);

router.get('/admin/plans', ...adminAuth, checkPermission('amc::catalog', 'view'), listPlansController);
router.post('/admin/plans', ...adminAuth, checkPermission('amc::catalog', 'create'), createPlanController);
router.get('/admin/plans/:id', ...adminAuth, checkPermission('amc::catalog', 'view'), getPlanController);
router.patch('/admin/plans/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updatePlanController);
router.patch('/admin/plans/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updatePlanStatusController);
router.delete('/admin/plans/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deletePlanController);

// ---------- Admin: membership plans and who has bought them ----------
// A membership bundles several catalogue services under one price and term. Building
// them and recording visits are separate permissions: the person who prices a plan is
// not necessarily the one who marks a visit done.

router.get('/admin/memberships', ...adminAuth, checkPermission('amc::memberships', 'view'), listMembershipsController);
router.post('/admin/memberships', ...adminAuth, checkPermission('amc::memberships', 'create'), createMembershipController);
router.get('/admin/memberships/categories', ...adminAuth, checkPermission('amc::memberships', 'view'), membershipCategoriesController);
router.post('/admin/memberships/services', ...adminAuth, checkPermission('amc::memberships', 'create'), createMembershipServiceController);
router.get('/admin/memberships/zones', ...adminAuth, checkPermission('amc::memberships', 'view'), membershipZonesController);
router.get('/admin/memberships/:id', ...adminAuth, checkPermission('amc::memberships', 'view'), getMembershipController);
router.patch('/admin/memberships/:id', ...adminAuth, checkPermission('amc::memberships', 'edit'), updateMembershipController);
router.patch('/admin/memberships/:id/status', ...adminAuth, checkPermission('amc::memberships', 'edit'), updateMembershipStatusController);
router.delete('/admin/memberships/:id', ...adminAuth, checkPermission('amc::memberships', 'delete'), deleteMembershipController);

router.get('/admin/subscriptions', ...adminAuth, checkPermission('amc::subscriptions', 'view'), listSubscriptionsController);
router.get('/admin/subscriptions/:id', ...adminAuth, checkPermission('amc::subscriptions', 'view'), getSubscriptionController);
router.post('/admin/subscriptions/:id/quote', ...adminAuth, checkPermission('amc::subscriptions', 'edit'), ops.sendQuoteController);
router.get('/admin/subscriptions/:id/work', ...adminAuth, checkPermission('amc::subscriptions', 'view'), ops.adminPlanExtrasController);
router.get('/admin/subscriptions/:id/services/:subcategoryId/contractors', ...adminAuth, checkPermission('amc::subscriptions', 'view'), ops.assignableController);
router.post('/admin/subscriptions/:id/services/:subcategoryId/assign', ...adminAuth, checkPermission('amc::subscriptions', 'edit'), ops.adminAssignController);
router.post('/admin/subscriptions/:id/services/:subcategoryId/refund', ...adminAuth, checkPermission('amc::subscriptions', 'edit'), ops.refundServiceController);
router.patch('/admin/membership-visits/:id/schedule', ...adminAuth, checkPermission('amc::subscriptions', 'edit'), ops.scheduleVisitController);
router.post('/admin/membership-visits/:id/complete', ...adminAuth, checkPermission('amc::subscriptions', 'edit'), ops.adminCompleteVisitController);
router.get('/admin/finance/summary', ...adminAuth, checkPermission('amc::finance', 'view'), financeSummaryController);
router.get('/admin/finance/transactions', ...adminAuth, checkPermission('amc::finance', 'view'), financeTransactionsController);

router.get('/admin/addons', ...adminAuth, checkPermission('amc::catalog', 'view'), ops.listAddonsController);
router.post('/admin/addons', ...adminAuth, checkPermission('amc::catalog', 'create'), ops.createAddonController);
router.patch('/admin/addons/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), ops.updateAddonController);
router.delete('/admin/addons/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), ops.removeAddonController);

router.get('/admin/zone-attention', ...adminAuth, checkPermission('amc::contractors', 'view'), ops.zoneAttentionController);
router.post('/admin/contractors/:id/zone', ...adminAuth, checkPermission('amc::contractors', 'edit'), ops.setContractorZoneController);
router.post('/admin/contractors/:id/zone-request', ...adminAuth, checkPermission('amc::contractors', 'edit'), ops.decideZoneRequestController);

// ---------- Admin: legacy rate-card catalogue ----------
// Replaced by the category/service/plan routes above. Left mounted so the office can
// still read the plans that live AMC contracts were sold under and that the room-wise
// quotation prices from; no new booking reaches these.

router.get('/admin/services', ...adminAuth, checkPermission('amc::catalog', 'view'), listServicesController);
router.post('/admin/services', ...adminAuth, checkPermission('amc::catalog', 'create'), createServiceController);
router.patch('/admin/services/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateServiceController);
router.patch('/admin/services/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateServiceStatusController);
router.delete('/admin/services/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deleteServiceController);

// ---------- Admin: packages ----------

router.get('/admin/packages', ...adminAuth, checkPermission('amc::catalog', 'view'), listPackagesController);
router.post('/admin/packages', ...adminAuth, checkPermission('amc::catalog', 'create'), createPackageController);
router.patch('/admin/packages/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updatePackageController);
router.patch('/admin/packages/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updatePackageStatusController);
router.delete('/admin/packages/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deletePackageController);

// ---------- Admin: requests and quotations ----------
// Site visits are assigned, and the yearly amount quoted, by the office.

router.get('/admin/requests', ...adminAuth, checkPermission('amc::requests', 'view'), onlyAmcSegment, listPackageRequestsController);
router.patch('/admin/requests/:id/status', ...adminAuth, checkPermission('amc::requests', 'edit'), requireAmcRequestParam, updatePackageRequestStatusController);
router.post('/admin/requests/:id/redispatch', ...adminAuth, checkPermission('amc::requests', 'edit'), requireAmcRequestParam, redispatchPackageRequestController);
router.get('/admin/requests/:id/contractors', ...adminAuth, checkPermission('amc::requests', 'view'), requireAmcRequestParam, listAssignableContractorsController);
router.post('/admin/requests/:id/assign', ...adminAuth, checkPermission('amc::requests', 'edit'), requireAmcRequestParam, assignPackageRequestController);
router.post('/admin/requests/:id/contract', ...adminAuth, checkPermission('amc::quotations', 'edit'), requireAmcRequestParam, sendPackageContractController);
router.get('/admin/requests/:id/quote', ...adminAuth, checkPermission('amc::quotations', 'view'), requireAmcRequestParam, getAdminQuoteController);
router.put('/admin/requests/:id/quote', ...adminAuth, checkPermission('amc::quotations', 'edit'), requireAmcRequestParam, updateAdminQuoteController);
router.post('/admin/requests/:id/quote/cancel', ...adminAuth, checkPermission('amc::quotations', 'edit'), requireAmcRequestParam, cancelAdminQuoteController);
router.post('/admin/requests/:id/quote/approve', ...adminAuth, checkPermission('amc::quotations', 'edit'), requireAmcRequestParam, approveAdminQuoteController);

// ---------- Admin: the maintenance visits ----------

router.get('/admin/visits/contracts', ...adminAuth, checkPermission('amc::visits', 'view'), listAdminAmcVisitContractsController);
router.get('/admin/visits', ...adminAuth, checkPermission('amc::visits', 'view'), listAdminAmcVisitsController);
router.patch('/admin/visits/:id/reschedule', ...adminAuth, checkPermission('amc::visits', 'edit'), rescheduleAdminAmcVisitController);
router.post('/admin/visits/:id/complete', ...adminAuth, checkPermission('amc::visits', 'edit'), completeAdminAmcVisitController);
router.post('/admin/visits/:id/cancel', ...adminAuth, checkPermission('amc::visits', 'edit'), cancelAdminAmcVisitController);

// ---------- Admin: contractors ----------
// The same approved pool Construction uses; AMC only needs to see who they are and where they work from.

router.get('/admin/contractors', ...adminAuth, checkPermission('amc::contractors', 'view'), listAmcContractorsController);
router.get('/admin/contractors/:id', ...adminAuth, checkPermission('amc::contractors', 'view'), getAmcContractorController);
router.patch('/admin/contractors/:id', ...adminAuth, checkPermission('amc::contractors', 'edit'), updateAmcContractorController);
router.patch('/admin/contractors/:id/location', ...adminAuth, checkPermission('amc::contractors', 'edit'), setAmcContractorLocationController);

// ---------- Admin: dashboard and settings ----------

router.get('/admin/dashboard', ...adminAuth, checkPermission('amc::requests', 'view'), getAmcDashboardController);
router.get('/admin/settings', ...adminAuth, checkPermission('amc::settings', 'view'), getAmcSettingsController);
router.put('/admin/settings', ...adminAuth, checkPermission('amc::settings', 'edit'), updateAmcSettingsController);

// Giving money back sits behind the payments permission, like every other money action.
router.post('/admin/requests/:id/refund', ...adminAuth, checkPermission('construction::payments', 'edit'), requireAmcRequestParam, refundPackageRequestController);

/**
 * Zones and professions. The same handlers Construction mounts, under the AMC keys —
 * one zone map and one trade list serve both modules, because one contractor does both.
 */
router.use('/admin', buildFieldOpsRoutes({
  zonesKey: 'amc::zones',
  professionsKey: 'amc::professions',
}));

export default router;
