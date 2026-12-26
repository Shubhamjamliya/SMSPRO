import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { ValidationError, AuthError } from '../../../core/auth/errors.js';
import * as account from '../services/supplierAuth.service.js';
import * as orders from '../services/supplierOrder.service.js';
import { orderPdfFor } from '../services/supplierOrderDocument.service.js';
import { dismissAllInbox, listInbox, markInboxRead } from '../services/notify.service.js';
import { getOwnEnquiry, listOwnEnquiries, replyAsSupplier } from '../services/supplierDispatch.service.js';
import { acceptOffer, declineOffer, listOffers } from '../services/firstAccept.service.js';
import { confirmOwnPrices, listOwnPrices, saveOwnPrices } from '../services/supplierPrice.service.js';
import { getOwnWallet, requestWithdrawal } from '../services/supplierWallet.service.js';
import { validateDeliveryDto, validateWithdrawalDto, validateSupplierSelfDto, validateBillDto, validateEnquiryReplyDto, validateOwnPricesDto } from '../validators/supplier.validator.js';
import { validateObjectId, validateReasonDto } from '../validators/shared.validator.js';

/** The Material Supplier app. Every order query is limited to `req.supplier`, set by the guard. */
const wrap = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof ValidationError || error instanceof AuthError) return sendError(res, error.statusCode, error.message);
    return next(error);
  }
});
const orderId = (req) => validateObjectId(req.params.orderId, 'order id');

export const supplierRequestOtpController = wrap(async (req, res) => (
  sendResponse(res, 200, 'OTP sent', await account.requestSupplierOtp(req.body?.phone))));
export const supplierVerifyOtpController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Signed in', await account.verifySupplierOtp(req.body?.phone, String(req.body?.otp || '').trim()))));
export const supplierLogoutController = wrap(async (req, res) => {
  await account.endSupplierSession(req.user.userId, req.body?.refreshToken);
  return sendResponse(res, 200, 'Signed out');
});
export const supplierMeController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Your account', { supplier: await account.getSupplierProfile(req.supplier.id) })));
export const supplierOptionsController = wrap(async (_req, res) => (
  sendResponse(res, 200, 'Options', await account.getSupplierOptions())));
export const supplierRegisterController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Sent for approval', {
    supplier: await account.submitRegistration(req.supplier.id, validateSupplierSelfDto(req.body, { full: true })),
  })));
export const supplierProfileController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Saved', { supplier: await account.updateOwnProfile(req.supplier.id, validateSupplierSelfDto(req.body)) })));

export const supplierPricesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Your prices', await listOwnPrices(req.supplier.id))));
export const supplierSavePricesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Prices sent', await saveOwnPrices(req.supplier.id, validateOwnPricesDto(req.body)))));
export const supplierConfirmPricesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Prices confirmed', await confirmOwnPrices(req.supplier.id))));

export const supplierListOrdersController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Your orders', { orders: await orders.listOwnOrders(req.supplier.id) })));
export const supplierGetOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order', { order: await orders.getOwnOrder(req.supplier.id, orderId(req)) })));
export const supplierAcceptOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order accepted', { order: await orders.acceptAsSupplier(req.supplier, orderId(req)) })));
export const supplierRejectOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order declined', {
    order: await orders.rejectAsSupplier(req.supplier, orderId(req), validateReasonDto(req.body, { required: true, label: 'reason' })),
  })));
export const supplierDispatchOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Marked as sent', {
    order: await orders.dispatchAsSupplier(req.supplier, orderId(req), String(req.body?.note || '').trim().slice(0, 300)),
  })));
export const supplierAddBillController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Bill added', { order: await orders.addBillAsSupplier(req.supplier, orderId(req), validateBillDto(req.body)) })));
export const supplierOrderPdfOwnController = wrap(async (req, res) => {
  await orders.assertSupplierMayPrint(req.supplier.id, orderId(req));
  const { buffer, number } = await orderPdfFor(orderId(req));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${number}.pdf"`);
  return res.send(buffer);
});

export const supplierInboxController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Notifications', await listInbox(req.supplier.id, 'MATERIAL_SUPPLIER'))));
export const supplierInboxReadController = wrap(async (req, res) => {
  const id = req.body?.id ? validateObjectId(req.body.id, 'notification id') : null;
  return sendResponse(res, 200, 'Notifications updated', await markInboxRead(req.supplier.id, id, 'MATERIAL_SUPPLIER'));
});
export const supplierInboxClearController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Notifications cleared', await dismissAllInbox(req.supplier.id, 'MATERIAL_SUPPLIER'))));

const offerId = (req) => validateObjectId(req.params.offerId, 'order id');
export const supplierOffersController = wrap(async (req, res) => (
  sendResponse(res, 200, 'New orders', { offers: await listOffers(req.supplier.id) })));
export const supplierAcceptOfferController = wrap(async (req, res) => {
  const lines = Array.isArray(req.body?.lines) ? [...new Set(req.body.lines.map(Number))] : [];
  return sendResponse(res, 200, 'The order is yours', await acceptOffer(req.supplier, offerId(req), lines));
});
export const supplierDeclineOfferController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Declined', await declineOffer(req.supplier, offerId(req)))));

const enquiryId = (req) => validateObjectId(req.params.enquiryId, 'price request id');
export const supplierListEnquiriesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Price requests', { enquiries: await listOwnEnquiries(req.supplier.id) })));
export const supplierGetEnquiryController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Price request', { enquiry: await getOwnEnquiry(req.supplier.id, enquiryId(req)) })));
export const supplierReplyEnquiryController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Answer sent', { enquiry: await replyAsSupplier(req.supplier.id, enquiryId(req), validateEnquiryReplyDto(req.body)) })));

export const supplierDeliverController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Delivery confirmed', { order: await orders.deliverAsSupplier(req.supplier, orderId(req), validateDeliveryDto(req.body)) })));
export const supplierWalletController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Your wallet', await getOwnWallet(req.supplier.id))));
export const supplierWithdrawController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Request sent', { withdrawal: await requestWithdrawal(req.supplier.id, validateWithdrawalDto(req.body)) })));
