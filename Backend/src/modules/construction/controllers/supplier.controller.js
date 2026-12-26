import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { ValidationError } from '../../../core/auth/errors.js';
import * as suppliers from '../services/supplier.service.js';
import * as orders from '../services/supplierOrder.service.js';
import * as prices from '../services/supplierPrice.service.js';
import * as sourcing from '../services/supplierDispatch.service.js';
import * as wallet from '../services/supplierWallet.service.js';
import * as delivery from '../services/supplierDelivery.service.js';
import { addBookingPayment, voidBookingPayment } from '../services/material.service.js';
import { orderPdfFor } from '../services/supplierOrderDocument.service.js';
import {
  validateCreateSupplierDto, validateUpdateSupplierDto, validateOrderDto, validateReceiptDto, validatePaymentDto, validateBillDto, validateEnquiryReplyDto, validatePriceDecisionDto,
  validatePayoutDto, validateComplaintDto, validateComplaintDecisionDto,
} from '../validators/supplier.validator.js';
import { validateObjectId, validateReasonDto } from '../validators/shared.validator.js';

const wrap = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof ValidationError) return sendError(res, error.statusCode || 400, error.message);
    return next(error);
  }
});

const sourceOf = (req) => {
  const type = { projects: 'project', 'material-requests': 'material_request' }[req.params.source];
  if (!type) throw new ValidationError('Unknown job');
  return [type, validateObjectId(req.params.id, 'job id')];
};
const orderId = (req) => validateObjectId(req.params.orderId, 'order id');
const note = (req) => ({ note: String(req.body?.note || '').trim().slice(0, 300) });

// ---------- Suppliers ----------

export const listSuppliersController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Suppliers', { suppliers: await suppliers.listSuppliers(req.query) })));
export const createSupplierController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Supplier added', { supplier: await suppliers.createSupplier(validateCreateSupplierDto(req.body), req.user) })));
export const updateSupplierController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'supplier id');
  return sendResponse(res, 200, 'Supplier saved', { supplier: await suppliers.updateSupplier(id, validateUpdateSupplierDto(req.body), req.user) });
});
export const deleteSupplierController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'supplier id');
  return sendResponse(res, 200, 'Supplier deleted', await suppliers.deleteSupplier(id, req.user));
});

// ---------- Suppliers' price lists ----------

export const listSupplierPricesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Supplier prices', await prices.listForOffice(String(req.query.status || 'waiting')))));
export const decideSupplierPricesController = wrap(async (req, res) => {
  const data = validatePriceDecisionDto(req.body);
  return sendResponse(res, 200, data.approve ? 'Approved' : 'Not approved', await prices.decidePrices(data, req.user));
});
export const stopSupplierPriceController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Price no longer used', await prices.stopPrice(
    validateObjectId(req.params.id, 'price id'), validateReasonDto(req.body, { required: true, label: 'reason' }), req.user,
  ))));

// ---------- Orders (office) ----------

export const supplyBoardController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Company materials', await orders.getSupplyBoard(...sourceOf(req)))));
export const supplierChoicesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Suppliers', { suppliers: await orders.listSupplierChoices(...sourceOf(req)) })));
export const createSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Order saved as a draft', { order: await orders.createOrder(...sourceOf(req), validateOrderDto(req.body), req.user) })));
export const listSupplierOrdersController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Supplier orders', { orders: await orders.listOrders(req.query) })));
export const getSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Supplier order', await orders.getOrder(orderId(req)))));
export const updateSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order saved', { order: await orders.updateOrder(orderId(req), validateOrderDto(req.body), req.user) })));
export const supplierOrderPdfController = wrap(async (req, res) => {
  const { buffer, number } = await orderPdfFor(orderId(req));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${number}.pdf"`);
  return res.send(buffer);
});
export const sendSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order marked as sent', { order: await orders.markSent(orderId(req), req.user) })));
export const confirmSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order confirmed', { order: await orders.markConfirmed(orderId(req), note(req), req.user) })));
export const dispatchSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Order dispatched', { order: await orders.markDispatched(orderId(req), note(req), req.user) })));
export const receiveSupplierOrderController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Delivery recorded', { order: await orders.receiveByOffice(orderId(req), validateReceiptDto(req.body), req.user) })));
export const stopSupplierOrderController = wrap(async (req, res) => {
  const reason = validateReasonDto(req.body, { required: true, label: 'reason' });
  return sendResponse(res, 200, 'Order stopped', { order: await orders.stopOrder(orderId(req), String(req.body?.status || ''), reason, req.user) });
});
export const addSupplierPaymentController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Payment recorded', { order: await orders.addPayment(orderId(req), validatePaymentDto(req.body), req.user) })));
export const voidSupplierPaymentController = wrap(async (req, res) => {
  const paymentId = validateObjectId(req.params.paymentId, 'payment id');
  const reason = validateReasonDto(req.body, { required: true, label: 'reason' });
  return sendResponse(res, 200, 'Payment struck out', { order: await orders.voidPayment(orderId(req), paymentId, reason, req.user) });
});
export const addSupplierBillController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Bill added', { order: await orders.addBillByOffice(orderId(req), validateBillDto(req.body), req.user) })));
export const cancellationMaterialController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Material to settle', await orders.cancellationMaterial(validateObjectId(req.params.id, 'project id')))));

