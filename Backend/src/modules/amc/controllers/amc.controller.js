import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { ValidationError } from '../../../core/auth/errors.js';
import * as amc from '../services/amc.service.js';
import * as amcQuotes from '../services/amcQuote.service.js';
import * as amcVisits from '../services/amcVisit.service.js';
import * as cashPayments from '../../construction/services/cashPayment.service.js';
import * as contractorAdmin from '../../construction/services/contractorAdmin.service.js';
import { getSettings, updateSettings } from '../../construction/services/settings.service.js';
import { nextGstHistory } from '../services/amcFinance.service.js';
import { getAmcDashboard } from '../services/amcDashboard.service.js';
import { contractorSummary } from '../services/amcPayout.service.js';
import { DEFAULT_AMC_TERMS } from '../services/amcQuote.service.js';
import { DEFAULT_AMC_CONTENT, resolveContent, getCustomerContent } from '../services/amcContent.service.js';
import * as packageRequests from '../../construction/services/packageRequest.service.js';
import * as visits from '../../construction/services/packageVisit.service.js';
import { PackageRequest } from '../../construction/models/packageRequest.model.js';
import { validatePackageRequestDto } from '../../construction/validators/packageRequest.validator.js';
import {
  validateCreateServiceDto,
  validateUpdateServiceDto,
  validateCreatePackageDto,
  validateUpdatePackageDto,
} from '../validators/amc.validator.js';
import { validateObjectId, validateStatusDto } from '../../construction/validators/catalog.validator.js';
import { instantOf, minutesOf } from '../utils/instant.js';

const handle = (error, res, next) => {
  if (error instanceof ValidationError) {
    return sendError(res, error.statusCode || 400, error.message);
  }
  if (error?.name === 'ValidationError') {
    const first = error.errors ? Object.values(error.errors)[0] : null;
    return sendError(res, 400, first?.message || error.message || 'Invalid data');
  }
  return next(error);
};

export const wrap = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    handle(error, res, next);
  }
});

// ---------- Admin: services ----------

export const listServicesController = wrap(async (req, res) => {
  const services = await amc.listServices({ status: req.query.status });
  return sendResponse(res, 200, 'AMC services', { services });
});

export const createServiceController = wrap(async (req, res) => {
  const service = await amc.createService(validateCreateServiceDto(req.body), req.user);
  return sendResponse(res, 201, 'Service created', { service });
});

export const updateServiceController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  const service = await amc.updateService(id, validateUpdateServiceDto(req.body), req.user);
  return sendResponse(res, 200, 'Service updated', { service });
});

export const updateServiceStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  const { status } = validateStatusDto(req.body);
  const service = await amc.updateService(id, { status }, req.user);
  return sendResponse(res, 200, `Service ${status}`, { service });
});

export const deleteServiceController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  return sendResponse(res, 200, 'Service deleted', await amc.deleteService(id, req.user));
});

// ---------- Admin: packages ----------

export const listPackagesController = wrap(async (req, res) => {
  const packages = await amc.listPackages({ status: req.query.status });
  return sendResponse(res, 200, 'AMC packages', { packages });
});

export const createPackageController = wrap(async (req, res) => {
  const pkg = await amc.createPackage(validateCreatePackageDto(req.body), req.user);
  return sendResponse(res, 201, 'Package created', { package: pkg });
});

export const updatePackageController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'package id');
  const pkg = await amc.updatePackage(id, validateUpdatePackageDto(req.body), req.user);
  return sendResponse(res, 200, 'Package updated', { package: pkg });
});

export const updatePackageStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'package id');
  const { status } = validateStatusDto(req.body);
  const pkg = await amc.updatePackage(id, { status }, req.user);
  return sendResponse(res, 200, `Package ${status}`, { package: pkg });
});

export const deletePackageController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'package id');
  return sendResponse(res, 200, 'Package deleted', await amc.deletePackage(id, req.user));
});

// ---------- Customer ----------

