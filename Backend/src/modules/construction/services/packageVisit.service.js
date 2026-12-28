import { getRoadRoute } from '../../../core/location/location.service.js';
import { diffQuotes } from '../utils/quoteChanges.js';
import { contractorSideOf } from '../utils/supplySplit.js';
import { shoppingList } from '../utils/recipe.js';
import { pinOfRequest } from '../utils/location.js';
import crypto from 'node:crypto';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { logger } from '../../../utils/logger.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { PackageRequest, MAX_OTP_ATTEMPTS } from '../models/packageRequest.model.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';
import { getSupplyConfig } from './materialSupply.service.js';
import {
  buildItemisedQuotation, getQuotationSettings, listQuoteItems, supplyTermsFor, termsBesideSupply,
} from './quotation.service.js';
import {
  adminRequestsLink,
  customerVisitLink,
  customerQuoteLink,
  customerProjectLink,
} from '../utils/packageLinks.js';
import { toContractorView, isCancelled, getAcceptanceFeeConfig } from './packageDispatch.service.js';
import { customerVideoView } from './videoCall.service.js';
import { creditWallet, debitWallet } from '../../../core/payments/wallet.service.js';
import { toCustomerQuote } from '../../amc/services/amcQuote.view.js';
import { createVisitSchedule, listVisitsForRequest, planVisitDates } from '../../amc/services/amcVisit.service.js';

/**
 * The site visit itself, after a contractor has the request:
 *
 *   start journey -> customer is told, and sees an OTP
 *   arrive        -> customer reads the OTP out, contractor types it in
 *   report        -> measurements and photos go to the office
 *   contract      -> the office sends a price and terms; the customer accepts or declines
 *
 * Every step is ONE conditional update keyed on the stage it expects, so a double tap, a
 * retry or two devices cannot move a request twice or skip a stage. Notifications are best
 * effort and never undo the step that raised them.
 */
const STAGE_LABEL = {
  assigned: 'Contractor assigned',
  on_the_way: 'Contractor is on the way',
  arrived: 'Contractor is at your site',
  report_submitted: 'Site visit complete',
};

const audit = (action, extra) => recordAudit({
  module: 'construction',
  entityType: 'package_request',
  ...extra,
  action,
});

const reference = (id) => `#${String(id).slice(-6).toUpperCase()}`;

const segmentPath = adminRequestsLink;

const contractorLink = (id) => `/contractor/package-requests/${id}`;

/** Requests made before this feature carry no `visit` block at all: read that as "assigned". */
const stageOf = (doc) => doc?.visit?.stage || 'assigned';

/** Matches both a stored 'assigned' and a document that predates the field. */
const atStage = (stage) => (stage === 'assigned' ? { $in: ['assigned', null] } : stage);

const newOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const point = (location, now) => (
  location && Number.isFinite(location.lat) && Number.isFinite(location.lng)
    ? { lat: location.lat, lng: location.lng, at: now }
    : null
);

/** The request as its ASSIGNED contractor may work on it — anyone else is told it is not theirs. */
const ownRequest = async (contractorId, requestId, select = '') => {
  const request = await PackageRequest
    .findOne({ _id: requestId, assignedContractorId: contractorId })
    .select(select)
    .lean();
  if (!request) throw new ValidationError('This request is not assigned to you');
  return request;
};

const CANCELLED = 'This booking has been cancelled';

const tell = (payload) => notify({ source: 'NEW_LEAD', ...payload }).catch(() => {});

// ---------- Contractor: the booking page ----------

const reportView = (report) => (report ? { ...report } : null);

/**
 * What changed since the last revision, from the contractor's side. The stored comparison is the
 * customer's (their totals, every price), so with company material it is worked out again.
 */
const contractorChanges = (contract) => {
  if (!contract?.changesFromPrevious) return null;
  const previous = contract.history?.[contract.history.length - 1];
  if (contract.contractorValue == null && previous?.contractorValue == null) return contract.changesFromPrevious;
  return diffQuotes(contractorSideOf(previous), contractorSideOf(contract));
};

/** One request as its contractor sees it, with the visit and quotation state. Assumes it is theirs. */
const contractorDetailView = (request, contractorId, prospectiveFee = 0) => {
  const view = toContractorView(request, contractorId, new Date(), prospectiveFee);
  if (!view.assignedToMe) return { ...view, visit: null, contract: null };
  // On a job with company material this is their part of the money, not the customer's total.
  const contract = contractorSideOf(request.contract);

  return {
    ...view,
    assignedBy: request.assignedBy || 'contractor',
    assignedAt: request.assignedAt || null,
    payment: { status: request.payment?.status || 'not_required', paidAt: request.payment?.paidAt || null },
    visit: {
      stage: stageOf(request),
      startedAt: request.visit?.startedAt || null,
      arrivedAt: request.visit?.arrivedAt || null,
      // Attempts are surfaced so the screen can say how many tries are left, never the code.
      otpAttemptsLeft: Math.max(0, MAX_OTP_ATTEMPTS - (request.visit?.otp?.attempts || 0)),
      report: reportView(request.visit?.report),
    },
    contract: contract?.status && contract.status !== 'none'
      ? {
        status: contract.status,
        number: contract.number,
        price: contract.price,
        advanceAmount: contract.advanceAmount || 0,
        durationDays: contract.durationDays ?? null,
        revision: contract.revision,
        scope: contract.scope || '',
        inclusions: contract.inclusions || [],
        exclusions: contract.exclusions || [],
        terms: contract.terms || '',
        lineItems: (contract.lineItems || []).map(({ outOfBand, itemId, needs, ...line }) => line),
        customerMaterials: shoppingList(contract.customerMaterials || []),
        supplyTerms: contract.supplyTerms || '',
        /** True = `price` and the stage amounts are the contractor's part; the company buys the rest. */
        companySupplies: contract.contractorValue != null,
        yourPart: contract.contractorValue ?? contract.price,
        stages: (contract.stages || []).map(({ contractorAmount, ...stage }) => ({
          ...stage,
          yourPart: contractorAmount ?? stage.amount,
        })),
        changes: contractorChanges(request.contract),
        sentAt: contract.sentAt,
        validUntil: contract.validUntil || null,
        respondedAt: contract.respondedAt,
        // The contractor's own half of the handshake — see `respond()`/`confirmContractByContractor`.
        contractorConfirmation: contract.contractorConfirmation
          ? {
            status: contract.contractorConfirmation.status,
            respondedAt: contract.contractorConfirmation.respondedAt || null,
            declineNote: contract.contractorConfirmation.declineNote || '',
          }
          : null,
      }
      : null,
  };
};

