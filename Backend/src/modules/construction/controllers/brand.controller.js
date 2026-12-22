import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { ValidationError } from '../../../core/auth/errors.js';
import * as brands from '../services/brand.service.js';
import { validateCreateBrandDto, validateUpdateBrandDto } from '../validators/material.validator.js';
import { validateObjectId } from '../validators/catalog.validator.js';

const wrap = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof ValidationError) return sendError(res, error.statusCode || 400, error.message);
    return next(error);
  }
});

export const listBrandsController = wrap(async (req, res) => {
  const rows = await brands.listBrands(req.query);
  return sendResponse(res, 200, 'Brands', { brands: rows });
});

export const createBrandController = wrap(async (req, res) => {
  const brand = await brands.createBrand(validateCreateBrandDto(req.body), req.user);
  return sendResponse(res, 201, 'Brand created', { brand });
});

export const updateBrandController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'brand id');
  const brand = await brands.updateBrand(id, validateUpdateBrandDto(req.body), req.user);
  return sendResponse(res, 200, 'Brand updated', { brand });
});

export const deleteBrandController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'brand id');
  const result = await brands.deleteBrand(id, req.user);
  return sendResponse(res, 200, 'Brand deleted', result);
});