export const getCustomerPackagesController = wrap(async (_req, res) => {
  const packages = await amc.listCustomerPackages();
  return sendResponse(res, 200, 'AMC packages', { packages });
});

// ---------- Customer: bookings (the Construction booking engine, scoped to AMC) ----------

/** Book an AMC plan. Answers with the request and, when there is a visiting fee, the payment to open. */
export const createAmcRequestController = wrap(async (req, res) => {
  const data = validatePackageRequestDto(req.body);
  if (!data.amcPackageId) throw new ValidationError('Choose an AMC plan');
  const result = await packageRequests.createPackageRequest(req.user.userId, data);
  const message = result.razorpay
    ? 'Request saved. Pay the visiting fee to send it to contractors near you.'
    : 'Request received. It has been sent to contractors near you.';
  return sendResponse(res, 201, message, result);
});

export const listMyAmcRequestsController = wrap(async (req, res) => {
  const requests = await visits.listCustomerRequests(req.user.userId, { segment: 'amc' });
  return sendResponse(res, 200, 'Your AMC bookings', { requests });
});

/** Every per-booking customer route below is only valid for an AMC booking. */
export const requireAmcRequestParam = asyncHandler(async (req, _res, next) => {
  const id = validateObjectId(req.params.id, 'request id');
  const row = await PackageRequest.findOne({ _id: id, 'package.segment': 'amc' }).select('_id').lean();
  if (!row) throw new ValidationError('Request not found');
  next();
});

// ---------- Customer: the maintenance visits of their contracts ----------

export const listMyAmcVisitsController = wrap(async (req, res) => {
  const requestId = req.query.requestId ? validateObjectId(req.query.requestId, 'request id') : undefined;
  const list = await amcVisits.listCustomerVisits(req.user.userId, { requestId });
  return sendResponse(res, 200, 'Your maintenance visits', { visits: list });
});

// ---------- Contractor: the quotation and the visits ----------

export const getContractorQuoteController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendResponse(res, 200, 'Quotation form', await amcQuotes.getContractorQuoteForm(req.user.userId, id));
});

export const saveContractorQuoteController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  const result = await amcQuotes.saveContractorQuote(req.user.userId, id, req.body || {});
  return sendResponse(res, 200, req.body?.submit ? 'Quotation sent to the office' : 'Draft saved', result);
});

export const listContractorAmcVisitsController = wrap(async (req, res) => {
  const [list, summary] = await Promise.all([
    amcVisits.listContractorVisits(req.user.userId, { status: req.query.status }),
    contractorSummary(req.user.userId),
  ]);
  return sendResponse(res, 200, 'Your maintenance visits', { visits: list, summary });
});

export const startContractorAmcVisitController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'visit id');
  const visit = await amcVisits.startVisitByContractor(req.user.userId, id, req.body?.otp);
  return sendResponse(res, 200, 'Visit started', { visit });
});

export const progressContractorAmcVisitController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'visit id');
  const visit = await amcVisits.updateVisitProgress(req.user.userId, id, req.body || {});
  return sendResponse(res, 200, 'Progress saved', { visit });
});

export const completeContractorAmcVisitController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'visit id');
  const visit = await amcVisits.completeVisitByContractor(req.user.userId, id, req.body || {});
  return sendResponse(res, 200, 'Visit marked complete', { visit });
});

// ---------- Admin: quotations ----------

export const getAdminQuoteController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendResponse(res, 200, 'AMC quotation', await amcQuotes.getAdminQuote(id));
});

export const updateAdminQuoteController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendResponse(res, 200, 'Quotation updated', await amcQuotes.updateAdminQuote(id, req.body || {}, req.user));
});

export const cancelAdminQuoteController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendResponse(res, 200, 'Quotation cancelled', await amcQuotes.cancelAdminQuote(id, req.body || {}, req.user));
});

export const approveAdminQuoteController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendResponse(res, 200, 'Quotation approved and sent to the customer', await amcQuotes.approveAdminQuote(id, req.body || {}, req.user));
});