/** Everything the contractor's booking page needs. Customer details only once it is theirs. */
export const getContractorRequestDetail = async (contractorId, requestId) => {
  const request = await PackageRequest.findById(requestId).lean();
  const mine = request?.offers?.find((o) => String(o.contractorId) === String(contractorId));
  if (!request || !mine) throw new ValidationError('This request is not available to you');
  const { amount: prospectiveFee } = await getAcceptanceFeeConfig();
  const settings = await getSettings();
  const supply = await getSupplyConfig(request.package?.segment || '');
  return {
    ...contractorDetailView(request, contractorId, prospectiveFee),
    // The admin-set quick-pick choices for the report form.
    reportOptions: {
      siteConditions: settings.siteReport?.siteConditionOptions || [],
      durations: settings.siteReport?.durationOptions || [],
      // Empty = the choice is not offered: nothing to choose from, or the office switched it off.
      suppliers: supply.contractorSuggestions && supply.allowed.length > 1 ? supply.allowed : [],
    },
  };
};

/**
 * The rate card items a contractor may pick from when listing site materials: whatever the admin
 * keeps active on the rate card for this kind of project, as material or composite items. The rate is never sent:
 * the contractor names what is needed, the office prices it.
 */
export const getContractorMaterialOptions = async (contractorId, requestId) => {
  const request = await PackageRequest.findById(requestId).select('offers package.segment').lean();
  const mine = request?.offers?.find((o) => String(o.contractorId) === String(contractorId));
  if (!request || !mine) throw new ValidationError('This request is not available to you');
  const items = await listQuoteItems({ status: 'active', segment: request.package?.segment || undefined });
  // Labour and "other" lines are the office's to add when quoting; a site visit lists materials.
  return items.filter((i) => ['material', 'composite'].includes(i.costType)).map((i) => ({
    id: String(i._id),
    name: i.name,
    group: i.group,
    specification: i.specification || '',
    unit: i.unit || '',
  }));
};

/**
 * How far this booking is by road. Until the contractor has the job they get only the distance
 * from their base location: no pin and no route, and no choosing the starting point (which would
 * let someone work out the address by asking from several places). Once it is theirs they also
 * get the route to draw, and may start from where they are now.
 */
export const getContractorRequestRoute = async (contractorId, requestId, { lat, lng } = {}) => {
  const request = await PackageRequest.findById(requestId).lean();
  const mine = request?.offers?.find((o) => String(o.contractorId) === String(contractorId));
  if (!request || !mine) throw new ValidationError('This request is not available to you');

  const assigned = String(request.assignedContractorId || '') === String(contractorId);
  const open = !request.assignedContractorId && mine.status === 'offered'
    && (!mine.expiresAt || new Date(mine.expiresAt) > new Date());
  if (isCancelled(request) || (!assigned && !open)) return { available: false, reason: 'closed' };

  const pin = pinOfRequest(request);
  if (!pin) return { available: false, reason: 'no_customer_pin' };

  let from = 'current';
  let origin = assigned && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat !== '' && lng !== ''
    ? { lat: Number(lat), lng: Number(lng) }
    : null;
  if (!origin) {
    const contractor = await ContractorProfile.findById(contractorId).select('baseLocation').lean();
    const base = contractor?.baseLocation;
    if (base?.lat == null || base?.lng == null) return { available: false, reason: 'no_base_location' };
    origin = { lat: base.lat, lng: base.lng };
    from = 'base';
  }

  const route = await getRoadRoute(origin, pin);
  if (!route) return { available: false, reason: 'no_customer_pin' };
  return {
    available: true,
    from,
    byRoad: route.source !== 'haversine',
    // Coarser before the job is theirs, so the number says less about the exact spot.
    distanceKm: assigned ? route.distanceKm : Math.round(route.distanceKm * 10) / 10,
    durationMinutes: route.durationMinutes,
    ...(assigned ? { origin, destination: pin, polyline: route.polyline || '' } : {}),
  };
};

/**
 * The contractor's site visits: every package request assigned to them, in progress or finished,
 * with the customer, the exact place, the timeline, the report and the quotation — the whole
 * record in one read. Newest assignment first.
 */
export const listContractorAssignedVisits = async (contractorId) => {
  const requests = await PackageRequest
    .find({ assignedContractorId: contractorId })
    .sort({ assignedAt: -1, createdAt: -1 })
    .limit(100)
    .lean();
  return requests
    .filter((request) => !isCancelled(request))
    .map((request) => contractorDetailView(request, contractorId));
};

// ---------- Contractor: start journey ----------

export const startJourney = async (contractorId, requestId, { location } = {}) => {
  const now = new Date();
  const code = newOtp();

  const updated = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      assignedContractorId: contractorId,
      'visit.stage': atStage('assigned'),
      // A cancelled booking is closed: no one should be sent to that site.
      status: { $ne: 'lost' },
      'payment.status': { $ne: 'refunded' },
    },
    {
      $set: {
        'visit.stage': 'on_the_way',
        'visit.startedAt': now,
        'visit.startLocation': point(location, now),
        'visit.otp.code': code,
        'visit.otp.issuedAt': now,
        'visit.otp.attempts': 0,
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    const existing = await ownRequest(contractorId, requestId, 'visit payment status');
    if (isCancelled(existing)) throw new ValidationError(CANCELLED);
    throw new ValidationError(
      stageOf(existing) === 'on_the_way'
        ? 'You have already started this journey'
        : 'This visit has already been done',
    );
  }

  const name = await ContractorProfile.findById(contractorId).select('businessName').lean();
  tell({
    ownerType: 'USER',
    ownerId: String(updated.customerId),
    title: 'Your contractor is on the way',
    message: `${name?.businessName || 'Your contractor'} is heading to your site. Share the visit OTP with them when they arrive.`,
    link: customerVisitLink(updated, requestId),
    metadata: { packageRequestId: String(requestId), stage: 'on_the_way' },
  });

  await audit('package_request.journey_started', {
    entityId: requestId,
    performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
  });
  return getContractorRequestDetail(contractorId, requestId);
};

