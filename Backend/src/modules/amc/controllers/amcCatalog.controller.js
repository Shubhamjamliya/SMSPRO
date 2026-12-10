import { sendResponse } from '../../../utils/response.js';
import * as catalog from '../services/amcCatalog.service.js';
import { wrap } from './amc.controller.js';
import {
  validateObjectId,
  validateStatusDto,
  validateCreateCategoryDto,
  validateUpdateCategoryDto,
  validateCreateSubcategoryDto,
  validateUpdateSubcategoryDto,
  validateCreatePlanDto,
  validateUpdatePlanDto,
} from '../validators/amcCatalog.validator.js';

/**
 * The AMC catalogue API — Category -> Subcategory -> Plan.
 *
 * The admin half is plain CRUD. The customer half returns only live rows, shaped for
 * the screens that read them, and never exposes anything the office uses internally.
 */

// ---------- Admin: categories ----------

export const listCategoriesController = wrap(async (req, res) => {
  const categories = await catalog.listCategories({ status: req.query.status, search: req.query.search });
  return sendResponse(res, 200, 'AMC categories', { categories });
});

export const getCategoryController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'category id');
  return sendResponse(res, 200, 'AMC category', { category: await catalog.getCategory(id) });
});

export const createCategoryController = wrap(async (req, res) => {
  const category = await catalog.createCategory(validateCreateCategoryDto(req.body), req.user);
  return sendResponse(res, 201, 'Category created', { category });
});

export const updateCategoryController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'category id');
  const category = await catalog.updateCategory(id, validateUpdateCategoryDto(req.body), req.user);
  return sendResponse(res, 200, 'Category updated', { category });
});

export const updateCategoryStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'category id');
  const { status } = validateStatusDto(req.body);
  const category = await catalog.updateCategory(id, { status }, req.user);
  return sendResponse(res, 200, `Category ${status}`, { category });
});

export const deleteCategoryController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'category id');
  return sendResponse(res, 200, 'Category deleted', await catalog.deleteCategory(id, req.user));
});

// ---------- Admin: subcategories (the services inside a category) ----------

export const listSubcategoriesController = wrap(async (req, res) => {
  const subcategories = await catalog.listSubcategories({
    categoryId: req.query.categoryId ? validateObjectId(req.query.categoryId, 'category id') : undefined,
    status: req.query.status,
    search: req.query.search,
  });
  return sendResponse(res, 200, 'AMC services', { subcategories });
});

export const getSubcategoryController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  return sendResponse(res, 200, 'AMC service', { subcategory: await catalog.getSubcategory(id) });
});

export const createSubcategoryController = wrap(async (req, res) => {
  const subcategory = await catalog.createSubcategory(validateCreateSubcategoryDto(req.body), req.user);
  return sendResponse(res, 201, 'Service created', { subcategory });
});

export const updateSubcategoryController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  const subcategory = await catalog.updateSubcategory(id, validateUpdateSubcategoryDto(req.body), req.user);
  return sendResponse(res, 200, 'Service updated', { subcategory });
});

export const updateSubcategoryStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  const { status } = validateStatusDto(req.body);
  const subcategory = await catalog.updateSubcategory(id, { status }, req.user);
  return sendResponse(res, 200, `Service ${status}`, { subcategory });
});

export const deleteSubcategoryController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  return sendResponse(res, 200, 'Service deleted', await catalog.deleteSubcategory(id, req.user));
});

// ---------- Admin: plans ----------

export const listPlansController = wrap(async (req, res) => {
  const plans = await catalog.listPlans({
    subcategoryId: req.query.subcategoryId ? validateObjectId(req.query.subcategoryId, 'service id') : undefined,
    categoryId: req.query.categoryId ? validateObjectId(req.query.categoryId, 'category id') : undefined,
    status: req.query.status,
    search: req.query.search,
  });
  return sendResponse(res, 200, 'AMC plans', { plans });
});

export const getPlanController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  return sendResponse(res, 200, 'AMC plan', { plan: await catalog.getPlan(id) });
});

export const createPlanController = wrap(async (req, res) => {
  const plan = await catalog.createPlan(validateCreatePlanDto(req.body), req.user);
  return sendResponse(res, 201, 'Plan created', { plan });
});

/**
 * A partial update is validated against the STORED plan, so turning off the last way
 * to buy is caught even when the request carries only that one field.
 */
export const updatePlanController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const current = await catalog.getPlan(id);
  const plan = await catalog.updatePlan(id, validateUpdatePlanDto(req.body, current), req.user);
  return sendResponse(res, 200, 'Plan updated', { plan });
});

export const updatePlanStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const { status } = validateStatusDto(req.body);
  const plan = await catalog.updatePlan(id, { status }, req.user);
  return sendResponse(res, 200, `Plan ${status}`, { plan });
});

export const deletePlanController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  return sendResponse(res, 200, 'Plan deleted', await catalog.deletePlan(id, req.user));
});

// ---------- Customer ----------

/**
 * `lat`/`lng` are the customer's service address pin. Absent, nothing is filtered —
 * the app sends them once a location is chosen, and until then the full catalogue
 * is better than a blank screen.
 */
const pin = (req) => ({ lat: Number(req.query.lat), lng: Number(req.query.lng) });

export const customerCategoriesController = wrap(async (req, res) => {
  const categories = await catalog.listCustomerCategories(pin(req));
  return sendResponse(res, 200, 'AMC categories', { categories });
});

export const customerCategoryController = wrap(async (req, res) => {
  const data = await catalog.getCustomerCategory(req.params.slug, pin(req));
  return sendResponse(res, 200, 'AMC category', data);
});

export const customerSubcategoryController = wrap(async (req, res) => {
  const data = await catalog.getCustomerSubcategory(req.params.slug, { categorySlug: req.query.category, ...pin(req) });
  return sendResponse(res, 200, 'AMC service', data);
});

export const customerPlanController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const plan = await catalog.getCustomerPlan(id);
  if (!plan) return sendResponse(res, 404, 'That plan is no longer available', { plan: null });
  return sendResponse(res, 200, 'AMC plan', { plan });
});