// ---------- Admin: visits ----------

export const listAdminAmcVisitsController = wrap(async (req, res) => {
  const requestId = req.query.requestId ? validateObjectId(req.query.requestId, 'request id') : undefined;
  const data = await amcVisits.listAdminVisits({ ...req.query, requestId });
  return sendResponse(res, 200, 'AMC visits', data);
});

export const rescheduleAdminAmcVisitController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'visit id');
  const visit = await amcVisits.rescheduleVisit(id, req.body || {}, req.user);
  return sendResponse(res, 200, 'Visit rescheduled', { visit });
});

export const completeAdminAmcVisitController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'visit id');
  const visit = await amcVisits.completeVisitByAdmin(id, req.body || {}, req.user);
  return sendResponse(res, 200, 'Visit marked complete', { visit });
});

export const cancelAdminAmcVisitController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'visit id');
  const visit = await amcVisits.cancelVisit(id, req.user);
  return sendResponse(res, 200, 'Visit cancelled', { visit });
});

// ---------- Admin: contractors (the same pool Construction uses) ----------

export const listAmcContractorsController = wrap(async (req, res) => {
  const result = await contractorAdmin.listContractors(req.query);
  return sendResponse(res, 200, 'Contractors', result);
});

export const getAmcContractorController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'contractor id');
  return sendResponse(res, 200, 'Contractor', await contractorAdmin.getContractorById(id));
});

export const updateAmcContractorController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'contractor id');
  const contractor = await contractorAdmin.updateContractorProfile(id, req.body || {}, req.user);
  return sendResponse(res, 200, 'Contractor updated', { contractor });
});

export const setAmcContractorLocationController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'contractor id');
  const contractor = await contractorAdmin.setContractorBaseLocation(id, req.body, req.user);
  return sendResponse(res, 200, 'Base location saved', { contractor });
});

// ---------- Admin: dashboard and settings ----------

export const getAmcDashboardController = wrap(async (_req, res) => {
  return sendResponse(res, 200, 'AMC dashboard', await getAmcDashboard());
});

const num = (value, label, min, max, { int = false } = {}) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
    throw new ValidationError(`${label} must be ${int ? 'a whole number ' : 'a number '}from ${min} to ${max}`);
  }
  return n;
};

const settingsView = async () => {
  const s = await getSettings();
  const mt = s.matching || {};
  const amc = s.amc || {};
  return {
    dispatch: {
      radiusKm: Number(mt.dispatchRadiusKm) || 10,
      waitHours: Number(amc.dispatchWaitHours) || 6,
    },
    cash: { enabled: amc.cashEnabled !== false },
    instant: instantOf(amc),
    payout: {
      taxPercent: Number.isFinite(Number(amc.taxPercent)) ? Number(amc.taxPercent) : 0,
      commissionPercent: Number.isFinite(Number(amc.adminCommissionPercent)) ? Number(amc.adminCommissionPercent) : 10,
      advanceSharePercent: Number.isFinite(Number(amc.advanceSharePercent)) ? Number(amc.advanceSharePercent) : 0,
      mode: amc.payoutMode === 'after_all' ? 'after_all' : 'per_visit',
    },
    quotation: {
      advancePercent: Number.isFinite(Number(amc.defaultAdvancePercent)) ? Number(amc.defaultAdvancePercent) : 50,
      validDays: Number(amc.quoteValidDays) || 7,
      terms: amc.defaultTerms || '',
    },
    // Resolved (saved over defaults), so the form always opens on what customers actually see.
    content: resolveContent(amc),
    builtInTerms: DEFAULT_AMC_TERMS,
    builtInContent: DEFAULT_AMC_CONTENT,
  };
};

/** The AMC copy the customer app reads. Falls back to the built-in text field by field. */
export const getAmcContentController = wrap(async (_req, res) => {
  return sendResponse(res, 200, 'AMC content', { content: await getCustomerContent() });
});