// ---------- Contractor: confirm arrival with the customer's OTP ----------

export const confirmArrival = async (contractorId, requestId, { otp, location } = {}) => {
  const request = await PackageRequest
    .findOne({ _id: requestId, assignedContractorId: contractorId })
    .select('+visit.otp.code')
    .lean();
  if (!request) throw new ValidationError('This request is not assigned to you');
  if (isCancelled(request)) throw new ValidationError(CANCELLED);

  const stage = stageOf(request);
  if (stage === 'assigned') throw new ValidationError('Start the journey first');
  if (stage !== 'on_the_way') throw new ValidationError('You have already confirmed this visit');

  const attempts = request.visit?.otp?.attempts || 0;
  if (attempts >= MAX_OTP_ATTEMPTS) {
    throw new ValidationError('Too many wrong attempts. Ask the customer to generate a new OTP.');
  }

  if (!request.visit?.otp?.code || !safeEqual(request.visit.otp.code, otp)) {
    // Counted with one atomic increment so two rapid guesses cannot both slip under the limit.
    const after = await PackageRequest.findOneAndUpdate(
      { _id: requestId, 'visit.stage': 'on_the_way' },
      { $inc: { 'visit.otp.attempts': 1 } },
      { new: true },
    ).select('visit.otp.attempts').lean();
    const left = Math.max(0, MAX_OTP_ATTEMPTS - (after?.visit?.otp?.attempts ?? attempts + 1));
    throw new ValidationError(
      left > 0
        ? `That OTP is not right. ${left} attempt${left === 1 ? '' : 's'} left.`
        : 'Too many wrong attempts. Ask the customer to generate a new OTP.',
    );
  }

  const now = new Date();
  const claimed = await PackageRequest.findOneAndUpdate(
    { _id: requestId, assignedContractorId: contractorId, 'visit.stage': 'on_the_way' },
    {
      $set: {
        'visit.stage': 'arrived',
        'visit.arrivedAt': now,
        'visit.arrivalLocation': point(location, now),
        'visit.report': { status: 'draft' },
      },
      $unset: { 'visit.otp.code': '' },
    },
    { new: true },
  ).lean();
  if (!claimed) throw new ValidationError('You have already confirmed this visit');

  tell({
    ownerType: 'USER',
    ownerId: String(request.customerId),
    title: 'Site visit started',
    message: 'Your contractor has confirmed arrival and is measuring the site now.',
    link: customerVisitLink(request, requestId),
    metadata: { packageRequestId: String(requestId), stage: 'arrived' },
  });
  await audit('package_request.arrival_confirmed', {
    entityId: requestId,
    performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
  });
  return getContractorRequestDetail(contractorId, requestId);
};

// ---------- Contractor: the site visit report ----------

/**
 * Save the report as a draft, or send it. Only open after arrival is confirmed and closed
 * for good once submitted — the office prices the job from what was sent, so it must not
 * change underneath them.
 */
export const saveVisitReport = async (contractorId, requestId, { report, submit }) => {
  const own = await ownRequest(contractorId, requestId, 'status payment package.segment');
  if (isCancelled(own)) throw new ValidationError(CANCELLED);
  // A suggestion the office has since switched off is dropped rather than failing the report.
  const supply = await getSupplyConfig(own.package?.segment || '');
  const offered = supply.contractorSuggestions ? supply.allowed : [];
  const materials = (report.materials || []).map((m) => ({
    ...m,
    suggestedSupplier: offered.includes(m.suggestedSupplier) ? m.suggestedSupplier : '',
  }));
  const now = new Date();
  const set = Object.fromEntries(
    Object.entries({ ...report, materials, status: submit ? 'submitted' : 'draft', savedAt: now })
      .map(([k, v]) => [`visit.report.${k}`, v]),
  );
  if (submit) {
    set['visit.report.submittedAt'] = now;
    set['visit.stage'] = 'report_submitted';
  }

  const updated = await PackageRequest.findOneAndUpdate(
    { _id: requestId, assignedContractorId: contractorId, 'visit.stage': 'arrived' },
    { $set: set },
    { new: true },
  ).lean();

  if (!updated) {
    const existing = await ownRequest(contractorId, requestId, 'visit');
    const stage = stageOf(existing);
    if (stage === 'report_submitted') throw new ValidationError('This report has already been sent to the office');
    throw new ValidationError('Confirm your arrival with the customer\'s OTP before filling the report');
  }

  if (submit) {
    const ref = reference(requestId);
    notifyAdmins({
      source: 'NEW_LEAD',
      title: 'Site visit report received',
      message: `${updated.package?.name || 'Package'} in ${updated.site?.city} (${ref}) — review it and send the customer a contract.`,
      link: segmentPath(updated),
      metadata: { packageRequestId: String(requestId), segment: updated.package?.segment || '' },
    }).catch(() => {});
    tell({
      ownerType: 'USER',
      ownerId: String(updated.customerId),
      title: 'Site visit complete',
      message: 'Your contractor has sent the site report to our team. We will share a contract with you soon.',
      link: customerVisitLink(updated, requestId),
      metadata: { packageRequestId: String(requestId), stage: 'report_submitted' },
    });
    await audit('package_request.report_submitted', {
      entityId: requestId,
      after: { photos: report.photos.length },
      performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
    });
  }
  return getContractorRequestDetail(contractorId, requestId);
};

// ---------- Customer ----------

