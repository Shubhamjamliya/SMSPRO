import { sendResponse } from '../../../utils/response.js';
import * as memberships from '../services/amcMembership.service.js';
import {
  validateCreateMembershipDto,
  validateUpdateMembershipDto,
  validatePurchaseDto,
  validatePaymentDto,
} from '../validators/amcMembership.validator.js';
import { validateObjectId, validateStatusDto, validateCreateSubcategoryDto } from '../validators/amcCatalog.validator.js';
import { listZones } from '../../construction/services/serviceZone.service.js';
import * as catalog from '../services/amcCatalog.service.js';
import { wrap } from './amc.controller.js';

// ---------- Admin: membership plans (the Silver / Gold / Diamond boxes) ----------

export const listMembershipsController = wrap(async (req, res) => {
  const rows = await memberships.listMemberships({ status: req.query.status, search: req.query.search });
  return sendResponse(res, 200, 'AMC plans', { memberships: rows });
});

/** Categories the plan form can file a new service under (active ones only). */
export const membershipCategoriesController = wrap(async (req, res) => {
  const rows = await catalog.listCategories({ status: 'active' });
  return sendResponse(res, 200, 'AMC categories', {
    categories: rows.map((c) => ({ _id: c._id, name: c.name, icon: c.icon })),
  });
});

/** Zones the plan can be limited to. */
export const membershipZonesController = wrap(async (req, res) => {
  const { zones } = await listZones({ status: 'active', limit: 200 });
  return sendResponse(res, 200, 'Zones', {
    zones: zones.map((z) => ({ _id: z._id, name: z.name, city: z.city || '' })),
  });
});

/**
 * Create a service from inside the plan form. It is flagged membership-only, so it is
 * sold only as part of a plan and stays out of the customer catalogue.
 */
export const createMembershipServiceController = wrap(async (req, res) => {
  const data = validateCreateSubcategoryDto({ ...req.body, membershipOnly: true });
  const subcategory = await catalog.createSubcategory({ ...data, membershipOnly: true }, req.user);
  return sendResponse(res, 201, 'Service created', { subcategory });
});

export const getMembershipController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  return sendResponse(res, 200, 'AMC plan', { membership: await memberships.getMembership(id) });
});

export const createMembershipController = wrap(async (req, res) => {
  const membership = await memberships.createMembership(validateCreateMembershipDto(req.body), req.user);
  return sendResponse(res, 201, 'Plan created', { membership });
});

export const updateMembershipController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const current = await memberships.getMembership(id);
  const membership = await memberships.updateMembership(id, validateUpdateMembershipDto(req.body, current), req.user);
  return sendResponse(res, 200, 'Plan updated', { membership });
});

export const updateMembershipStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const { status } = validateStatusDto(req.body);
  const membership = await memberships.updateMembership(id, { status }, req.user);
  return sendResponse(res, 200, `Plan ${status}`, { membership });
});

export const deleteMembershipController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  return sendResponse(res, 200, 'Plan deleted', await memberships.deleteMembership(id, req.user));
});

// ---------- Admin: who has bought ----------

export const listSubscriptionsController = wrap(async (req, res) => {
  const result = await memberships.listSubscriptions(req.query);
  return sendResponse(res, 200, 'AMC members', result);
});

export const getSubscriptionController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'member plan id');
  return sendResponse(res, 200, 'AMC member', { subscription: await memberships.getSubscription(id) });
});

// ---------- Customer ----------

/**
 * `lat`/`lng` are the customer's service address pin. Absent (NaN), nothing is
 * filtered — until a location is chosen, the full set beats a blank screen.
 */
const pin = (req) => ({ lat: Number(req.query.lat), lng: Number(req.query.lng) });

export const customerMembershipsController = wrap(async (req, res) => {
  const rows = await memberships.listCustomerMemberships(pin(req));
  return sendResponse(res, 200, 'AMC plans', { memberships: rows });
});

export const customerMembershipController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const membership = await memberships.getCustomerMembership(id, pin(req));
  return sendResponse(res, 200, 'AMC plan', { membership });
});

/** Start buying: answers with the pending purchase and the Razorpay checkout to open. */
export const purchaseMembershipController = wrap(async (req, res) => {
  const result = await memberships.purchaseMembership(req.user.userId, validatePurchaseDto(req.body));
  return sendResponse(res, 201, 'Plan saved. Complete the payment to start your cover.', result);
});

export const mySubscriptionsController = wrap(async (req, res) => {
  const subscriptions = await memberships.listMySubscriptions(req.user.userId);
  return sendResponse(res, 200, 'My AMC plans', { subscriptions });
});

export const mySubscriptionController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const subscription = await memberships.getMySubscription(req.user.userId, id);
  return sendResponse(res, 200, 'My AMC plan', { subscription });
});

export const cancelMySubscriptionController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const subscription = await memberships.cancelMyUnpaidSubscription(req.user.userId, id, req.body?.reason);
  return sendResponse(res, 200, 'Booking cancelled', { subscription });
});

export const subscriptionPaymentController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  return sendResponse(res, 200, 'Payment', await memberships.getPaymentCheckout(req.user.userId, id));
});

export const verifySubscriptionPaymentController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'plan id');
  const payload = validatePaymentDto(req.body);
  const subscription = await memberships.confirmMembershipPayment(
    id,
    {
      orderId: payload.razorpayOrderId,
      paymentId: payload.razorpayPaymentId,
      signature: payload.razorpaySignature,
    },
    { customerId: req.user.userId },
  );
  return sendResponse(res, 200, 'Payment confirmed. Your plan is active.', { subscription });
});