const CONTENT_LIMITS = {
  homeSubtitle: 160,
  bannerImage: 1000,
  bannerLink: 300,
  bannerEyebrow: 40,
  bannerTitle: 160,
  bannerSubtitle: 300,
  stepsTitle: 80,
  serviceFooterNote: 400,
};

/**
 * Clean the customer-facing copy. Over-long text is REFUSED rather than silently
 * truncated — a half-sentence on the customer's banner is worse than being told to
 * shorten it. An empty string means "use the built-in text", which is how the office
 * resets one field without clearing the rest.
 */
const cleanContent = (input = {}) => {
  const out = {};
  for (const [key, max] of Object.entries(CONTENT_LIMITS)) {
    if (input[key] === undefined) continue;
    const value = String(input[key]).trim();
    if (value.length > max) throw new ValidationError(`${key} is too long (${max} characters at most)`);
    out[key] = value;
  }
  if (input.badges !== undefined) {
    if (!Array.isArray(input.badges)) throw new ValidationError('Badges must be a list');
    const badges = input.badges.map((b) => String(b || '').trim()).filter(Boolean);
    if (badges.length > 6) throw new ValidationError('At most 6 badges');
    if (badges.some((b) => b.length > 40)) throw new ValidationError('Each badge is 40 characters at most');
    out.badges = badges;
  }
  if (input.steps !== undefined) {
    if (!Array.isArray(input.steps)) throw new ValidationError('Steps must be a list');
    const steps = input.steps
      .map((s) => ({
        icon: String(s?.icon || 'wrench').trim().slice(0, 40) || 'wrench',
        title: String(s?.title || '').trim(),
        text: String(s?.text || '').trim(),
      }))
      .filter((s) => s.title);
    if (steps.length > 8) throw new ValidationError('At most 8 steps');
    if (steps.some((s) => s.title.length > 80)) throw new ValidationError('A step title is 80 characters at most');
    if (steps.some((s) => s.text.length > 240)) throw new ValidationError('A step description is 240 characters at most');
    out.steps = steps;
  }
  return out;
};

export const getAmcSettingsController = wrap(async (_req, res) => {
  return sendResponse(res, 200, 'AMC settings', await settingsView());
});

/**
 * The radius lives in the Construction settings (one radius for both modules); the waiting time and
 * the quotation defaults are AMC's own. Saved together so the page has a single Save.
 */