const contractView = (contract) => (
  contract?.status && !['none', 'pending_contractor'].includes(contract.status)
    ? {
      status: contract.status,
      number: contract.number,
      revision: contract.revision,
      price: contract.price,
      mode: contract.lineItems?.length ? 'itemised' : 'lump_sum',
      // The breakdown behind the price. `outOfBand` is the office's own guard rail, so it is left out.
      lineItems: (contract.lineItems || []).map(({ outOfBand, itemId, needs, ...line }) => line),
      subtotal: contract.subtotal ?? null,
      costSummary: contract.costSummary || null,
      discountPercent: contract.discountPercent || 0,
      discountAmount: contract.discountAmount || 0,
      contingencyPercent: contract.contingencyPercent || 0,
      contingencyAmount: contract.contingencyAmount || 0,
      gstPercent: contract.gstPercent || 0,
      gstAmount: contract.gstAmount || 0,
      // How the money is shared with the contractor is not the customer's business.
      stages: (contract.stages || []).map(({ contractorAmount, ...stage }) => stage),
      customerMaterials: shoppingList(contract.customerMaterials || []),
      supplyTerms: contract.supplyTerms || '',
      changes: contract.changesFromPrevious || null,
      advanceAmount: contract.advanceAmount || 0,
      durationDays: contract.durationDays,
      scope: contract.scope || '',
      inclusions: contract.inclusions || [],
      exclusions: contract.exclusions || [],
      terms: contract.terms || '',
      sentAt: contract.sentAt,
      validUntil: contract.validUntil,
      respondedAt: contract.respondedAt,
      responseNote: contract.responseNote || '',
      expired: Boolean(contract.status === 'sent' && contract.validUntil && new Date(contract.validUntil) < new Date()),
      // Whether the contractor has confirmed yet — see `confirmContractByContractor`.
      contractorConfirmation: contract.contractorConfirmation
        ? {
          status: contract.contractorConfirmation.status,
          respondedAt: contract.contractorConfirmation.respondedAt || null,
        }
        : null,
    }
    : null
);

const publicReport = (r) => ({
  plotAreaSqft: r.plotAreaSqft ?? null,
  builtUpAreaSqft: r.builtUpAreaSqft ?? null,
  floorsPlanned: r.floorsPlanned ?? null,
  measurements: r.measurements || '',
  siteCondition: r.siteCondition || '',
  access: r.access || '',
  waterAvailable: r.waterAvailable ?? null,
  electricityAvailable: r.electricityAvailable ?? null,
  recommendedScope: r.recommendedScope || '',
  estimatedDurationDays: r.estimatedDurationDays ?? null,
  observations: r.observations || '',
  photos: r.photos || [],
  // What was listed, never the rate card id behind it.
  materials: (r.materials || []).map((m) => ({
    description: m.description,
    unit: m.unit || '',
    quantity: m.quantity,
    notes: m.notes || '',
    floor: m.floor || '',
  })),
  submittedAt: r.submittedAt || null,
});

/** A booking as the CUSTOMER follows it: stage, contractor, OTP while it is needed, contract. */
/**
 * AMC only: the approved quotation, room by room, and the maintenance visits. Once the contract is
 * confirmed the visits are real, dated rows; before that the customer is shown the plan, evenly
 * spaced from today, so they know what "4 visits" will look like.
 */
const amcCustomerView = async (doc) => {
  if (doc.package?.segment !== 'amc') return null;
  const quote = toCustomerQuote(doc);
  if (!quote) return null;
  const scheduled = await listVisitsForRequest(doc._id, { withOtp: true });
  if (scheduled.length) return { quote, visits: scheduled, planned: false };
  const planned = planVisitDates(doc.contract?.sentAt || new Date(), quote.durationMonths, quote.totalVisits)
    .map((dueDate, i) => ({ sequence: i + 1, totalVisits: quote.totalVisits, dueDate, status: 'planned' }));
  return { quote, visits: planned, planned: true };
};

const toCustomerDetail = async (doc) => {
  const contractor = doc.assignedContractorId
    ? await ContractorProfile.findById(doc.assignedContractorId).select('businessName ownerName phone').lean()
    : null;
  const stage = doc.assignedContractorId ? stageOf(doc) : null;
  // Once the contractor confirms an accepted quotation a project exists — that is where the advance is paid.
  const project = doc.contract?.status === 'accepted'
    ? await ConstructionProject
      .findOne({ packageRequestId: doc._id, isDeleted: { $ne: true } })
      .select('status agreedValue fundedAmount amcAdvanceAmount')
      .lean()
    : null;

  return {
    id: String(doc._id),
    reference: reference(doc._id),
    package: doc.package,
    site: doc.site,
    estimatedCost: doc.estimatedCost,
    visitingFee: doc.visitingFee || 0,
    startWindow: doc.startWindow,
    materialChoice: doc.materialChoice || '',
    status: doc.status,
    payment: { status: doc.payment?.status || 'not_required', amount: doc.payment?.amount || 0 },
    createdAt: doc.createdAt,
    // 'finding' = nobody yet, 'awaiting_assignment' = the office is choosing (commercial / nobody accepted).
    dispatchState: doc.dispatch?.state || 'not_sent',
    contractor: contractor
      ? { name: contractor.businessName, owner: contractor.ownerName || '', phone: contractor.phone || '' }
      : null,
    visit: stage
      ? {
        stage,
        label: STAGE_LABEL[stage],
        startedAt: doc.visit?.startedAt || null,
        arrivedAt: doc.visit?.arrivedAt || null,
        reportSubmittedAt: doc.visit?.report?.submittedAt || null,
        // What the contractor found, once it has been sent. The note for the office stays internal.
        report: doc.visit?.report?.status === 'submitted' ? publicReport(doc.visit.report) : null,
        // Only while the contractor is travelling — and only ever to the customer.
        otp: stage === 'on_the_way' ? doc.visit?.otp?.code || null : null,
        otpLocked: stage === 'on_the_way' && (doc.visit?.otp?.attempts || 0) >= MAX_OTP_ATTEMPTS,
      }
      : null,
    contract: contractView(doc.contract),
    videoCall: customerVideoView(doc, stage),
    cancellation: doc.status === 'lost' || doc.payment?.status === 'refunded'
      ? {
        reason: doc.cancelReason || doc.payment?.refundNote || '',
        at: doc.cancelledAt || doc.payment?.refundedAt || null,
        refunded: doc.payment?.status === 'refunded' ? doc.payment.amount || 0 : 0,
      }
      : null,
    project: project
      ? {
        id: String(project._id),
        status: project.status,
        agreedValue: project.agreedValue,
        fundedAmount: project.fundedAmount || 0,
        // AMC: what may be paid straight away; the rest opens after the maintenance visits.
        advanceAmount: project.amcAdvanceAmount ?? null,
      }
      : null,
    amc: await amcCustomerView(doc),
  };
};