// ---------- Contractor ----------

export const contractorMaterialsController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Materials', await orders.getContractorMaterials(req.contractorId, validateObjectId(req.params.id, 'project id')))));
export const contractorReceiveController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Delivery confirmed', await orders.receiveByContractor(
    req.contractorId, validateObjectId(req.params.id, 'project id'), orderId(req), validateReceiptDto(req.body), req.user,
  ))));

// ---------- Prices from suppliers, and money from the customer, on a material booking ----------

const requestId = (req) => validateObjectId(req.params.id, 'request id');
export const getSourcingController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Supplier prices', await sourcing.getSourcing(requestId(req)))));
export const askSuppliersController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Suppliers asked', await sourcing.askMoreSuppliers(requestId(req)))));
export const officeReplyController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Price saved', await sourcing.replyByOffice(validateObjectId(req.params.enquiryId, 'price request id'), validateEnquiryReplyDto(req.body)))));
export const addBookingPaymentController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Payment recorded', { request: await addBookingPayment(requestId(req), validatePaymentDto(req.body), req.user) })));
export const voidBookingPaymentController = wrap(async (req, res) => {
  const reason = validateReasonDto(req.body, { required: true, label: 'reason' });
  const paymentId = validateObjectId(req.params.paymentId, 'payment id');
  return sendResponse(res, 200, 'Payment struck out', { request: await voidBookingPayment(requestId(req), paymentId, reason, req.user) });
});

// ---------- Delivery codes and complaints (customer) ----------

export const listDeliveriesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Deliveries', { deliveries: await delivery.listDeliveries(req.user.userId, requestId(req)) })));
export const renewDeliveryCodeController = wrap(async (req, res) => (
  sendResponse(res, 200, 'New code', { deliveries: await delivery.renewCode(req.user.userId, requestId(req), orderId(req)) })));
export const deliveryComplaintController = wrap(async (req, res) => (
  sendResponse(res, 201, 'Complaint sent', { deliveries: await delivery.complain(req.user.userId, requestId(req), orderId(req), validateComplaintDto(req.body)) })));

// ---------- Supplier withdrawals and complaints (office) ----------

const withdrawalId = (req) => validateObjectId(req.params.id, 'request id');
export const listWithdrawalsController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Withdrawals', {
    withdrawals: await wallet.listWithdrawals(String(req.query.status || 'open')),
    complaints: await delivery.listComplaints(),
  })));
export const checkWithdrawalBankController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Bank details checked', await wallet.markBankChecked(withdrawalId(req), String(req.body?.bankKey || ''), req.user))));
export const approveWithdrawalController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Approved', await wallet.approveWithdrawal(withdrawalId(req), req.user))));
export const payWithdrawalController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Recorded as paid', await wallet.payWithdrawal(withdrawalId(req), validatePayoutDto(req.body), req.user))));
export const rejectWithdrawalController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Rejected', await wallet.rejectWithdrawal(withdrawalId(req), validateReasonDto(req.body, { required: true, label: 'reason' }), req.user))));
export const resolveComplaintController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Complaint closed', await delivery.resolveComplaint(orderId(req), validateComplaintDecisionDto(req.body), req.user))));
