import { sendResponse } from '../../../utils/response.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { fileMatchesMime } from '../../uploads/utils/fileSignature.js';
import * as jobs from '../services/amcMembershipJobs.service.js';
import * as visits from '../services/amcMembershipVisits.service.js';
import * as bookings from '../services/amcPlanBooking.service.js';
import * as addons from '../services/amcAddon.service.js';
import { validateObjectId } from '../validators/amcCatalog.validator.js';
import { validateBookingDto, validatePaymentDto } from '../validators/amcMembership.validator.js';
import { wrap } from './amc.controller.js';

const id = (req, key = 'id') => validateObjectId(req.params[key], key);

// ---------- Customer ----------

export const myPlanExtrasController = wrap(async (req, res) => {
  // A plan whose set-up was interrupted repairs itself the next time it is opened.
  await visits.customerPlanExtras(req.user.userId, id(req));
  await visits.setUpSubscription(req.params.id);
  return sendResponse(res, 200, 'Plan visits', await visits.customerPlanExtras(req.user.userId, req.params.id));
});

export const duePaymentController = wrap(async (req, res) => sendResponse(
  res, 200, 'Payment', await visits.getDueCheckout(req.user.userId, id(req), id(req, 'dueId')),
));

export const verifyDuePaymentController = wrap(async (req, res) => {
  const dto = validatePaymentDto(req.body);
  const result = await visits.confirmDuePayment(
    id(req),
    id(req, 'dueId'),
    { orderId: dto.razorpayOrderId, paymentId: dto.razorpayPaymentId, signature: dto.razorpaySignature },
    { customerId: req.user.userId },
  );
  return sendResponse(res, 200, 'Payment received', result);
});

export const planCheckoutController = wrap(async (req, res) => {
  const type = req.query.type === 'inspection' ? 'inspection' : 'direct';
  const plan = await bookings.getPlanCheckout(id(req), type, { lat: req.query.lat, lng: req.query.lng });
  return sendResponse(res, 200, 'Plan', { plan });
});

export const bookPlanController = wrap(async (req, res) => {
  const { type, ...dto } = validateBookingDto(req.body);
  return sendResponse(res, 201, 'Booking saved', await bookings.bookPlan(req.user.userId, id(req), type, dto));
});

export const acceptQuoteController = wrap(async (req, res) => sendResponse(
  res, 200, 'Payment', await bookings.acceptQuote(req.user.userId, id(req)),
));

export const declineQuoteController = wrap(async (req, res) => sendResponse(
  res, 200, 'Price declined', await bookings.declineQuote(req.user.userId, id(req)),
));

export const sendQuoteController = wrap(async (req, res) => {
  const { price, addons, deductFee, note } = req.body || {};
  await bookings.sendQuote(id(req), { price, addons, deductFee: deductFee === true, note }, extractPerformer(req.user));
  return sendResponse(res, 200, 'Price sent to the customer', {});
});

// ---------- Add-ons ----------

export const listAddonsController = wrap(async (_req, res) => sendResponse(res, 200, 'Add-ons', { addons: await addons.listAddons() }));
export const createAddonController = wrap(async (req, res) => sendResponse(res, 201, 'Add-on saved', { addon: await addons.createAddon(req.body) }));
export const updateAddonController = wrap(async (req, res) => sendResponse(res, 200, 'Add-on saved', { addon: await addons.updateAddon(id(req), req.body) }));
export const removeAddonController = wrap(async (req, res) => {
  await addons.removeAddon(id(req));
  return sendResponse(res, 200, 'Add-on removed', {});
});
export const visitAddonOptionsController = wrap(async (req, res) => sendResponse(
  res, 200, 'Add-ons', await visits.contractorAddonOptions(req.contractorId, id(req)),
));

// ---------- Contractor ----------

export const contractorJobsController = wrap(async (req, res) => {
  await jobs.advanceExpiredOffers();
  const [offers, rows, zone] = await Promise.all([
    jobs.listContractorOffers(req.contractorId),
    visits.listContractorVisits(req.contractorId),
    jobs.getContractorZoneInfo(req.contractorId),
  ]);
  return sendResponse(res, 200, 'AMC jobs', { offers, visits: rows, zone });
});