/**
 * The customer's bookings. `segment` limits them to one kind (the AMC app lists only AMC),
 * `excludeSegment` leaves one out (the Construction app does not list AMC plans).
 */
export const listCustomerRequests = async (customerId, { segment, excludeSegment } = {}) => {
  const filter = { customerId };
  if (segment) filter['package.segment'] = segment;
  else if (excludeSegment) filter['package.segment'] = { $ne: excludeSegment };
  const docs = await PackageRequest
    .find(filter)
    .select('+visit.otp.code')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return Promise.all(docs.map(toCustomerDetail));
};

export const getCustomerRequest = async (customerId, requestId) => {
  const doc = await PackageRequest
    .findOne({ _id: requestId, customerId })
    .select('+visit.otp.code')
    .lean();
  if (!doc) throw new ValidationError('Request not found');
  return toCustomerDetail(doc);
};

/** A new OTP — for when it was lost, or the contractor used up their attempts. */
export const regenerateOtp = async (customerId, requestId) => {
  const updated = await PackageRequest.findOneAndUpdate(
    { _id: requestId, customerId, 'visit.stage': 'on_the_way' },
    {
      $set: {
        'visit.otp.code': newOtp(),
        'visit.otp.issuedAt': new Date(),
        'visit.otp.attempts': 0,
      },
    },
  ).select('_id').lean();
  if (!updated) throw new ValidationError('There is no visit waiting for an OTP');
  return getCustomerRequest(customerId, requestId);
};

// ---------- Office: the contract ----------

/** What an earlier revision said, kept so a revised quotation never erases the one it replaced. */
const revisionSnapshot = (contract) => ({
  number: contract.number,
  revision: contract.revision,
  mode: contract.lineItems?.length ? 'itemised' : 'lump_sum',
  price: contract.price,
  subtotal: contract.subtotal ?? null,
  sentAt: contract.sentAt || null,
  respondedAt: contract.respondedAt || null,
  status: contract.status,
  responseNote: contract.responseNote || '',
  lineItems: contract.lineItems || [],
  stages: contract.stages || [],
  scope: contract.scope || '',
  terms: contract.terms || '',
  advanceAmount: contract.advanceAmount ?? null,
  durationDays: contract.durationDays ?? null,
  discountPercent: contract.discountPercent ?? null,
  contingencyPercent: contract.contingencyPercent ?? null,
  gstPercent: contract.gstPercent ?? null,
  inclusions: contract.inclusions || [],
  exclusions: contract.exclusions || [],
  contractorValue: contract.contractorValue ?? null,
  companyMaterialValue: contract.companyMaterialValue ?? null,
  supply: contract.supply || null,
  customerMaterials: contract.customerMaterials || [],
  supplyTerms: contract.supplyTerms || '',
});

/** The customer's "your quotation is ready" notice, saying how it moved if they saw an earlier one. */
const tellContractReady = (request) => {
  const { contract } = request;
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  const previous = request.package?.segment === 'amc' ? null : contract.history?.[contract.history.length - 1];
  const change = previous ? Math.round((contract.price - (Number(previous.price) || 0)) * 100) / 100 : 0;
  let changeText = '';
  if (previous) {
    changeText = change === 0
      ? 'The total is unchanged. '
      : `The total ${change > 0 ? 'went up' : 'came down'} by ${inr(Math.abs(change))}. `;
  }
  tell({
    ownerType: 'USER',
    ownerId: String(request.customerId),
    title: previous ? 'Your revised contract is ready' : 'Your contract is ready',
    message: `${request.package?.name || 'Package'} — ${inr(contract.price)}. ${changeText}`
      + 'Review the price and terms and accept to go ahead.',
    link: customerQuoteLink(request, request._id),
    metadata: { packageRequestId: String(request._id), stage: 'contract_sent' },
  });
};

