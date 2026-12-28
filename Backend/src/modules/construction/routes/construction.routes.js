import express from 'express';
import { authMiddleware, checkPermission } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { attachAdminName } from '../middleware/adminName.middleware.js';
import { assertModuleEnabled, assertAnyModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { buildFieldOpsRoutes } from './fieldOps.routes.js';

import {
  listCategoriesController,
  createCategoryController,
  updateCategoryController,
  updateCategoryStatusController,
  deleteCategoryController,
  listServicesController,
  getServiceController,
  createServiceController,
  updateServiceController,
  updateServiceStatusController,
  deleteServiceController,
} from '../controllers/catalog.controller.js';
import {
  listPackagesController,
  createPackageController,
  updatePackageController,
  updatePackageStatusController,
  deletePackageController,
  seedDefaultPackagesController,
  getCustomerPackagesController,
} from '../controllers/package.controller.js';
import {
  createPackageRequestController,
  listNearbyContractorsController,
  getPackageRequestPaymentController,
  verifyPackageRequestPaymentController,
  listContractorPackageRequestsController,
  acceptPackageRequestController,
  declinePackageRequestController,
  listPackageRequestsController,
  updatePackageRequestStatusController,
  redispatchPackageRequestController,
  listAssignableContractorsController,
  assignPackageRequestController,
  refundPackageRequestController,
  getContractorPackageRequestController,
  getContractorMaterialOptionsController,
  getAdminPackageRequestController,
  getPackageRequestTimelineController,
  getContractorRequestRouteController,
  listContractorAssignedVisitsController,
  listContractorNotificationsController,
  markContractorNotificationsReadController,
  clearContractorNotificationsController,
  startJourneyController,
  confirmArrivalController,
  saveVisitReportController,
  confirmPackageContractController,
  declinePackageContractController,
  listMyPackageRequestsController,
  getMyPackageRequestController,
  regenerateVisitOtpController,
  acceptContractController,
  declineContractController,
  sendPackageContractController,
  startVideoCallController,
  customerIncomingCallController,
  customerAcceptCallController,
  customerDeclineCallController,
  customerFinishCallController,
  customerProjectCalls,
  contractorProjectCalls,
  adminProjectCallsController,
  adminResolveProjectCallsController,
  getVideoCallController,
  endVideoCallController,
  incomingVideoCallController,
  acceptVideoCallController,
  declineVideoCallController,
  contractorEndVideoCallController,
  resolveVideoSupportController,
  listAllBookingsController,
  getBookingDetailController,
  cancelBookingController,
} from '../controllers/packageRequest.controller.js';
import {
  listBannersController,
  createBannerController,
  updateBannerController,
  updateBannerStatusController,
  deleteBannerController,
  getCustomerBannersController,
} from '../controllers/banner.controller.js';
import {
  listBudgetServicesController,
  createBudgetServiceController,
  updateBudgetServiceController,
  updateBudgetServiceStatusController,
  deleteBudgetServiceController,
  getCustomerBudgetServicesController,
} from '../controllers/budgetService.controller.js';
import {
  listQuoteItemsController,
  createQuoteItemController,
  importRateListController,
  importRecipesController,
  updateQuoteItemController,
  updateQuoteItemStatusController,
  deleteQuoteItemController,
  getQuotationConfigController,
  customerQuotationPdfController,
  adminQuotationPdfController,
} from '../controllers/quotation.controller.js';
import {
  listMaterialsController,
  createMaterialController,
  updateMaterialController,
  updateMaterialStatusController,
  deleteMaterialController,
  listMaterialRequestsController,
  updateMaterialRequestNoteController,
  sendMaterialQuotationController,
  dispatchMaterialRequestController,
  deliverMaterialRequestController,
  cancelMaterialRequestController,
  getCustomerMaterialsController,
  createMaterialRequestController,
  checkBasketController,
  openMaterialPaymentController,
  confirmMaterialPaymentController,
  offerBookingAgainController,
  listMyMaterialRequestsController,
  getMyMaterialRequestController,
  acceptMaterialQuotationController,
  rejectMaterialQuotationController,
} from '../controllers/material.controller.js';
import {
  listSuppliersController,
  listSupplierPricesController,
  decideSupplierPricesController,
  stopSupplierPriceController,
  createSupplierController,
  updateSupplierController,
  deleteSupplierController,
  supplyBoardController,
  supplierChoicesController,
  createSupplierOrderController,
  listSupplierOrdersController,
  getSupplierOrderController,
  updateSupplierOrderController,
  supplierOrderPdfController,
  sendSupplierOrderController,
  confirmSupplierOrderController,
  dispatchSupplierOrderController,
  receiveSupplierOrderController,
  stopSupplierOrderController,
  addSupplierPaymentController,
  voidSupplierPaymentController,
  addSupplierBillController,
  getSourcingController,
  askSuppliersController,
  officeReplyController,
  addBookingPaymentController,
  voidBookingPaymentController,
  cancellationMaterialController,
  contractorMaterialsController,
  contractorReceiveController,
  listDeliveriesController,
  renewDeliveryCodeController,
  deliveryComplaintController,
  listWithdrawalsController,
  checkWithdrawalBankController,
  approveWithdrawalController,
  payWithdrawalController,
  rejectWithdrawalController,
  resolveComplaintController,
} from '../controllers/supplier.controller.js';
import {
  supplierRequestOtpController,
  supplierVerifyOtpController,
  supplierLogoutController,
  supplierMeController,
  supplierOptionsController,
  supplierRegisterController,
  supplierProfileController,
  supplierListOrdersController,
  supplierGetOrderController,
  supplierAcceptOrderController,
  supplierRejectOrderController,
  supplierDispatchOrderController,
  supplierAddBillController,
  supplierOrderPdfOwnController,
  supplierListEnquiriesController,
  supplierPricesController,
  supplierOffersController,
  supplierAcceptOfferController,
  supplierDeclineOfferController,
  supplierSavePricesController,
  supplierConfirmPricesController,
  supplierGetEnquiryController,
  supplierReplyEnquiryController,
  supplierInboxController,
  supplierInboxReadController,
  supplierInboxClearController,
  supplierDeliverController,
  supplierWalletController,
  supplierWithdrawController,
} from '../controllers/supplierApp.controller.js';
import { requireApprovedSupplier, requireSupplierAccount } from '../middleware/supplierGuard.middleware.js';
import {
  getSettingsController,
  updateSettingsController,
  getPublicSettingsController,
  getCommissionRulesController,
  setMaterialSupplyMoneyController,
  setCommissionRulesController,
  devDataSummaryController,
  clearAllDataController,
} from '../controllers/settings.controller.js';
import {
  requestOtpController,
  verifyOtpController,
  getMeController,
  updateMyProfileController,
  getDraftController,
  saveDraftController,
  submitOnboardingController,
  getSelectableTradesController,
  addDocumentController,
  listDocumentsController,
  deleteDocumentController,
  addPortfolioController,
  listPortfolioController,
  updatePortfolioController,
  deletePortfolioController,
} from '../controllers/contractor.controller.js';
import {
  listContractorsController,
  getContractorController,
  revealContractorFieldController,
  getContractorWalletController,
  adjustContractorWalletController,
  getContractorStatsController,
  approveContractorController,
  setContractorLocationController,
  rejectContractorController,
  suspendContractorController,
  activateContractorController,
  verifyDocumentController,
  rejectDocumentController,
  setPortfolioVerifiedController,
} from '../controllers/contractorAdmin.controller.js';
import {
  requireApprovedContractor,
  requireContractorAccount,
} from '../middleware/contractorGuard.middleware.js';
import { authRateLimiter } from '../../../middleware/rateLimit.js';
import {
  listBrandsController, createBrandController, updateBrandController, deleteBrandController,
} from '../controllers/brand.controller.js';
import {
  listMyProjectsController,
  getMyProjectController,
  getMyProjectMoneyController,
  getMyProjectWeeklyController,
  listMyDailyUpdatesController,
  listContractorDailyUpdatesController,
  adminListDailyUpdatesController,
  adminDailyBoardController,
  adminShowDailyUpdateController,
  getMyProjectLedgerController,
  fundProjectController,
  createProjectFundOrderController,
  verifyProjectFundPaymentController,
  approveStageController,
  rejectStageController,
  getStageForCustomerController,
  listPendingApprovalsController,
  confirmHandoverController,
  listContractorProjectsController,
  getContractorProjectController,
  updateStageProgressController,
  submitStageController,
  getStageForContractorController,
  contractorEarningsController,
  adminListProjectsController,
  adminProjectStatsController,
  adminGetProjectController,
  adminHoldProjectController,
  adminResumeProjectController,
  adminCancelProjectController,
  adminApproveStageController,
  adminReconcileProjectController,
  adminGetProjectLedgerController,
  adminReleaseRetentionController,
  adminReassignContractorController,
  requestCashPaymentController,
  cancelCashPaymentController,
  adminApproveCashPaymentController,
  adminRejectCashPaymentController,
  adminReleaseStagePayoutController,
  adminSetPaymentPlanController,
  listCustomerCashRequestsController,
  adminListCashPaymentsController,
} from '../controllers/project.controller.js';

import {
  listMyDocumentsController, addMyDocumentController, myDocumentHistoryController,
  revokeMyDocumentController, documentReadinessController,
  listContractorDocumentsController, addContractorDocumentController,
  contractorDocumentHistoryController, revokeContractorDocumentController,
  adminListDocumentsController, adminAddDocumentController,

  listMyMessagesController, sendMyMessageController, markMyMessagesReadController,
  myUnreadCountController, retractMyMessageController,
  listContractorMessagesController, sendContractorMessageController,
  markContractorMessagesReadController, contractorUnreadCountController,
  retractContractorMessageController,
  adminListMessagesController, adminSendMessageController,

  raiseMyDisputeController, listMyDisputesController, getMyDisputeController,
  commentMyDisputeController, withdrawMyDisputeController,
  raiseContractorDisputeController, listContractorDisputesController,
  getContractorDisputeController, commentContractorDisputeController,
  withdrawContractorDisputeController,
  adminListDisputesController, adminDisputeStatsController, adminGetDisputeController,
  adminCommentDisputeController, adminWithdrawDisputeController,
  adminStartReviewController, adminResolveDisputeController,

  myScoreController,
  adminRecalculateScoreController, adminRecalculateAllScoresController,
} from '../controllers/transparency.controller.js';

import {
  dashboardController, sidebarCountsController, paymentControlController,
  periodReportController,
  contractorReportController, delayReportController,
  activityLogController, projectActivityController,
} from '../controllers/admin.controller.js';

import { updateAvailabilityController } from '../controllers/availability.controller.js';

const router = express.Router();

/**
 * Module kill-switch.
 *
 * Blocks NEW work: browsing the catalogue, raising an enquiry, accepting a
 * quotation, taking a lead, sending a quote. Admin READS stay open, because when
 * the module is off your team must still be able to see what is configured.
 *
 * It deliberately does NOT block the completion of work that already exists.
 * Those routes use `customerLiveAuth` / `contractorLiveAuth`, and the three
 * admin money paths — approving a stage, releasing retention, resolving a
 * dispute — carry no gate either.
 *
 * The reason is money. An open project holds customer funds in escrow. If the
 * switch also froze the release paths, flipping it mid-project would leave that
 * money with exactly one way out: cancel the project and refund the customer,
 * stranding a contractor who has already built something. A kill-switch whose
 * only escape is not paying people who did the work is not a safety feature, and
 * `verify-construction-acceptance.js` exists largely to keep it that way.
 */
const requireModuleEnabled = asyncHandler(async (_req, _res, next) => {
  await assertModuleEnabled('construction');
  next();
});

/**
 * BRD Rule 5 — construction is a protected service. Unlike Food or Home Services,
 * there is no anonymous browsing of it at all: large sums of money and access to
 * people's homes are involved, so every customer-facing route requires a login.
 */
const customerAuth = [authMiddleware, requireRoles('USER'), requireModuleEnabled];

/**
 * Contractors are one network serving both Construction and AMC, so their routes stay
 * open while either is on. (AMC's own customer and admin routes are gated on AMC.)
 */
const requireContractorNetworkEnabled = asyncHandler(async (_req, _res, next) => {
  await assertAnyModuleEnabled(['construction', 'amc']);
  next();
});

/**
 * The kill-switch has two tiers, and the difference matters more than it looks.
 *
 * `customerAuth` blocks NEW demand: browsing the catalogue, raising an enquiry,
 * accepting a quotation. Switching construction off should stop work arriving.
 *
 * `customerLiveAuth` deliberately has NO module gate, because a project that is
 * already running holds real customer money. If the switch also froze completion
 * paths, then flipping it mid-project would leave held funds with no way out
 * except cancelling and refunding the customer - stranding a contractor who has
 * already built something. A kill-switch that can only be escaped by not paying
 * people who did the work is not a safety feature.
 *
 * So: enquiries stop, funding/approval/handover/dispute resolution continue
 * until every open project has finished. Both tiers still require a logged-in
 * customer, and every route below still checks that THIS customer owns THAT
 * project - turning the module off never widens access, it only narrows it.
 */
const customerLiveAuth = [authMiddleware, requireRoles('USER')];
const adminAuth = [authMiddleware, requireRoles('ADMIN', 'EMPLOYEE'), attachAdminName];

/**
 * Contractor guards.
 *
 * `contractorRegistering` is the weaker one — the account must exist and not be
 * suspended, but NOT be approved, or a contractor could never complete the very
 * registration that leads to approval. `contractorAuth` is the full guard used
 * for everything a working contractor does.
 *
 * Both are essential rather than defensive: authMiddleware only re-checks the
 * database for USER and DELIVERY_PARTNER tokens, so without these a suspended
 * contractor would keep working until their token expired.
 */
const contractorRegistering = [
  authMiddleware,
  requireRoles('CONTRACTOR'),
  requireContractorNetworkEnabled,
  requireContractorAccount,
];
// requireApprovedContractor is the full guard, used from Phase 4 onwards for
// leads, site visits and quotes — everything a working contractor does. It is
// imported here so the two guards stay documented together.
export const contractorAuth = [
  authMiddleware,
  requireRoles('CONTRACTOR'),
  requireContractorNetworkEnabled,
  requireApprovedContractor,
];

/** The contractor half of the same rule: finish what you started, take nothing new. */
const contractorLiveAuth = [
  authMiddleware,
  requireRoles('CONTRACTOR'),
  requireApprovedContractor,
];

router.get('/settings', ...customerAuth, getPublicSettingsController);
router.get('/packages', ...customerAuth, getCustomerPackagesController);
router.post('/package-requests', ...customerAuth, createPackageRequestController);
router.post('/package-requests/:id/payment', ...customerAuth, getPackageRequestPaymentController);
router.post('/package-requests/:id/verify-payment', ...customerAuth, verifyPackageRequestPaymentController);

// Contractors: the site-visit requests sent to them, and taking or declining one.
router.get('/contractor/package-requests', ...contractorAuth, listContractorPackageRequestsController);
router.post('/contractor/package-requests/:id/accept', ...contractorAuth, acceptPackageRequestController);
router.post('/contractor/package-requests/:id/decline', ...contractorAuth, declinePackageRequestController);
// The bell in the contractor's header: recent notifications and marking them read.
router.get('/contractor/notifications', ...contractorAuth, listContractorNotificationsController);
router.post('/contractor/notifications/read', ...contractorAuth, markContractorNotificationsReadController);
router.delete('/contractor/notifications', ...contractorAuth, clearContractorNotificationsController);
// The booking page: start the journey, confirm arrival with the customer's OTP, send the report.
router.patch('/contractor/availability', ...contractorAuth, updateAvailabilityController);
// The customer's video call ringing on the contractor's phone.
router.get('/contractor/video-calls/incoming', ...contractorAuth, incomingVideoCallController);
router.post('/contractor/video-calls/:callId/accept', ...contractorAuth, acceptVideoCallController);
router.post('/contractor/video-calls/:callId/decline', ...contractorAuth, declineVideoCallController);
router.post('/contractor/video-calls/:callId/end', ...contractorAuth, contractorEndVideoCallController);
router.get('/contractor/package-visits', ...contractorAuth, listContractorAssignedVisitsController);
router.get('/contractor/package-requests/:id', ...contractorAuth, getContractorPackageRequestController);
router.get('/contractor/package-requests/:id/materials', ...contractorAuth, getContractorMaterialOptionsController);
router.get('/contractor/package-requests/:id/route', ...contractorAuth, getContractorRequestRouteController);
router.post('/contractor/package-requests/:id/start-journey', ...contractorAuth, startJourneyController);
router.post('/contractor/package-requests/:id/verify-otp', ...contractorAuth, confirmArrivalController);
router.put('/contractor/package-requests/:id/report', ...contractorAuth, saveVisitReportController);
// The customer accepted the contract — the contractor's own confirmation, which is what
// actually refunds their site-visit acceptance fee (see packageVisit.service.js#respond).
router.post('/contractor/package-requests/:id/contract/confirm', ...contractorAuth, confirmPackageContractController);
router.post('/contractor/package-requests/:id/contract/decline', ...contractorAuth, declinePackageContractController);

// Customers following their booking: contractor, OTP, and the contract to accept.
router.get('/package-requests', ...customerAuth, listMyPackageRequestsController);
router.get('/package-requests/:id', ...customerAuth, getMyPackageRequestController);
router.post('/package-requests/:id/visit-otp', ...customerAuth, regenerateVisitOtpController);
// Video call to the contractor who is visiting: ring, poll, hang up.
router.post('/package-requests/:id/video-call', ...customerAuth, startVideoCallController);
router.get('/package-requests/:id/video-call/:callId', ...customerAuth, getVideoCallController);
router.post('/package-requests/:id/video-call/:callId/end', ...customerAuth, endVideoCallController);
router.get('/package-requests/:id/quotation.pdf', ...customerAuth, customerQuotationPdfController);
router.post('/package-requests/:id/contract/accept', ...customerAuth, acceptContractController);
router.post('/package-requests/:id/contract/decline', ...customerAuth, declineContractController);
router.get('/banners', ...customerAuth, getCustomerBannersController);
router.get('/nearby-contractors', ...customerAuth, listNearbyContractorsController);
router.get('/budget-services', ...customerAuth, getCustomerBudgetServicesController);
router.get('/materials', ...customerAuth, getCustomerMaterialsController);
router.post('/material-requests', ...customerAuth, createMaterialRequestController);
router.post('/material-requests/check', ...customerAuth, checkBasketController);
router.get('/material-requests', ...customerAuth, listMyMaterialRequestsController);
router.post('/material-requests/:id/pay', ...customerAuth, openMaterialPaymentController);
router.post('/material-requests/:id/pay/confirm', ...customerAuth, confirmMaterialPaymentController);
router.get('/material-requests/:id', ...customerAuth, getMyMaterialRequestController);
router.get('/material-requests/:id/deliveries', ...customerAuth, listDeliveriesController);
router.post('/material-requests/:id/deliveries/:orderId/code', ...customerAuth, renewDeliveryCodeController);
router.post('/material-requests/:id/deliveries/:orderId/complaint', ...customerAuth, deliveryComplaintController);
router.post('/material-requests/:id/quotation/accept', ...customerAuth, acceptMaterialQuotationController);
router.post('/material-requests/:id/quotation/reject', ...customerAuth, rejectMaterialQuotationController);

// ---------- Admin: categories (BRD A8) ----------

router.get(
  '/admin/categories',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listCategoriesController,
);
router.post(
  '/admin/categories',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createCategoryController,
);
router.patch(
  '/admin/categories/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateCategoryController,
);
router.patch(
  '/admin/categories/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateCategoryStatusController,
);
router.delete(
  '/admin/categories/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteCategoryController,
);

// ---------- Admin: services (BRD A8) ----------

router.get(
  '/admin/services',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listServicesController,
);
router.get(
  '/admin/services/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  getServiceController,
);
router.post(
  '/admin/services',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createServiceController,
);
router.patch(
  '/admin/services/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateServiceController,
);
router.patch(
  '/admin/services/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateServiceStatusController,
);
router.delete(
  '/admin/services/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteServiceController,
);

// ---------- Admin: residential and commercial packages ----------
// Same permission as the rest of the catalogue: these are what the customer app
// shows before anyone enquires, so they are managed alongside categories and services.

router.get(
  '/admin/packages',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listPackagesController,
);
router.post(
  '/admin/packages',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createPackageController,
);
router.post(
  '/admin/packages/seed-defaults',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  seedDefaultPackagesController,
);
router.patch(
  '/admin/packages/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updatePackageController,
);
router.patch(
  '/admin/packages/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updatePackageStatusController,
);
router.delete(
  '/admin/packages/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deletePackageController,
);

// Construction and AMC bookings in one list, so it needs the right to see both.
router.get(
  '/admin/all-bookings',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  checkPermission('amc::requests', 'view'),
  listAllBookingsController,
);
router.get(
  '/admin/all-bookings/:kind/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  checkPermission('amc::requests', 'view'),
  getBookingDetailController,
);
// Cancelling can move money back, so it needs both modules' money rights.
router.post(
  '/admin/all-bookings/:kind/:id/cancel',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  checkPermission('amc::subscriptions', 'edit'),
  cancelBookingController,
);

// ---------- Admin: package requests (customers selecting a package) ----------
// Handled from the End to End section, under the same permission as its packages.

router.get(
  '/admin/package-requests',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listPackageRequestsController,
);
router.get(
  '/admin/package-requests/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  getAdminPackageRequestController,
);
router.get(
  '/admin/package-requests/:id/timeline',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  getPackageRequestTimelineController,
);
router.patch(
  '/admin/package-requests/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updatePackageRequestStatusController,
);
router.post(
  '/admin/package-requests/:id/redispatch',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  redispatchPackageRequestController,
);
// The office picks the contractor: every commercial visit, and any residential one nobody accepted.
router.get(
  '/admin/package-requests/:id/contractors',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listAssignableContractorsController,
);
router.post(
  '/admin/package-requests/:id/assign',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  assignPackageRequestController,
);
// Once the contractor's site visit report is in, the office sends the customer a price and terms.
router.post(
  '/admin/package-requests/:id/contract',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  sendPackageContractController,
);
// Two unanswered video calls put a booking here; the office clears it once they have called the customer.
router.post(
  '/admin/package-requests/:id/video-support/resolve',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  resolveVideoSupportController,
);
// Giving money back sits behind the payments permission, like every other money action here.
router.post(
  '/admin/package-requests/:id/refund',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  refundPackageRequestController,
);

// ---------- Admin: home screen banners ----------
// Managed from the Catalogue section, so they share its permission.

router.get(
  '/admin/banners',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listBannersController,
);
router.post(
  '/admin/banners',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createBannerController,
);
router.patch(
  '/admin/banners/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateBannerController,
);
router.patch(
  '/admin/banners/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateBannerStatusController,
);
router.delete(
  '/admin/banners/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteBannerController,
);

// ---------- Admin: budget friendly services ----------
// Same catalogue permission as the rest of these sidebar sections.

router.get(
  '/admin/budget-services',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listBudgetServicesController,
);
router.post(
  '/admin/budget-services',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createBudgetServiceController,
);
router.patch(
  '/admin/budget-services/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateBudgetServiceController,
);
router.patch(
  '/admin/budget-services/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateBudgetServiceStatusController,
);
router.delete(
  '/admin/budget-services/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteBudgetServiceController,
);

// ---------- Admin: quotation rate card and builder config ----------
// Same catalogue permission as materials: the rate card is catalogue data.

router.get(
  '/admin/quotation/items',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listQuoteItemsController,
);
router.post(
  '/admin/quotation/items',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createQuoteItemController,
);
// Creates and changes many items at once, so it needs both rights.
router.post(
  '/admin/quotation/items/import',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  importRateListController,
);
router.post(
  '/admin/quotation/items/recipes',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  importRecipesController,
);
router.patch(
  '/admin/quotation/items/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateQuoteItemController,
);
router.patch(
  '/admin/quotation/items/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateQuoteItemStatusController,
);
router.delete(
  '/admin/quotation/items/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteQuoteItemController,
);
router.get(
  '/admin/package-requests/:id/quotation.pdf',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  adminQuotationPdfController,
);
// What the builder opens with: the rate card for this kind of project, plus the admin's defaults.
router.get(
  '/admin/quotation/config',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  getQuotationConfigController,
);

// ---------- Admin: material suppliers and the company's orders to them ----------
// The list is catalogue data. Orders carry buying prices and margins, so they need the payments permission.

// Suppliers' own prices, checked by the office before they are used: money, like every other price here.
router.get('/admin/supplier-withdrawals', ...adminAuth, checkPermission('construction::payments', 'view'), listWithdrawalsController);
router.post('/admin/supplier-withdrawals/:id/check-bank', ...adminAuth, checkPermission('construction::payments', 'edit'), requireModuleEnabled, checkWithdrawalBankController);
router.post('/admin/supplier-withdrawals/:id/approve', ...adminAuth, checkPermission('construction::payments', 'edit'), requireModuleEnabled, approveWithdrawalController);
router.post('/admin/supplier-withdrawals/:id/paid', ...adminAuth, checkPermission('construction::payments', 'edit'), requireModuleEnabled, payWithdrawalController);
router.post('/admin/supplier-withdrawals/:id/reject', ...adminAuth, checkPermission('construction::payments', 'edit'), requireModuleEnabled, rejectWithdrawalController);
router.post('/admin/supplier-orders/:orderId/complaint', ...adminAuth, checkPermission('construction::payments', 'edit'), requireModuleEnabled, resolveComplaintController);
router.get('/admin/supplier-prices', ...adminAuth, checkPermission('construction::payments', 'view'), listSupplierPricesController);
router.post('/admin/supplier-prices/decide', ...adminAuth, checkPermission('construction::payments', 'edit'), requireModuleEnabled, decideSupplierPricesController);
router.post('/admin/supplier-prices/:id/stop', ...adminAuth, checkPermission('construction::payments', 'edit'), stopSupplierPriceController);
router.get(
  '/admin/suppliers',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listSuppliersController,
);
router.post(
  '/admin/suppliers',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createSupplierController,
);
router.patch(
  '/admin/suppliers/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateSupplierController,
);
router.delete(
  '/admin/suppliers/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteSupplierController,
);
router.get(
  '/admin/supplier-orders',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  listSupplierOrdersController,
);
router.get(
  '/admin/supplier-orders/:orderId',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  getSupplierOrderController,
);
router.get(
  '/admin/supplier-orders/:orderId/order.pdf',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  supplierOrderPdfController,
);
router.patch(
  '/admin/supplier-orders/:orderId',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  updateSupplierOrderController,
);
router.post(
  '/admin/supplier-orders/:orderId/send',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  sendSupplierOrderController,
);
router.post(
  '/admin/supplier-orders/:orderId/confirm',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  confirmSupplierOrderController,
);
router.post(
  '/admin/supplier-orders/:orderId/dispatch',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  dispatchSupplierOrderController,
);
router.post(
  '/admin/supplier-orders/:orderId/receive',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  receiveSupplierOrderController,
);
router.post(
  '/admin/supplier-orders/:orderId/stop',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  stopSupplierOrderController,
);
router.post(
  '/admin/supplier-orders/:orderId/payments',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  addSupplierPaymentController,
);
router.post(
  '/admin/supplier-orders/:orderId/payments/:paymentId/void',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  voidSupplierPaymentController,
);
router.post(
  '/admin/supplier-orders/:orderId/bills',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  addSupplierBillController,
);
// `:source` is `projects` or `material-requests`.
router.get(
  '/admin/supply/:source/:id',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  supplyBoardController,
);
router.get(
  '/admin/supply/:source/:id/suppliers',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  supplierChoicesController,
);
router.post(
  '/admin/supply/:source/:id/orders',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  createSupplierOrderController,
);
// Suppliers' prices for a customer's booking, and the customer's payments.
router.get(
  '/admin/material-requests/:id/sourcing',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  getSourcingController,
);
router.post(
  '/admin/material-requests/:id/offer-again',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  offerBookingAgainController,
);
router.post(
  '/admin/material-requests/:id/sourcing/ask',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  askSuppliersController,
);
router.post(
  '/admin/supplier-enquiries/:enquiryId/reply',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  officeReplyController,
);
router.post(
  '/admin/material-requests/:id/payments',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  addBookingPaymentController,
);
router.post(
  '/admin/material-requests/:id/payments/:paymentId/void',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  voidBookingPaymentController,
);
// Whoever may cancel a project must see what cancelling it settles.
router.get(
  '/admin/projects/:id/cancellation-material',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  cancellationMaterialController,
);

// ---------- Admin: materials and material quote requests ----------
// Under the same catalogue permission as everything else in these sidebar sections.

router.get(
  '/admin/materials',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listMaterialsController,
);
router.post(
  '/admin/materials',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createMaterialController,
);
router.patch(
  '/admin/materials/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateMaterialController,
);
router.patch(
  '/admin/materials/:id/status',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateMaterialStatusController,
);
router.delete(
  '/admin/materials/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteMaterialController,
);
// Brands of materials: a name and a logo, picked on a material. Same catalogue permission.
router.get(
  '/admin/brands',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listBrandsController,
);
router.post(
  '/admin/brands',
  ...adminAuth,
  checkPermission('construction::settings', 'create'),
  requireModuleEnabled,
  createBrandController,
);
router.patch(
  '/admin/brands/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateBrandController,
);
router.delete(
  '/admin/brands/:id',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  requireModuleEnabled,
  deleteBrandController,
);

router.get(
  '/admin/material-requests',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  listMaterialRequestsController,
);
router.patch(
  '/admin/material-requests/:id/note',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateMaterialRequestNoteController,
);
router.post(
  '/admin/material-requests/:id/quotation',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  sendMaterialQuotationController,
);
router.post(
  '/admin/material-requests/:id/dispatch',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  dispatchMaterialRequestController,
);
router.post(
  '/admin/material-requests/:id/deliver',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  deliverMaterialRequestController,
);
router.post(
  '/admin/material-requests/:id/cancel',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  cancelMaterialRequestController,
);

// ---------- Admin: module settings (§7 of the blueprint) ----------

router.get(
  '/admin/settings',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  getSettingsController,
);
router.get(
  '/admin/commission-rules',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  getCommissionRulesController,
);
router.put(
  '/admin/commission-rules',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  setCommissionRulesController,
);
router.patch(
  '/admin/material-supply/money',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  setMaterialSupplyMoneyController,
);
router.get(
  '/admin/dev/summary',
  ...adminAuth,
  checkPermission('construction::settings', 'view'),
  devDataSummaryController,
);
router.post(
  '/admin/dev/clear-data',
  ...adminAuth,
  checkPermission('construction::settings', 'delete'),
  clearAllDataController,
);
router.patch(
  '/admin/settings',
  ...adminAuth,
  checkPermission('construction::settings', 'edit'),
  requireModuleEnabled,
  updateSettingsController,
);

// ---------- Material supplier app ----------
// Orders already placed must be finishable even while the module is switched off, so only signing in checks the switch.

const supplierRole = [authMiddleware, requireRoles('MATERIAL_SUPPLIER')];
const supplierAny = [...supplierRole, requireSupplierAccount];
const supplierAuth = [...supplierRole, requireApprovedSupplier];

router.post('/material-supplier/auth/request-otp', authRateLimiter, supplierRequestOtpController);
router.post('/material-supplier/auth/verify-otp', authRateLimiter, supplierVerifyOtpController);
router.post('/material-supplier/auth/logout', ...supplierRole, supplierLogoutController);
router.get('/material-supplier/me', ...supplierAny, supplierMeController);
router.get('/material-supplier/options', ...supplierAny, supplierOptionsController);
router.post('/material-supplier/registration', ...supplierAny, supplierRegisterController);
router.get('/material-supplier/notifications', ...supplierAny, supplierInboxController);
router.post('/material-supplier/notifications/read', ...supplierAny, supplierInboxReadController);
router.delete('/material-supplier/notifications', ...supplierAny, supplierInboxClearController);
router.patch('/material-supplier/profile', ...supplierAuth, supplierProfileController);
router.get('/material-supplier/offers', ...supplierAuth, supplierOffersController);
router.post('/material-supplier/offers/:offerId/accept', ...supplierAuth, supplierAcceptOfferController);
router.post('/material-supplier/offers/:offerId/decline', ...supplierAuth, supplierDeclineOfferController);
router.get('/material-supplier/prices', ...supplierAuth, supplierPricesController);
router.put('/material-supplier/prices', ...supplierAuth, supplierSavePricesController);
router.post('/material-supplier/prices/confirm', ...supplierAuth, supplierConfirmPricesController);
router.get('/material-supplier/enquiries', ...supplierAuth, supplierListEnquiriesController);
router.get('/material-supplier/enquiries/:enquiryId', ...supplierAuth, supplierGetEnquiryController);
router.post('/material-supplier/enquiries/:enquiryId/reply', ...supplierAuth, supplierReplyEnquiryController);
router.get('/material-supplier/orders', ...supplierAuth, supplierListOrdersController);
router.get('/material-supplier/orders/:orderId', ...supplierAuth, supplierGetOrderController);
router.get('/material-supplier/orders/:orderId/order.pdf', ...supplierAuth, supplierOrderPdfOwnController);
router.post('/material-supplier/orders/:orderId/accept', ...supplierAuth, supplierAcceptOrderController);
router.post('/material-supplier/orders/:orderId/reject', ...supplierAuth, supplierRejectOrderController);
router.post('/material-supplier/orders/:orderId/dispatch', ...supplierAuth, supplierDispatchOrderController);
router.post('/material-supplier/orders/:orderId/bills', ...supplierAuth, supplierAddBillController);
router.post('/material-supplier/orders/:orderId/deliver', ...supplierAuth, supplierDeliverController);
router.get('/material-supplier/wallet', ...supplierAuth, supplierWalletController);
router.post('/material-supplier/wallet/withdrawals', ...supplierAuth, supplierWithdrawController);

// ---------- Contractor auth (BRD W1) ----------

router.post('/contractor/auth/request-otp', authRateLimiter, requestOtpController);
router.post('/contractor/auth/verify-otp', authRateLimiter, verifyOtpController);
router.get(
  '/contractor/auth/me',
  authMiddleware,
  requireRoles('CONTRACTOR'),
  getMeController,
);

// ---------- Contractor registration (BRD W1–W5) ----------
// Reachable while still unapproved — that is the whole point of these routes.

// A contractor editing their own profile after approval (photo, description,
// where they work, capacity). Uses the LIVE tier — a contractor mid-project must
// still be able to correct their own details if the module is switched off.
router.patch('/contractor/profile', ...contractorLiveAuth, updateMyProfileController);

router.get('/contractor/onboarding/draft', ...contractorRegistering, getDraftController);
router.patch('/contractor/onboarding/draft', ...contractorRegistering, saveDraftController);
router.post('/contractor/onboarding/submit', ...contractorRegistering, submitOnboardingController);
router.get('/contractor/onboarding/trades', ...contractorRegistering, getSelectableTradesController);

router.get('/contractor/documents', ...contractorRegistering, listDocumentsController);
router.post('/contractor/documents', ...contractorRegistering, addDocumentController);
router.delete('/contractor/documents/:id', ...contractorRegistering, deleteDocumentController);

router.get('/contractor/portfolio', ...contractorRegistering, listPortfolioController);
router.post('/contractor/portfolio', ...contractorRegistering, addPortfolioController);
router.patch('/contractor/portfolio/:id', ...contractorRegistering, updatePortfolioController);
router.delete('/contractor/portfolio/:id', ...contractorRegistering, deletePortfolioController);

// ---------- Admin: contractor approval queue (BRD A2, A3 · Rule 6) ----------

router.get(
  '/admin/contractors/stats',
  ...adminAuth,
  checkPermission('construction::contractors', 'view'),
  getContractorStatsController,
);
router.get(
  '/admin/contractors',
  ...adminAuth,
  checkPermission('construction::contractors', 'view'),
  listContractorsController,
);
router.get(
  '/admin/contractors/:id',
  ...adminAuth,
  checkPermission('construction::contractors', 'view'),
  getContractorController,
);
// The full PAN, Aadhaar or account number on request: a POST because asking has a side effect (it is recorded).
router.post(
  '/admin/contractors/:id/reveal',
  ...adminAuth,
  checkPermission('construction::contractors', 'view'),
  revealContractorFieldController,
);
// A contractor's wallet: the balance and latest entries, and a correction by the office (reason required, recorded).
router.get(
  '/admin/contractors/:id/wallet',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  getContractorWalletController,
);
router.post(
  '/admin/contractors/:id/wallet/adjust',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adjustContractorWalletController,
);
router.patch(
  '/admin/contractors/:id/location',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  setContractorLocationController,
);
router.patch(
  '/admin/contractors/:id/approve',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  requireModuleEnabled,
  approveContractorController,
);
router.patch(
  '/admin/contractors/:id/reject',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  requireModuleEnabled,
  rejectContractorController,
);
router.patch(
  '/admin/contractors/:id/suspend',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  suspendContractorController,
);
router.patch(
  '/admin/contractors/:id/activate',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  requireModuleEnabled,
  activateContractorController,
);

// Suspend is deliberately NOT gated on the module being enabled: if construction
// is switched off mid-incident your team must still be able to stop a contractor.

router.patch(
  '/admin/contractors/documents/:documentId/verify',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  requireModuleEnabled,
  verifyDocumentController,
);
router.patch(
  '/admin/contractors/documents/:documentId/reject',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  requireModuleEnabled,
  rejectDocumentController,
);
router.patch(
  '/admin/contractors/portfolio/:entryId/verify',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  requireModuleEnabled,
  setPortfolioVerifiedController,
);

// ==================== PHASE 5 — projects, stages and escrow ====================

// ---------- Customer (BRD C14–C17, C21–C23) ----------
// Funding and approval carry real money, so both accept an Idempotency-Key and
// are additionally idempotent server-side on a stable reference.

router.get('/projects', ...customerLiveAuth, listMyProjectsController);
router.get('/projects/pending-approvals', ...customerLiveAuth, listPendingApprovalsController);
router.get('/projects/:id', ...customerLiveAuth, getMyProjectController);
router.get('/projects/:id/money', ...customerLiveAuth, getMyProjectMoneyController);
router.get('/projects/:id/weekly', ...customerLiveAuth, getMyProjectWeeklyController);
router.get('/projects/:id/daily-updates', ...customerLiveAuth, listMyDailyUpdatesController);
// Video calls on a running project; the contractor's call rings on the customer's phone.
router.get('/video-calls/incoming', ...customerAuth, customerIncomingCallController);
router.post('/video-calls/:callId/accept', ...customerAuth, customerAcceptCallController);
router.post('/video-calls/:callId/decline', ...customerAuth, customerDeclineCallController);
router.post('/video-calls/:callId/end', ...customerAuth, customerFinishCallController);
router.get('/projects/:id/video-calls', ...customerLiveAuth, customerProjectCalls.state);
router.post('/projects/:id/video-calls', ...customerLiveAuth, customerProjectCalls.start);
router.get('/projects/:id/video-calls/:callId', ...customerLiveAuth, customerProjectCalls.get);
router.post('/projects/:id/video-calls/:callId/end', ...customerLiveAuth, customerProjectCalls.end);
router.get('/projects/:id/ledger', ...customerLiveAuth, getMyProjectLedgerController);
router.post('/projects/:id/fund', ...customerLiveAuth, fundProjectController);
router.post('/projects/:id/fund/order', ...customerLiveAuth, createProjectFundOrderController);
router.post('/projects/:id/fund/verify', ...customerLiveAuth, verifyProjectFundPaymentController);
router.post('/projects/:id/handover', ...customerLiveAuth, confirmHandoverController);

router.get('/stages/:stageId', ...customerLiveAuth, getStageForCustomerController);
router.post('/stages/:stageId/approve', ...customerLiveAuth, approveStageController);
router.post('/stages/:stageId/reject', ...customerLiveAuth, rejectStageController);

// ---------- Contractor (BRD W14–W17) ----------

router.get('/contractor/projects', ...contractorLiveAuth, listContractorProjectsController);
router.get('/contractor/earnings', ...contractorLiveAuth, contractorEarningsController);
router.get('/contractor/projects/:id', ...contractorLiveAuth, getContractorProjectController);
router.get('/contractor/projects/:id/video-calls', ...contractorLiveAuth, contractorProjectCalls.state);
router.post('/contractor/projects/:id/video-calls', ...contractorLiveAuth, contractorProjectCalls.start);
router.get('/contractor/projects/:id/video-calls/:callId', ...contractorLiveAuth, contractorProjectCalls.get);
router.post('/contractor/projects/:id/video-calls/:callId/end', ...contractorLiveAuth, contractorProjectCalls.end);
router.get('/contractor/projects/:id/daily-updates', ...contractorLiveAuth, listContractorDailyUpdatesController);
router.get('/contractor/projects/:id/materials', ...contractorLiveAuth, contractorMaterialsController);
router.post('/contractor/projects/:id/materials/:orderId/receive', ...contractorLiveAuth, contractorReceiveController);
router.get('/contractor/stages/:stageId', ...contractorLiveAuth, getStageForContractorController);
router.patch('/contractor/stages/:stageId/progress', ...contractorLiveAuth, updateStageProgressController);
router.post('/contractor/stages/:stageId/submit', ...contractorLiveAuth, submitStageController);

// ---------- Admin (BRD A5, A6, A7) ----------

router.get(
  '/admin/daily-updates',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminDailyBoardController,
);
router.patch(
  '/admin/daily-updates/:id',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  adminShowDailyUpdateController,
);
router.get(
  '/admin/projects/:id/daily-updates',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminListDailyUpdatesController,
);
router.get(
  '/admin/projects/:id/video-calls',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminProjectCallsController,
);
router.post(
  '/admin/projects/:id/video-calls/resolve',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  adminResolveProjectCallsController,
);
router.get(
  '/admin/projects/stats',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminProjectStatsController,
);
router.get(
  '/admin/projects',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminListProjectsController,
);
router.get(
  '/admin/projects/:id',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminGetProjectController,
);

// Intervention (BRD A6). Hold is NOT gated on the module being enabled: if
// construction is switched off mid-incident your team must still be able to
// stop a project.
router.post(
  '/admin/projects/:id/hold',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  adminHoldProjectController,
);
router.post(
  '/admin/projects/:id/resume',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  requireModuleEnabled,
  adminResumeProjectController,
);
router.post(
  '/admin/projects/:id/cancel',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  adminCancelProjectController,
);

/**
 * Money control (BRD A7). Deliberately behind `construction::payments` rather
 * than `construction::projects`: approving a release on a customer's behalf and
 * paying out retention are the two most consequential actions in the module, and
 * they should not come bundled with ordinary project access.
 */
router.put(
  '/admin/projects/:id/payment-plan',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminSetPaymentPlanController,
);
router.post(
  '/admin/stages/:stageId/payout',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminReleaseStagePayoutController,
);
router.post(
  '/admin/stages/:stageId/approve',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminApproveStageController,
);
router.post(
  '/admin/projects/:id/release-retention',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminReleaseRetentionController,
);
router.post(
  '/admin/projects/:id/reconcile',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  adminReconcileProjectController,
);
router.get(
  '/admin/projects/:id/ledger',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  adminGetProjectLedgerController,
);

// Cash Payment Routes (Customer, Contractor & Admin)
router.post('/projects/:id/cash-fund', ...customerLiveAuth, requestCashPaymentController);
router.get('/cash-requests', ...customerLiveAuth, listCustomerCashRequestsController);

router.post('/cash-requests/:requestId/cancel', ...customerLiveAuth, cancelCashPaymentController);
router.post(
  '/admin/cash-payments/:requestId/approve',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminApproveCashPaymentController,
);
router.post(
  '/admin/cash-payments/:requestId/reject',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminRejectCashPaymentController,
);

router.get(
  '/admin/cash-payments',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  adminListCashPaymentsController,
);

// ============================================================================
// PHASE 6 - transparency: documents (C19), messaging (C20), disputes (Q15),
// trust score (W18)
// ============================================================================

// ---------- Customer: documents (BRD C19) ----------
router.get('/projects/:id/documents', ...customerLiveAuth, listMyDocumentsController);
router.post('/projects/:id/documents', ...customerLiveAuth, addMyDocumentController);
router.get('/projects/:id/documents/readiness', ...customerLiveAuth, documentReadinessController);
router.get('/projects/:id/documents/:documentId/history', ...customerLiveAuth, myDocumentHistoryController);
router.post('/projects/:id/documents/:documentId/revoke', ...customerLiveAuth, revokeMyDocumentController);

// ---------- Customer: messages (BRD C20) ----------
router.get('/projects/:id/messages', ...customerLiveAuth, listMyMessagesController);
router.post('/projects/:id/messages', ...customerLiveAuth, sendMyMessageController);
router.get('/projects/:id/messages/unread', ...customerLiveAuth, myUnreadCountController);
router.post('/projects/:id/messages/read', ...customerLiveAuth, markMyMessagesReadController);
router.post('/projects/:id/messages/:messageId/retract', ...customerLiveAuth, retractMyMessageController);

// ---------- Customer: disputes (BRD Q15) ----------
router.get('/projects/:id/disputes', ...customerLiveAuth, listMyDisputesController);
router.post('/projects/:id/disputes', ...customerLiveAuth, raiseMyDisputeController);
router.get('/disputes/:disputeId', ...customerLiveAuth, getMyDisputeController);
router.post('/disputes/:disputeId/comments', ...customerLiveAuth, commentMyDisputeController);
router.post('/disputes/:disputeId/withdraw', ...customerLiveAuth, withdrawMyDisputeController);

// ---------- Contractor: documents ----------
router.get('/contractor/projects/:id/documents', ...contractorLiveAuth, listContractorDocumentsController);
router.post('/contractor/projects/:id/documents', ...contractorLiveAuth, addContractorDocumentController);
router.get('/contractor/projects/:id/documents/:documentId/history', ...contractorLiveAuth, contractorDocumentHistoryController);
router.post('/contractor/projects/:id/documents/:documentId/revoke', ...contractorLiveAuth, revokeContractorDocumentController);

// ---------- Contractor: messages ----------
router.get('/contractor/projects/:id/messages', ...contractorLiveAuth, listContractorMessagesController);
router.post('/contractor/projects/:id/messages', ...contractorLiveAuth, sendContractorMessageController);
router.get('/contractor/projects/:id/messages/unread', ...contractorLiveAuth, contractorUnreadCountController);
router.post('/contractor/projects/:id/messages/read', ...contractorLiveAuth, markContractorMessagesReadController);
router.post('/contractor/projects/:id/messages/:messageId/retract', ...contractorLiveAuth, retractContractorMessageController);

// ---------- Contractor: disputes ----------
router.get('/contractor/projects/:id/disputes', ...contractorLiveAuth, listContractorDisputesController);
router.post('/contractor/projects/:id/disputes', ...contractorLiveAuth, raiseContractorDisputeController);
router.get('/contractor/disputes/:disputeId', ...contractorLiveAuth, getContractorDisputeController);
router.post('/contractor/disputes/:disputeId/comments', ...contractorLiveAuth, commentContractorDisputeController);
router.post('/contractor/disputes/:disputeId/withdraw', ...contractorLiveAuth, withdrawContractorDisputeController);

// ---------- Contractor: own trust score (BRD W18) ----------
router.get('/contractor/score', ...contractorAuth, myScoreController);

// ---------- Admin: documents and messages ----------
router.get(
  '/admin/projects/:id/documents',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminListDocumentsController,
);
router.post(
  '/admin/projects/:id/documents',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  requireModuleEnabled,
  adminAddDocumentController,
);
router.get(
  '/admin/projects/:id/messages',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  adminListMessagesController,
);
router.post(
  '/admin/projects/:id/messages',
  ...adminAuth,
  checkPermission('construction::projects', 'edit'),
  requireModuleEnabled,
  adminSendMessageController,
);

// ---------- Admin: the dispute queue (BRD Q15) ----------
// Reading and triaging sit under `disputes`. RESOLVING sits under `payments`,
// because a resolution moves customer money - the same reasoning that keeps
// stage approval and retention release on the payments permission.
router.get(
  '/admin/disputes/stats',
  ...adminAuth,
  checkPermission('construction::disputes', 'view'),
  adminDisputeStatsController,
);
router.get(
  '/admin/disputes',
  ...adminAuth,
  checkPermission('construction::disputes', 'view'),
  adminListDisputesController,
);
router.get(
  '/admin/disputes/:disputeId',
  ...adminAuth,
  checkPermission('construction::disputes', 'view'),
  adminGetDisputeController,
);
router.post(
  '/admin/disputes/:disputeId/review',
  ...adminAuth,
  checkPermission('construction::disputes', 'edit'),
  adminStartReviewController,
);
router.post(
  '/admin/disputes/:disputeId/comments',
  ...adminAuth,
  checkPermission('construction::disputes', 'edit'),
  adminCommentDisputeController,
);
router.post(
  '/admin/disputes/:disputeId/withdraw',
  ...adminAuth,
  checkPermission('construction::disputes', 'edit'),
  adminWithdrawDisputeController,
);
router.post(
  '/admin/disputes/:disputeId/resolve',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  adminResolveDisputeController,
);

// ---------- Admin: trust score (BRD W18) ----------
router.post(
  '/admin/contractors/:contractorId/score/recalculate',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  adminRecalculateScoreController,
);
router.post(
  '/admin/scores/recalculate',
  ...adminAuth,
  checkPermission('construction::contractors', 'edit'),
  adminRecalculateAllScoresController,
);

// ============================================================================
// PHASE 7 - the office team: dashboard (A1), payment control (A7),
// reports (A9), activity record (A10)
// ============================================================================

// The numbers beside the sidebar entries. Counts only, no records, so any signed-in admin may read
// them; each entry is hidden anyway for an admin who cannot open that screen.
router.get('/admin/sidebar-counts', ...adminAuth, sidebarCountsController);

// ---------- A1 - the screen ops keeps open all day ----------
router.get(
  '/admin/dashboard',
  ...adminAuth,
  checkPermission('construction::reports', 'view'),
  dashboardController,
);

// ---------- A7 - oversight of every rupee held and released ----------
router.get(
  '/admin/payment-control',
  ...adminAuth,
  checkPermission('construction::payments', 'view'),
  paymentControlController,
);

// ---------- A9 - reports ----------
router.get(
  '/admin/reports/periods',
  ...adminAuth,
  checkPermission('construction::reports', 'view'),
  periodReportController,
);
router.get(
  '/admin/reports/contractors',
  ...adminAuth,
  checkPermission('construction::reports', 'view'),
  contractorReportController,
);
router.get(
  '/admin/reports/delays',
  ...adminAuth,
  checkPermission('construction::reports', 'view'),
  delayReportController,
);

// ---------- A10 - the permanent activity record ----------
// Read-only by construction of the storage layer: `platform_audit_logs` refuses
// updates and deletes, so there is deliberately no endpoint to amend it.
router.get(
  '/admin/activity',
  ...adminAuth,
  checkPermission('construction::reports', 'view'),
  activityLogController,
);
router.get(
  '/admin/projects/:id/activity',
  ...adminAuth,
  checkPermission('construction::projects', 'view'),
  projectActivityController,
);

// ---------- A6 - reassign the contractor ----------
// Sits on `payments` rather than `projects`: money already released stays with
// the outgoing contractor, so this decides who gets paid for the rest.
router.post(
  '/admin/projects/:id/reassign',
  ...adminAuth,
  checkPermission('construction::payments', 'edit'),
  requireModuleEnabled,
  adminReassignContractorController,
);

/**
 * Zones and professions, shared with AMC. Mounted here under the construction
 * permission keys; /amc/admin mounts the same handlers under the AMC ones.
 */
router.use('/admin', buildFieldOpsRoutes({
  zonesKey: 'construction::zones',
  professionsKey: 'construction::professions',
}));

export default router;