export const acceptOfferController = wrap(async (req, res) => sendResponse(
  res, 200, 'Job accepted', await jobs.acceptOffer(req.contractorId, id(req), id(req, 'offerId')),
));

export const rejectOfferController = wrap(async (req, res) => sendResponse(
  res, 200, 'Job declined', await jobs.rejectOffer(req.contractorId, id(req), id(req, 'offerId')),
));

export const visitPhotoController = wrap(async (req, res) => {
  if (!req.file?.buffer || !fileMatchesMime(req.file.buffer, req.file.mimetype)) {
    throw new ValidationError('Add a photo (JPG, PNG, WEBP or HEIC)');
  }
  const result = await visits.addVisitPhoto(req.contractorId, id(req), String(req.body?.kind || ''), req.file);
  return sendResponse(res, 201, 'Photo added', result);
});

export const startMembershipVisitController = wrap(async (req, res) => {
  await visits.startVisit(req.contractorId, id(req), { otp: req.body?.otp });
  return sendResponse(res, 200, 'Visit started', {});
});

export const completeMembershipVisitController = wrap(async (req, res) => {
  const { note, addons, needsOffice } = req.body || {};
  const done = await visits.completeVisit(req.contractorId, id(req), { note, addons, needsOffice: needsOffice === true });
  const priceSent = done.inspecting ? await bookings.autoQuote(done.subscriptionId) : false;
  return sendResponse(res, 200, 'Visit completed', { priceSent });
});

export const requestZoneController = wrap(async (req, res) => sendResponse(
  res, 200, 'Request sent', await jobs.requestZoneChange(req.contractorId, req.body || {}),
));

// ---------- Office ----------

export const adminPlanExtrasController = wrap(async (req, res) => {
  // Also moves the search for a contractor along (it ends in advanceDispatch).
  await visits.setUpSubscription(id(req));
  return sendResponse(res, 200, 'Plan work', await visits.adminPlanExtras(req.params.id));
});

export const assignableController = wrap(async (req, res) => sendResponse(
  res, 200, 'Contractors', { contractors: await jobs.listAssignable(id(req), id(req, 'subcategoryId')) },
));

export const adminAssignController = wrap(async (req, res) => {
  const contractorId = validateObjectId(req.body?.contractorId, 'contractor');
  await jobs.adminAssign(id(req), id(req, 'subcategoryId'), contractorId, extractPerformer(req.user));
  return sendResponse(res, 200, 'Contractor assigned', {});
});

export const refundServiceController = wrap(async (req, res) => sendResponse(
  res, 200, 'Refunded to wallet',
  await jobs.refundService(id(req), id(req, 'subcategoryId'), { reason: req.body?.reason }, extractPerformer(req.user)),
));

export const scheduleVisitController = wrap(async (req, res) => {
  await visits.scheduleVisit(id(req), { date: req.body?.date }, extractPerformer(req.user));
  return sendResponse(res, 200, 'Visit scheduled', {});
});

export const adminCompleteVisitController = wrap(async (req, res) => {
  await visits.adminCompleteVisit(id(req), { note: req.body?.note }, extractPerformer(req.user));
  return sendResponse(res, 200, 'Visit completed', {});
});

export const zoneAttentionController = wrap(async (req, res) => sendResponse(res, 200, 'Zones', await jobs.listZoneAttention()));

export const setContractorZoneController = wrap(async (req, res) => {
  await jobs.setContractorZone(id(req), validateObjectId(req.body?.zoneId, 'zone'), extractPerformer(req.user));
  return sendResponse(res, 200, 'Zone assigned', {});
});

export const decideZoneRequestController = wrap(async (req, res) => {
  await jobs.decideZoneRequest(id(req), req.body?.approve === true, extractPerformer(req.user));
  return sendResponse(res, 200, 'Saved', {});
});