export const sendContract = async (requestId, data, reqUser = null) => {
  const request = await PackageRequest.findById(requestId).select('visit contract package site status customerId assignedContractorId').lean();
  if (!request) throw new ValidationError('Request not found');
  if (stageOf(request) !== 'report_submitted' || !request.assignedContractorId) {
    throw new ValidationError('A contract can only be sent once the contractor has submitted the site visit report');
  }
  if (request.contract?.status === 'accepted') {
    throw new ValidationError('The customer has already accepted a contract for this request');
  }

  const now = new Date();
  const revision = (request.contract?.revision || 0) + 1;
  const number = `CON-${String(requestId).slice(-6).toUpperCase()}${revision > 1 ? `-R${revision}` : ''}`;
  const validDays = data.validDays ?? (await getQuotationSettings()).defaultValidDays;
  const validUntil = new Date(now.getTime() + validDays * 24 * 60 * 60 * 1000);
  const performer = extractPerformer(reqUser);

  // ITEMISED: every figure is computed server-side from quantity x rate. LUMP SUM: the office's one number.
  const itemised = data.lineItems?.length > 0
    ? await buildItemisedQuotation(data, request.package?.segment || '')
    : null;
  const priced = itemised
    ? {
      mode: 'itemised',
      price: itemised.total,
      lineItems: itemised.lineItems,
      subtotal: itemised.subtotal,
      costSummary: itemised.costSummary,
      discountPercent: itemised.discountPercent,
      discountAmount: itemised.discountAmount,
      contingencyPercent: itemised.contingencyPercent,
      contingencyAmount: itemised.contingencyAmount,
      gstPercent: itemised.gstPercent,
      gstAmount: itemised.gstAmount,
      stages: itemised.stages,
      advanceAmount: itemised.advanceAmount,
      contractorValue: itemised.contractorValue,
      companyMaterialValue: itemised.companyMaterialValue,
      supply: itemised.supply,
      customerMaterials: itemised.customerMaterials,
    }
    : {
      mode: 'lump_sum',
      price: data.price,
      lineItems: [],
      subtotal: null,
      costSummary: null,
      discountPercent: 0,
      discountAmount: 0,
      contingencyPercent: 0,
      contingencyAmount: 0,
      gstPercent: 0,
      gstAmount: 0,
      stages: [],
      advanceAmount: data.advanceAmount,
      contractorValue: null,
      companyMaterialValue: null,
      supply: null,
      customerMaterials: [],
    };
  const supplyTerms = request.package?.segment === 'amc'
    ? ''
    : supplyTermsFor((await getSupplyConfig(request.package?.segment || '')).terms, priced);

  const terms = termsBesideSupply(data.terms, supplyTerms, priced);

  // AMC has its own quote approval, so its contract goes straight to the customer. Everything
  // else is agreed by the contractor first.
  const needsContractor = request.package?.segment !== 'amc';

  // Only what the customer has actually seen is history; an unagreed draft is simply replaced.
  const previous = request.contract?.status && !['none', 'pending_contractor'].includes(request.contract.status)
    ? [...(request.contract.history || []), revisionSnapshot(request.contract)]
    : (request.contract?.history || []);

  // Not accepted yet, checked again in the write so a customer accepting this very moment wins.
  const updated = await PackageRequest.findOneAndUpdate(
    { _id: requestId, 'contract.status': { $ne: 'accepted' } },
    {
      $set: {
        contract: {
          status: needsContractor ? 'pending_contractor' : 'sent',
          number,
          revision,
          ...priced,
          history: previous,
          changesFromPrevious: needsContractor
            ? diffQuotes(previous[previous.length - 1], {
              ...priced,
              durationDays: data.durationDays,
              scope: data.scope,
              terms,
              inclusions: data.inclusions,
              exclusions: data.exclusions,
            })
            : null,
          durationDays: data.durationDays,
          scope: data.scope,
          inclusions: data.inclusions || [],
          exclusions: data.exclusions || [],
          terms,
          supplyTerms,
          sentAt: now,
          validUntil,
          respondedAt: null,
          responseNote: '',
          contractorConfirmation: needsContractor
            ? { status: 'pending', respondedAt: null, declineNote: '' }
            : null,
        },
        ...(needsContractor ? {} : { status: 'quoted' }),
        updatedBy: performer,
      },
    },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('The customer has already accepted a contract for this request');

  if (needsContractor) {
    tell({
      ownerType: 'CONTRACTOR',
      ownerId: String(request.assignedContractorId),
      title: 'Check the quotation and confirm',
      message: `${number} for the ${updated.site?.city} site — ₹${Number(updated.contract.contractorValue ?? priced.price).toLocaleString('en-IN')}`
        + `${updated.contract.contractorValue != null ? ' for your part; the company supplies some material' : ''}. `
        + 'The customer sees it once you confirm you can do the work at this price.',
      link: contractorLink(requestId),
      metadata: { packageRequestId: String(requestId) },
    });
    // The quotation they were looking at has just been withdrawn.
    if (request.contract?.status === 'sent') {
      tell({
        ownerType: 'USER',
        ownerId: String(request.customerId),
        title: 'Your quotation is being updated',
        message: 'Our team is revising your quotation. You will be told when the new one is ready.',
        link: customerVisitLink(updated, requestId),
        metadata: { packageRequestId: String(requestId) },
      });
    }
  } else {
    tellContractReady(updated);
    tell({
      ownerType: 'CONTRACTOR',
      ownerId: String(request.assignedContractorId),
      title: 'Contract sent to the customer',
      message: `The office has sent ${number} for the ${updated.site?.city} site. You will be told when they respond.`,
      link: contractorLink(requestId),
      metadata: { packageRequestId: String(requestId) },
    });
  }
  await audit('package_request.contract_sent', {
    entityId: requestId,
    after: {
      number,
      price: priced.price,
      revision,
      mode: priced.mode,
      lines: priced.lineItems.length,
      ...(priced.contractorValue != null
        ? { contractorValue: priced.contractorValue, companyMaterialValue: priced.companyMaterialValue, ...priced.supply }
        : {}),
    },
    performedBy: performer,
  });
  return updated;
};

// ---------- Customer: accept or decline the contract ----------

const respond = async (customerId, requestId, accept, { note = '' } = {}) => {
  const now = new Date();
  // The contractor agreed before the customer saw it, unless this quotation predates that step.
  const current = await PackageRequest.findOne({ _id: requestId, customerId }).select('contract').lean();
  const preAgreed = current?.contract?.contractorConfirmation?.status === 'accepted';
  const updated = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      customerId,
      'contract.status': 'sent',
      // Exactly the revision that was read, so `preAgreed` still describes it.
      'contract.revision': current?.contract?.revision,
      // An offer that lapsed can no longer be accepted; the office has to send it again.
      ...(accept ? { 'contract.validUntil': { $gt: now } } : {}),
    },
    {
      $set: {
        'contract.status': accept ? 'accepted' : 'rejected',
        'contract.respondedAt': now,
        'contract.responseNote': note,
        ...(accept ? {
          status: 'won',
          // The customer saying yes is only half of it — the contractor still has
          // to confirm before work starts and their site-visit fee is refunded.
          ...(preAgreed
            ? {}
            : { 'contract.contractorConfirmation': { status: 'pending', respondedAt: null, declineNote: '' } }),
        } : {}),
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    const existing = await PackageRequest.findOne({ _id: requestId, customerId }).select('contract').lean();
    if (!existing) throw new ValidationError('Request not found');
    if (existing.contract?.status === 'sent') {
      throw new ValidationError('This contract has expired. Ask our team to send it again.');
    }
    throw new ValidationError(
      existing.contract?.status === 'accepted' || existing.contract?.status === 'rejected'
        ? `You have already ${existing.contract.status === 'accepted' ? 'accepted' : 'declined'} this contract`
        : 'There is no contract waiting for your answer',
    );
  }

  const ref = reference(requestId);

  notifyAdmins({
    source: 'NEW_LEAD',
    title: accept ? 'Contract accepted' : 'Contract declined',
    message: accept
      ? `${updated.contact?.name} accepted ${updated.contract.number} (${ref}) for ₹${Number(updated.contract.price).toLocaleString('en-IN')}.${preAgreed ? '' : ' Waiting for the contractor to confirm.'}`
      : `${updated.contact?.name} declined ${updated.contract.number} (${ref})${note ? `: ${note}` : '.'}`,
    link: segmentPath(updated),
    metadata: { packageRequestId: String(requestId), segment: updated.package?.segment || '' },
  }).catch(() => {});
  if (updated.assignedContractorId) {
    tell({
      ownerType: 'CONTRACTOR',
      ownerId: String(updated.assignedContractorId),
      title: !accept ? 'The customer declined the contract'
        : (preAgreed ? 'Customer accepted — the project has started' : 'Customer accepted — confirm to proceed'),
      message: !accept
        ? `${updated.contract.number} was declined. The office will follow up with the customer.`
        : `${updated.contract.number} accepted for the ${updated.site?.city} site. ${updated.contract.contractorValue != null ? 'Your part is' : 'The price is'} ₹${Number(updated.contract.contractorValue ?? updated.contract.price).toLocaleString('en-IN')}. `
          + (preAgreed
            ? 'You had already confirmed it, so nothing more is needed from you.'
            : 'Confirm it to start work — your site visit fee is refunded once you do.'),
      link: contractorLink(requestId),
      metadata: { packageRequestId: String(requestId) },
    });
  }
  await audit(accept ? 'package_request.contract_accepted' : 'package_request.contract_declined', {
    entityId: requestId,
    after: { number: updated.contract.number, note },
    performedBy: { userId: customerId, role: 'USER', actionAt: now },
  });
  logger.info(`[construction] contract ${updated.contract.number} ${accept ? 'accepted' : 'declined'}`);
  if (accept && preAgreed) {
    // The acceptance is already saved, so a failure here must reach the office, not the customer.
    try {
      await startProject(updated, String(updated.assignedContractorId));
    } catch (error) {
      logger.error(`[construction] project not created for ${requestId}: ${error.message}`);
      notifyAdmins({
        source: 'PROJECT_STATUS',
        title: 'Project was not created',
        message: `${updated.contract.number} (${ref}) was accepted but the project could not be created: ${error.message}`,
        link: segmentPath(updated),
        metadata: { packageRequestId: String(requestId) },
      }).catch(() => {});
    }
  }
  return getCustomerRequest(customerId, requestId);
};

export const acceptContract = (customerId, requestId, body) => respond(customerId, requestId, true, body);
export const declineContract = (customerId, requestId, body) => respond(customerId, requestId, false, body);

/** Both sides have committed: refund the contractor's visit fee, create the project, tell the customer. */
const startProject = async (updated, contractorId) => {
  const { createProjectFromPackageContract } = await import('./project.service.js');
  const requestId = updated._id;
  const now = new Date();
  const ref = reference(requestId);

  // Earned back now that the contractor has genuinely committed. Best effort —
  // the confirmation itself is already recorded and must not unwind if this fails.
  if (updated.acceptanceFee?.amount > 0 && !updated.acceptanceFee?.refundedAt) {
    try {
      const feeAmount = updated.acceptanceFee.amount;
      const { transaction } = await creditWallet({
        entityType: 'contractor',
        entityId: String(contractorId),
        amount: feeAmount,
        description: `Site visit acceptance fee refunded — ${ref} contract confirmed`,
        category: 'site_visit_acceptance_fee',
        module: 'construction',
        metadata: { packageRequestId: String(requestId) },
        // A refund of their own fee, not new earnings — must not inflate totalEarnings.
        countAsEarning: false,
      });
      await PackageRequest.updateOne(
        { _id: requestId },
        { $set: { 'acceptanceFee.refundedAt': now, 'acceptanceFee.refundTransactionId': transaction._id } },
      );
      debitWallet({
        entityType: 'admin',
        entityId: 'platform',
        amount: feeAmount,
        description: `Site visit acceptance fee refunded to contractor ${contractorId}`,
        category: 'site_visit_acceptance_fee',
        module: 'construction',
        metadata: { packageRequestId: String(requestId), contractorId: String(contractorId) },
      }).catch((err) => {
        logger.error(`[construction] admin debit for site visit fee refund failed (${requestId}): ${err.message}`);
      });
      updated.acceptanceFee.refundedAt = now;
    } catch (err) {
      logger.error(`[construction] site visit acceptance fee refund failed for ${requestId}: ${err.message}`);
    }
  }

  // Both sides have now committed — this is a live project, same as the
  // enquiry pipeline's `confirmQuotationByContractor`. Not wrapped in the
  // refund's try/catch: a failure here is a real problem the caller needs to
  // see, not something to swallow.
  const project = await createProjectFromPackageContract(requestId);

  // An AMC contract has maintenance visits to lay out now that both sides have committed.
  if (updated.package?.segment === 'amc') {
    try {
      await createVisitSchedule(updated, project);
    } catch (err) {
      logger.error(`[amc] could not schedule visits for ${requestId}: ${err.message}`);
    }
  }

  notify({
    ownerType: 'USER',
    ownerId: String(updated.customerId),
    source: 'PROJECT_STATUS',
    title: 'Your project has started',
    message: `${updated.contract.number} confirmed for the ${updated.site?.city} site. Fund it to get moving.`,
    link: project ? customerProjectLink(updated, project._id) : customerVisitLink(updated, requestId),
    metadata: { packageRequestId: String(requestId), projectId: project ? String(project._id) : '' },
  }).catch(() => {});

  return project;
};

// ---------- Contractor: confirm or decline the contract ----------

/**
 * The contractor's half of the handshake. Normally it comes FIRST: the office's quotation
 * waits in `pending_contractor` and only reaches the customer once confirmed here. A
 * contract accepted before that step existed is still confirmed afterwards.
 *
 * The site-visit acceptance fee is refunded only when both sides have committed (see
 * `startProject`). Idempotent: confirming twice returns the same state.
 */
export const confirmContractByContractor = async (contractorId, requestId, { revision } = {}) => {
  const now = new Date();
  const { createProjectFromPackageContract } = await import('./project.service.js');

  const existing = await PackageRequest.findOne({ _id: requestId, assignedContractorId: contractorId }).lean();
  if (!existing) throw new ValidationError('This request is not assigned to you');
  if (existing.contract?.contractorConfirmation?.status === 'accepted') {
    if (existing.contract.status !== 'accepted') return contractorDetailView(existing, contractorId);
    const project = await createProjectFromPackageContract(requestId);
    return { ...contractorDetailView(existing, contractorId), project };
  }

  if (existing.contract?.status === 'pending_contractor') {
    if (revision && revision !== existing.contract.revision) {
      throw new ValidationError('The office has revised this quotation. Reload and check it again.');
    }
    // The customer's time to answer starts now, not when the office wrote it.
    const validFor = existing.contract.validUntil - existing.contract.sentAt;
    const released = await PackageRequest.findOneAndUpdate(
      {
        _id: requestId,
        assignedContractorId: contractorId,
        status: { $ne: 'lost' },
        'contract.status': 'pending_contractor',
        'contract.revision': existing.contract.revision,
        'contract.contractorConfirmation.status': 'pending',
      },
      {
        $set: {
          'contract.status': 'sent',
          'contract.sentAt': now,
          'contract.validUntil': new Date(now.getTime() + validFor),
          'contract.contractorConfirmation': { status: 'accepted', respondedAt: now, declineNote: '' },
          status: 'quoted',
        },
      },
      { new: true },
    ).lean();
    if (!released) throw new ValidationError('This quotation is no longer waiting for your confirmation');

    tellContractReady(released);
    notifyAdmins({
      source: 'PROJECT_STATUS',
      title: 'Contractor confirmed the quotation',
      message: `${released.contract.number} has now gone to the customer.`,
      link: segmentPath(released),
      metadata: { packageRequestId: String(requestId), segment: released.package?.segment || '' },
    }).catch(() => {});
    await audit('package_request.contract_confirmed_by_contractor', {
      entityId: requestId,
      after: { number: released.contract.number, sentToCustomer: true },
      performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
    });
    return contractorDetailView(released, contractorId);
  }

  if (existing.contract?.status !== 'accepted') {
    throw new ValidationError('There is no quotation waiting for your confirmation');
  }

  const updated = await PackageRequest.findOneAndUpdate(
    { _id: requestId, assignedContractorId: contractorId, 'contract.status': 'accepted' },
    {
      $set: {
        'contract.contractorConfirmation': { status: 'accepted', respondedAt: now, declineNote: '' },
      },
    },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('There is no accepted contract waiting for your confirmation');

  const project = await startProject(updated, contractorId);

  await audit('package_request.contract_confirmed_by_contractor', {
    entityId: requestId,
    after: { number: updated.contract.number, projectId: project ? String(project._id) : null },
    performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
  });
  logger.info(`[construction] contract ${updated.contract.number} confirmed by contractor`);
  return { ...contractorDetailView(updated, contractorId), project };
};

/** The contractor cannot take this on after all. The fee already charged is NOT refunded — see `respond()`'s doc comment. */
export const declineContractByContractor = async (contractorId, requestId, { note = '' } = {}) => {
  const now = new Date();

  // Turned down before the customer ever saw it: between the contractor and the office only.
  const draft = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      assignedContractorId: contractorId,
      'contract.status': 'pending_contractor',
      'contract.contractorConfirmation.status': 'pending',
    },
    { $set: { 'contract.contractorConfirmation': { status: 'declined', respondedAt: now, declineNote: note } } },
    { new: true },
  ).lean();
  if (draft) {
    notifyAdmins({
      source: 'PROJECT_STATUS',
      title: 'Contractor did not agree to the quotation',
      message: `${draft.contract.number} has not gone to the customer${note ? `: ${note}` : '.'} Revise it and send it again.`,
      link: segmentPath(draft),
      metadata: { packageRequestId: String(requestId), segment: draft.package?.segment || '' },
    }).catch(() => {});
    await audit('package_request.contract_declined_by_contractor', {
      entityId: requestId,
      after: { number: draft.contract.number, note },
      performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
    });
    return contractorDetailView(draft, contractorId);
  }

  const updated = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      assignedContractorId: contractorId,
      'contract.status': 'accepted',
      'contract.contractorConfirmation.status': { $ne: 'accepted' },
    },
    {
      $set: {
        'contract.contractorConfirmation': { status: 'declined', respondedAt: now, declineNote: note },
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    const existing = await PackageRequest.findOne({ _id: requestId, assignedContractorId: contractorId }).select('contract').lean();
    if (!existing) throw new ValidationError('This request is not assigned to you');
    if (existing.contract?.contractorConfirmation?.status === 'accepted') {
      throw new ValidationError('You have already confirmed this contract');
    }
    throw new ValidationError('There is no accepted contract waiting for your response');
  }

  const ref = reference(requestId);
  notify({
    ownerType: 'USER',
    ownerId: String(updated.customerId),
    source: 'NEW_LEAD',
    title: 'Contractor could not take this on',
    message: note
      ? `${updated.contract.number} — ${note}`
      : `The contractor was unable to confirm ${updated.contract.number}. Our team will follow up.`,
    link: customerVisitLink(updated, requestId),
    metadata: { packageRequestId: String(requestId) },
  }).catch(() => {});
  notifyAdmins({
    source: 'NEW_LEAD',
    title: 'Contractor declined a confirmed contract',
    message: `${updated.contract.number} (${ref}) was accepted by the customer but the contractor could not confirm it${note ? `: ${note}` : '.'}`,
    link: segmentPath(updated),
    metadata: { packageRequestId: String(requestId), segment: updated.package?.segment || '' },
  }).catch(() => {});

  await audit('package_request.contract_declined_by_contractor', {
    entityId: requestId,
    after: { number: updated.contract.number, note },
    performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
  });
  logger.info(`[construction] contract ${updated.contract.number} declined by contractor`);
  return contractorDetailView(updated, contractorId);
};