export const updateAmcSettingsController = wrap(async (req, res) => {
  const { dispatch = {}, quotation = {}, cash = {}, payout = {}, instant = {}, content } = req.body || {};
  const patch = { matching: {}, amc: {} };
  if (dispatch.radiusKm !== undefined) patch.matching.dispatchRadiusKm = num(dispatch.radiusKm, 'Dispatch radius', 1, 500);
  if (dispatch.waitHours !== undefined) patch.amc.dispatchWaitHours = num(dispatch.waitHours, 'Waiting time', 1, 168, { int: true });
  if (cash.enabled !== undefined) patch.amc.cashEnabled = Boolean(cash.enabled);
  if (instant.slotMinutes !== undefined) patch.amc.slotMinutes = num(instant.slotMinutes, 'Slot length', 15, 240, { int: true });
  for (const [field, key, label] of [['openTime', 'slotOpenTime', 'Opening time'], ['closeTime', 'slotCloseTime', 'Closing time']]) {
    if (instant[field] === undefined) continue;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(instant[field])) throw new ValidationError(`${label} is not a valid time`);
    patch.amc[key] = instant[field];
  }
  if (['slotOpenTime', 'slotCloseTime', 'slotMinutes'].some((key) => patch.amc[key] !== undefined)) {
    const current = instantOf((await getSettings()).amc || {});
    const length = patch.amc.slotMinutes ?? current.slotMinutes;
    if (minutesOf(patch.amc.slotCloseTime ?? current.closeTime) - minutesOf(patch.amc.slotOpenTime ?? current.openTime) < length) {
      throw new ValidationError('The closing time must leave room for at least one slot after the opening time');
    }
  }
  if (instant.windowHours !== undefined) patch.amc.instantWindowHours = num(instant.windowHours, 'Instant time', 0, 12, { int: true });
  if (instant.charge !== undefined) patch.amc.instantCharge = num(instant.charge, 'Instant charge', 0, 10000);
  if (instant.contractorShare !== undefined) {
    patch.amc.instantContractorShare = num(instant.contractorShare, 'Contractor share of the instant charge', 0, 10000);
  }
  if (patch.amc.instantCharge !== undefined || patch.amc.instantContractorShare !== undefined) {
    const current = instantOf((await getSettings()).amc || {});
    const charge = patch.amc.instantCharge ?? current.charge;
    if ((patch.amc.instantContractorShare ?? current.contractorShare) > charge) {
      throw new ValidationError('The contractor share cannot be more than the instant charge');
    }
  }
  if (payout.taxPercent !== undefined) patch.amc.taxPercent = num(payout.taxPercent, 'GST', 0, 50);
  if (payout.commissionPercent !== undefined) patch.amc.adminCommissionPercent = num(payout.commissionPercent, 'Admin share', 0, 60);
  if (payout.advanceSharePercent !== undefined) patch.amc.advanceSharePercent = num(payout.advanceSharePercent, 'Contractor share of the advance', 0, 100);
  if (payout.mode !== undefined) {
    if (!['per_visit', 'after_all'].includes(payout.mode)) throw new ValidationError('Choose when the contractor is paid');
    patch.amc.payoutMode = payout.mode;
  }
  if (patch.amc.taxPercent !== undefined || patch.amc.adminCommissionPercent !== undefined) {
    const current = (await getSettings()).amc || {};
    const tax = patch.amc.taxPercent ?? Number(current.taxPercent ?? 0);
    const share = patch.amc.adminCommissionPercent ?? Number(current.adminCommissionPercent ?? 10);
    if (tax + share >= 95) throw new ValidationError('GST and the admin share together must be less than 95%');
  }
  if (quotation.advancePercent !== undefined) patch.amc.defaultAdvancePercent = num(quotation.advancePercent, 'Advance', 0, 100);
  if (quotation.validDays !== undefined) patch.amc.quoteValidDays = num(quotation.validDays, 'Quotation validity', 1, 90, { int: true });
  if (quotation.terms !== undefined) {
    const terms = String(quotation.terms).trim();
    if (terms.length > 3000) throw new ValidationError('The terms are too long (3000 characters at most)');
    patch.amc.defaultTerms = terms;
  }
  if (patch.amc.taxPercent !== undefined) {
    patch.amc.gstHistory = nextGstHistory((await getSettings()).amc || {}, patch.amc.taxPercent);
  }
  // Merge into existing content so separate admin pages (Home management & Settings)
  // can save their own fields without overwriting each other.
  if (content !== undefined) {
    const currentContent = (await getSettings()).amc?.content || {};
    patch.amc.content = { ...currentContent, ...cleanContent(content) };
  }
  await updateSettings(patch, req.user);
  return sendResponse(res, 200, 'Settings saved', await settingsView());
});

// ---------- Cash handed to the contractor, confirmed with the customer's OTP ----------

export const listContractorCashController = wrap(async (req, res) => {
  const requests = await cashPayments.listCashRequestsForContractor(req.user.userId);
  return sendResponse(res, 200, 'Cash payments', { requests });
});

export const confirmContractorCashController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  const result = await cashPayments.confirmCashByContractor(req.user.userId, id, req.body?.otp, req.user);
  return sendResponse(res, 200, 'Cash payment confirmed', result);
});

export const regenerateCustomerCashOtpController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'request id');
  return sendResponse(res, 200, 'New OTP generated', await cashPayments.regenerateCashOtp(req.user.userId, id));
});

export const listAdminAmcVisitContractsController = wrap(async (req, res) => {
  return sendResponse(res, 200, 'AMC contracts and their visits', await amcVisits.listAdminVisitContracts(req.query));
});
