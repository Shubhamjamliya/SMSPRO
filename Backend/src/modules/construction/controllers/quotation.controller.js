import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { ValidationError } from '../../../core/auth/errors.js';
import * as quotation from '../services/quotation.service.js';
import { quotationPdfFor } from '../services/quotationDocument.service.js';
import { validateCreateQuoteItemDto, validateRateListDto, validateRecipeListDto, validateUpdateQuoteItemDto } from '../validators/quotation.validator.js';
import { validateObjectId, validateStatusDto } from '../validators/catalog.validator.js';

const wrap = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof ValidationError) return sendError(res, error.statusCode || 400, error.message);
    if (error?.name === 'ValidationError') {
      const first = error.errors ? Object.values(error.errors)[0] : null;
      return sendError(res, 400, first?.message || error.message || 'Invalid data');
    }
    return next(error);
  }
});

export const listQuoteItemsController = wrap(async (req, res) => {
  const [items, groups] = await Promise.all([
    quotation.listQuoteItems(req.query),
    quotation.listQuoteItemGroups(),
  ]);
  return sendResponse(res, 200, 'Rate card', { items, groups });
});

export const createQuoteItemController = wrap(async (req, res) => {
  const item = await quotation.createQuoteItem(validateCreateQuoteItemDto(req.body), req.user);
  return sendResponse(res, 201, 'Rate card item created', { item });
});

export const importRateListController = wrap(async (req, res) => {
  const result = await quotation.importRateList(validateRateListDto(req.body), req.user);
  return sendResponse(res, 200, 'Rate list imported', result);
});

export const importRecipesController = wrap(async (req, res) => (
  sendResponse(res, 200, 'Recipes imported', await quotation.importRecipes(validateRecipeListDto(req.body), req.user))));

export const updateQuoteItemController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'item id');
  const item = await quotation.updateQuoteItem(id, validateUpdateQuoteItemDto(req.body), req.user);
  return sendResponse(res, 200, 'Rate card item updated', { item });
});

export const updateQuoteItemStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'item id');
  const { status } = validateStatusDto(req.body);
  const item = await quotation.updateQuoteItem(id, { status }, req.user);
  return sendResponse(res, 200, `Item ${status === 'active' ? 'activated' : 'deactivated'}`, { item });
});

export const deleteQuoteItemController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'item id');
  const result = await quotation.deleteQuoteItem(id, req.user);
  return sendResponse(res, 200, 'Rate card item deleted', result);
});

export const getQuotationConfigController = wrap(async (req, res) => {
  const segment = typeof req.query.segment === 'string' ? req.query.segment : '';
  const requestId = typeof req.query.requestId === 'string' ? req.query.requestId : '';
  const config = await quotation.getQuotationConfig(segment, requestId);
  return sendResponse(res, 200, 'Quotation builder', config);
});

const sendPdf = (res, { buffer, number }) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${number}.pdf"`);
  res.setHeader('Content-Length', buffer.length);
  return res.end(buffer);
};

/** The customer's own quotation as a PDF. */
export const customerQuotationPdfController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendPdf(res, await quotationPdfFor(id, { customerId: req.user.userId }));
});

/** Any request's quotation, for the office. */
export const adminQuotationPdfController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendPdf(res, await quotationPdfFor(id));
});
