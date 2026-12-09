import crypto from 'node:crypto';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { logger } from '../../../utils/logger.js';
import { AmcVisit } from '../models/amcVisit.model.js';
import { notify, notifyAdmins } from '../../construction/services/notify.service.js';
import { ConstructionProject } from '../../construction/models/constructionProject.model.js';
import { ContractorProfile } from '../../construction/models/contractorProfile.model.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { settleAmcPayouts, visitPayouts } from './amcPayout.service.js';

/**
 * The maintenance visits of a running AMC contract.
 *
 * A contract with N visits gets N dates spread evenly across its term the moment the contractor
 * confirms it. The dates are just a starting plan: the office can move any one, and whoever does
 * the work (the contractor, or the office on their behalf) marks it completed.
 */

const DAY = 24 * 60 * 60 * 1000;
const AVG_MONTH_DAYS = 30.4375;

const newOtp = () => String(crypto.randomInt(100000, 1000000));
const MAX_OTP_ATTEMPTS = 5;

const reference = (id) => `#${String(id).slice(-6).toUpperCase()}`;

const audit = (action, extra) => recordAudit({
  module: 'amc',
  entityType: 'visit',
  ...extra,
  action,
});

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(9, 0, 0, 0); // visits are "that day"; 9 am keeps them stable across time zones
  return d;
};

/**
 * `count` dates evenly spaced inside a term, with a margin at both ends — 4 visits over a year
 * fall at roughly month 2.4, 4.8, 7.2 and 9.6, never on day one and never on the last day.
 */
export const planVisitDates = (from, months, count) => {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (!n) return [];
  const termDays = Math.max(1, Math.round((Number(months) || 12) * AVG_MONTH_DAYS));
  const start = new Date(from).getTime();
  return Array.from({ length: n }, (_, i) => startOfDay(start + Math.round(((i + 1) * termDays) / (n + 1)) * DAY));
};

const customerLink = (request) => `/amc/projects/${request.projectId || ''}`.replace(/\/$/, '') || '/amc/visits';

// ---------- Creating the schedule ----------

/**
 * Lay out the visits of a confirmed contract. Idempotent: the unique (request, sequence) index
 * means a retried confirmation never produces a second set.
 */
export const createVisitSchedule = async (request, project = null, { from = new Date() } = {}) => {
  const quote = request?.amcQuote;
  const total = Number(quote?.totalVisits) || 0;
  if (!total || !request?.assignedContractorId) return [];

  const existing = await AmcVisit.countDocuments({ packageRequestId: request._id });
  if (existing > 0) return AmcVisit.find({ packageRequestId: request._id }).sort({ sequence: 1 }).lean();

  const dates = planVisitDates(from, quote.durationMonths, total);
  const site = {
    address: request.site?.address || '',
    area: request.site?.area || '',
    city: request.site?.city || '',
  };
  const rows = dates.map((dueDate, i) => ({
    packageRequestId: request._id,
    projectId: project?._id || request.projectId || null,
    customerId: request.customerId,
    contractorId: request.assignedContractorId,
    planName: request.package?.name || '',
    serviceTypeName: quote.serviceTypeName || '',
    site,
    sequence: i + 1,
    totalVisits: total,
    dueDate,
    otp: { code: newOtp(), attempts: 0 },
  }));

  try {
    await AmcVisit.insertMany(rows, { ordered: true });
  } catch (error) {
    // Lost a race with a retry: the winner's rows are the schedule.
    if (error?.code !== 11000) throw error;
  }

  await audit('amc_visits.scheduled', {
    entityId: request._id,
    after: { visits: total, first: dates[0], last: dates[dates.length - 1] },
  });
  logger.info(`[amc] scheduled ${total} visit(s) for ${reference(request._id)}`);
  return AmcVisit.find({ packageRequestId: request._id }).sort({ sequence: 1 }).lean();
};

// ---------- Views ----------

const performerName = (p) => (p ? p.name || p.role?.toLowerCase() || '' : '');

const baseView = (v) => ({
  id: String(v._id),
  sequence: v.sequence,
  totalVisits: v.totalVisits,
  dueDate: v.dueDate,
  status: v.status,
  overdue: v.status === 'scheduled' && new Date(v.dueDate).getTime() + DAY < Date.now(),
  // A visit opens the day before it is due (the same moment the customer's OTP appears).
  startsFrom: new Date(new Date(v.dueDate).getTime() - DAY),
  canStart: v.status === 'scheduled' && !v.startedAt && Date.now() >= new Date(v.dueDate).getTime() - DAY,
  started: Boolean(v.startedAt),
  startedAt: v.startedAt || null,
  progress: v.progress || 0,
  completedAt: v.completedAt || null,
  completedBy: performerName(v.completedBy),
  note: v.contractorNote || '',
  photos: v.photos || [],
  rescheduled: (v.rescheduleHistory || []).length > 0,
});

/**
 * What the customer sees about their visits. The visit's OTP is shown only from the day before it is due,
 * while it is waiting for the contractor — it is what the customer reads out when they arrive.
 */
export const toCustomerVisit = (v, { withOtp = false } = {}) => {
  const view = baseView(v);
  const soon = new Date(v.dueDate).getTime() <= Date.now() + DAY;
  if (withOtp && v.status === 'scheduled' && !v.startedAt && v.otp?.code && soon) {
    view.otp = { code: v.otp.code, attemptsLeft: Math.max(0, MAX_OTP_ATTEMPTS - (v.otp.attempts || 0)) };
  }
  return view;
};

/** What the contractor needs to turn up. */
export const toContractorVisit = (v, payout = null) => ({
  ...baseView(v),
  payout,
  requestId: String(v.packageRequestId),
  reference: reference(v.packageRequestId),
  planName: v.planName,
  serviceTypeName: v.serviceTypeName,
  site: v.site,
});

/** The office's row: everything, and who it is for. */
export const toAdminVisit = (v, payout = null) => ({
  ...toContractorVisit(v, payout),
  customer: v.customer || null,
  contractor: v.contractor || null,
  rescheduleHistory: (v.rescheduleHistory || []).map((h) => ({
    from: h.from, to: h.to, reason: h.reason || '', at: h.at, by: performerName(h.by),
  })),
});

/** A visit created before visits had an OTP gets one the first time the customer's app asks for it. */
const ensureOtps = async (rows) => {
  for (const v of rows) {
    if (v.status === 'scheduled' && !v.startedAt && !v.otp?.code) {
      const code = newOtp();
      await AmcVisit.updateOne({ _id: v._id, 'otp.code': { $exists: false } }, { $set: { 'otp.code': code } });
      const fresh = await AmcVisit.findById(v._id).select('+otp.code').lean();
      v.otp = { code: fresh?.otp?.code || code, attempts: fresh?.otp?.attempts || 0 };
    }
  }
  return rows;
};

/** `withOtp` is for the customer's own screens only — never for anything a contractor can read. */
export const listVisitsForRequest = async (requestId, { withOtp = false } = {}) => {
  const query = AmcVisit.find({ packageRequestId: requestId }).sort({ sequence: 1 });
  if (withOtp) query.select('+otp.code');
  const rows = await query.lean();
  if (withOtp) await ensureOtps(rows);
  return rows.map((v) => toCustomerVisit(v, { withOtp }));
};

export const listCustomerVisits = async (customerId, { requestId } = {}) => {
  const filter = { customerId };
  if (requestId) filter.packageRequestId = requestId;
  const rows = await AmcVisit.find(filter).select('+otp.code').sort({ dueDate: 1 }).lean();
  await ensureOtps(rows);
  return rows.map((v) => toCustomerVisit(v, { withOtp: true }));
};

/** What each visit pays the contractor and where that payment stands, for a set of visit rows. */
const payoutsFor = async (rows) => {
  const projectIds = [...new Set(rows.map((v) => String(v.projectId || '')).filter(Boolean))];
  const out = new Map();
  if (!projectIds.length) return out;
  const [projects, visits] = await Promise.all([
    ConstructionProject.find({ _id: { $in: projectIds } }).select('amcPayout amcPaidNet').lean(),
    AmcVisit.find({ projectId: { $in: projectIds } }).select('projectId sequence status').lean(),
  ]);
  for (const project of projects) {
    const mine = visits.filter((v) => String(v.projectId) === String(project._id));
    for (const [id, payout] of visitPayouts(project, mine)) out.set(id, payout);
  }
  return out;
};

export const listContractorVisits = async (contractorId, { status } = {}) => {
  const filter = { contractorId };
  if (status === 'scheduled' || status === 'completed') filter.status = status;
  const rows = await AmcVisit.find(filter).sort({ dueDate: 1 }).limit(200).lean();
  const payouts = await payoutsFor(rows);
  return rows.map((v) => toContractorVisit(v, payouts.get(String(v._id)) || null));
};

/** The office's visit list, filtered by status / a request / a date range, with names filled in. */
export const listAdminVisits = async ({
  status, requestId, from, to, overdue, page = 1, limit = 30,
} = {}) => {
  const filter = {};
  if (status === 'scheduled' || status === 'completed' || status === 'cancelled') filter.status = status;
  if (requestId) filter.packageRequestId = requestId;
  if (from || to) {
    filter.dueDate = {};
    if (from) filter.dueDate.$gte = new Date(from);
    if (to) filter.dueDate.$lte = new Date(to);
  }
  if (overdue === 'true' || overdue === true) {
    filter.status = 'scheduled';
    filter.dueDate = { ...(filter.dueDate || {}), $lt: new Date(Date.now() - DAY) };
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 30, 100));
  const safePage = Math.max(1, Number(page) || 1);
  const [rows, total, counts] = await Promise.all([
    AmcVisit.find(filter)
      .populate('customerId', 'name phone')
      .populate('contractorId', 'businessName ownerName phone')
      .sort({ dueDate: 1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    AmcVisit.countDocuments(filter),
    AmcVisit.aggregate([{ $group: { _id: '$status', total: { $sum: 1 } } }]),
  ]);

  const payouts = await payoutsFor(rows);
  const byStatus = Object.fromEntries(counts.map((c) => [c._id, c.total]));
  const overdueCount = await AmcVisit.countDocuments({ status: 'scheduled', dueDate: { $lt: new Date(Date.now() - DAY) } });

  return {
    rows: rows.map((v) => toAdminVisit({
      ...v,
      packageRequestId: v.packageRequestId,
      customer: v.customerId ? { id: String(v.customerId._id), name: v.customerId.name || '', phone: v.customerId.phone || '' } : null,
      contractor: v.contractorId
        ? { id: String(v.contractorId._id), name: v.contractorId.businessName || v.contractorId.ownerName || '', phone: v.contractorId.phone || '' }
        : null,
    }, payouts.get(String(v._id)) || null)),
    meta: { total, page: safePage, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
    counts: {
      scheduled: byStatus.scheduled || 0,
      completed: byStatus.completed || 0,
      cancelled: byStatus.cancelled || 0,
      overdue: overdueCount,
    },
  };
};

/**
 * One row per CONTRACT (booking) rather than per visit: how far its visits have got, when the next one is
 * due and whether any is late. Opening a row shows that contract's visits (see `listAdminVisits`).
 * `filter`: 'active' (visits still to do), 'overdue', 'completed' (nothing left to do) or 'all'.
 */
export const listAdminVisitContracts = async ({ filter = 'active', search = '', page = 1, limit = 20 } = {}) => {
  const overdueBefore = new Date(Date.now() - DAY);
  const groups = await AmcVisit.aggregate([
    {
      $group: {
        _id: '$packageRequestId',
        projectId: { $first: '$projectId' },
        customerId: { $first: '$customerId' },
        contractorId: { $first: '$contractorId' },
        planName: { $first: '$planName' },
        city: { $first: '$site.city' },
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        scheduled: { $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] } },
        started: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'scheduled'] }, { $ne: ['$startedAt', null] }] }, 1, 0] } },
        overdue: {
          $sum: { $cond: [{ $and: [{ $eq: ['$status', 'scheduled'] }, { $lt: ['$dueDate', overdueBefore] }] }, 1, 0] },
        },
        nextDue: { $min: { $cond: [{ $eq: ['$status', 'scheduled'] }, '$dueDate', null] } },
        lastCompleted: { $max: '$completedAt' },
        createdAt: { $min: '$createdAt' },
      },
    },
  ]);

  const [customers, contractors] = await Promise.all([
    FoodUser.find({ _id: { $in: groups.map((g) => g.customerId) } }).select('name phone').lean(),
    ContractorProfile.find({ _id: { $in: groups.map((g) => g.contractorId) } }).select('businessName ownerName phone').lean(),
  ]);
  const customerById = new Map(customers.map((c) => [String(c._id), c]));
  const contractorById = new Map(contractors.map((c) => [String(c._id), c]));

  let rows = groups.map((g) => ({
    requestId: String(g._id),
    reference: reference(g._id),
    projectId: g.projectId ? String(g.projectId) : null,
    plan: g.planName,
    city: g.city || '',
    customer: customerById.get(String(g.customerId))
      ? { name: customerById.get(String(g.customerId)).name || '', phone: customerById.get(String(g.customerId)).phone || '' }
      : null,
    contractor: contractorById.get(String(g.contractorId))
      ? {
        name: contractorById.get(String(g.contractorId)).businessName || contractorById.get(String(g.contractorId)).ownerName || '',
        phone: contractorById.get(String(g.contractorId)).phone || '',
      }
      : null,
    total: g.total,
    completed: g.completed,
    cancelled: g.cancelled,
    scheduled: g.scheduled,
    inProgress: g.started,
    overdue: g.overdue,
    nextDue: g.nextDue,
    lastCompleted: g.lastCompleted,
    createdAt: g.createdAt,
  }));

  const counts = {
    all: rows.length,
    active: rows.filter((r) => r.scheduled > 0).length,
    overdue: rows.filter((r) => r.overdue > 0).length,
    completed: rows.filter((r) => r.scheduled === 0).length,
  };

  if (filter === 'active') rows = rows.filter((r) => r.scheduled > 0);
  else if (filter === 'overdue') rows = rows.filter((r) => r.overdue > 0);
  else if (filter === 'completed') rows = rows.filter((r) => r.scheduled === 0);

  const term = String(search || '').trim().toLowerCase();
  if (term) {
    rows = rows.filter((r) => [r.customer?.name, r.customer?.phone, r.contractor?.name, r.plan, r.reference, r.city]
      .some((x) => String(x || '').toLowerCase().includes(term)));
  }

  // The ones needing attention first (late), then by whichever visit is coming up soonest.
  rows.sort((a, b) => (b.overdue - a.overdue)
    || ((a.nextDue ? new Date(a.nextDue).getTime() : Infinity) - (b.nextDue ? new Date(b.nextDue).getTime() : Infinity))
    || (new Date(b.createdAt) - new Date(a.createdAt)));

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const safePage = Math.max(1, Number(page) || 1);
  const total = rows.length;
  return {
    rows: rows.slice((safePage - 1) * safeLimit, safePage * safeLimit),
    meta: { total, page: safePage, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
    counts,
  };
};

// ---------- Doing the work ----------

const tellAllVisitsDone = async (request, requestId) => {
  const remaining = await AmcVisit.countDocuments({ packageRequestId: requestId, status: 'scheduled' });
  if (remaining > 0) return;
  notify({
    ownerType: 'USER',
    ownerId: String(request.customerId),
    source: 'PROJECT_STATUS',
    title: 'All maintenance visits are done',
    message: `Every scheduled visit of your ${request.planName} plan is complete. Any remaining balance can be paid now.`,
    link: customerLink(request),
    metadata: { packageRequestId: String(requestId), stage: 'amc_visits_done' },
  }).catch(() => {});
  notifyAdmins({
    source: 'PROJECT_STATUS',
    title: 'AMC visits completed',
    message: `All visits of ${request.planName} (${reference(requestId)}) are completed. The balance payment is now open.`,
    link: '/admin/amc/visits',
    metadata: { packageRequestId: String(requestId) },
  }).catch(() => {});
};

const finishVisit = async (filter, performer, { note = '', photos = [] } = {}) => {
  const now = new Date();
  const updated = await AmcVisit.findOneAndUpdate(
    { ...filter, status: 'scheduled' },
    {
      $set: {
        status: 'completed',
        progress: 100,
        completedAt: now,
        completedBy: performer,
        contractorNote: String(note || '').trim().slice(0, 1000),
        photos: (photos || []).filter(Boolean).slice(0, 10),
      },
    },
    { new: true },
  ).lean();
  if (!updated) return null;

  notify({
    ownerType: 'USER',
    ownerId: String(updated.customerId),
    source: 'PROJECT_STATUS',
    title: `Maintenance visit ${updated.sequence} of ${updated.totalVisits} done`,
    message: `${updated.planName}: visit ${updated.sequence} was completed${updated.sequence < updated.totalVisits ? '. We will remind you before the next one.' : '.'}`,
    link: `/amc/projects/${updated.projectId || ''}`.replace(/\/$/, '') || '/amc/visits',
    metadata: { packageRequestId: String(updated.packageRequestId), visitId: String(updated._id) },
  }).catch(() => {});
  await audit('amc_visit.completed', {
    entityId: updated._id,
    after: { requestId: String(updated.packageRequestId), sequence: updated.sequence, by: performer?.role },
    performedBy: { userId: performer?.id, role: performer?.role, actionAt: now },
  });
  await tellAllVisitsDone(updated, updated.packageRequestId);
  // The visit is done: pay the contractor what it earns (and whatever else is now payable).
  await settleAmcPayouts(updated.projectId);
  return updated;
};

/** The contractor reaches the site: the customer reads out the visit's OTP and the contractor types it in. */
export const startVisitByContractor = async (contractorId, visitId, otpRaw) => {
  const visit = await AmcVisit.findOne({ _id: visitId, contractorId }).select('+otp.code');
  if (!visit) throw new ValidationError('Visit not found');
  if (visit.status !== 'scheduled') throw new ValidationError('This visit is already closed');
  if (visit.startedAt) return toContractorVisit(visit.toObject());
  const opensAt = new Date(new Date(visit.dueDate).getTime() - DAY);
  if (Date.now() < opensAt.getTime()) {
    throw new ValidationError(
      `This visit opens on ${opensAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. You can start it from the day before it is due.`,
    );
  }
  if ((visit.otp?.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    throw new ValidationError('Too many wrong attempts. Ask the customer to open their app for a fresh code, or ask the office.');
  }

  const given = String(otpRaw || '').replace(/\D/g, '');
  if (given.length !== 6) throw new ValidationError('Enter the 6-digit OTP');
  const expected = String(visit.otp?.code || '');
  if (expected.length !== 6 || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    await AmcVisit.updateOne({ _id: visit._id }, { $inc: { 'otp.attempts': 1 } });
    const left = Math.max(0, MAX_OTP_ATTEMPTS - ((visit.otp?.attempts || 0) + 1));
    throw new ValidationError(left
      ? `That OTP is not right. ${left} attempt${left === 1 ? '' : 's'} left.`
      : 'Too many wrong attempts. Ask the office to help.');
  }

  const started = await AmcVisit.findOneAndUpdate(
    { _id: visit._id, status: 'scheduled', startedAt: null },
    { $set: { startedAt: new Date(), progress: 0 }, $unset: { 'otp.code': '' } },
    { new: true },
  ).lean();
  if (!started) throw new ValidationError('This visit was already started');
  notify({
    ownerType: 'USER', ownerId: String(started.customerId), source: 'PROJECT_STATUS',
    title: 'Your maintenance visit has started',
    message: `${started.planName}: visit ${started.sequence} of ${started.totalVisits} is under way.`,
    link: `/amc/projects/${started.projectId || ''}`.replace(/\/$/, '') || '/amc/visits',
    metadata: { visitId: String(started._id) },
  }).catch(() => {});
  await audit('amc_visit.started', { entityId: started._id, after: { sequence: started.sequence } });
  return toContractorVisit(started);
};

/** "How far along is this visit?" — saved as the contractor goes; 100 is reached by completing the visit. */
export const updateVisitProgress = async (contractorId, visitId, { progress, note, photos } = {}) => {
  const visit = await AmcVisit.findOne({ _id: visitId, contractorId });
  if (!visit) throw new ValidationError('Visit not found');
  if (visit.status !== 'scheduled') throw new ValidationError('This visit is already closed');
  if (!visit.startedAt) throw new ValidationError('Start the visit with the customer\'s OTP first');
  const value = Math.round(Number(progress));
  if (!Number.isFinite(value) || value < 0 || value > 99) {
    throw new ValidationError('Save progress between 0 and 99%. Complete the visit when it is 100% done.');
  }
  visit.progress = value;
  if (note !== undefined) visit.contractorNote = String(note || '').trim().slice(0, 1000);
  if (Array.isArray(photos)) visit.photos = photos.filter(Boolean).slice(0, 10);
  await visit.save();
  return toContractorVisit(visit.toObject());
};

export const completeVisitByContractor = async (contractorId, visitId, data = {}) => {
  const current = await AmcVisit.findOne({ _id: visitId, contractorId }).select('status startedAt photos').lean();
  if (!current) throw new ValidationError('Visit not found');
  if (current.status !== 'scheduled') throw new ValidationError('This visit is already closed');
  if (!current.startedAt) throw new ValidationError('Start the visit with the customer\'s OTP first');
  const photos = Array.isArray(data.photos) && data.photos.length ? data.photos : (current.photos || []);
  if (!photos.filter(Boolean).length) throw new ValidationError('Add at least one photo of the work before completing the visit');
  const done = await finishVisit(
    { _id: visitId, contractorId },
    { role: 'CONTRACTOR', id: String(contractorId), name: '' },
    { ...data, photos },
  );
  if (!done) {
    const exists = await AmcVisit.findOne({ _id: visitId, contractorId }).select('status').lean();
    if (!exists) throw new ValidationError('Visit not found');
    throw new ValidationError('This visit is already closed');
  }
  return toContractorVisit(done);
};

export const completeVisitByAdmin = async (visitId, data = {}, reqUser = null) => {
  const done = await finishVisit(
    { _id: visitId },
    { role: 'ADMIN', id: String(reqUser?.userId || reqUser?._id || ''), name: reqUser?.name || 'Office' },
    data,
  );
  if (!done) {
    const exists = await AmcVisit.findById(visitId).select('status').lean();
    if (!exists) throw new ValidationError('Visit not found');
    throw new ValidationError('This visit is already closed');
  }
  return toContractorVisit(done);
};

export const cancelVisit = async (visitId, reqUser = null) => {
  const updated = await AmcVisit.findOneAndUpdate(
    { _id: visitId, status: 'scheduled' },
    { $set: { status: 'cancelled' } },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('Only a scheduled visit can be cancelled');
  await audit('amc_visit.cancelled', {
    entityId: updated._id,
    after: { requestId: String(updated.packageRequestId), sequence: updated.sequence },
    performedBy: { userId: reqUser?.userId, role: 'ADMIN', actionAt: new Date() },
  });
  await tellAllVisitsDone(updated, updated.packageRequestId);
  return toContractorVisit(updated);
};

/** Move one visit to another day. Both the customer and the contractor are told. */
export const rescheduleVisit = async (visitId, { dueDate, reason = '' } = {}, reqUser = null) => {
  const target = new Date(dueDate);
  if (Number.isNaN(target.getTime())) throw new ValidationError('Choose a valid date');
  if (target.getTime() < Date.now() - DAY) throw new ValidationError('The new date cannot be in the past');

  const visit = await AmcVisit.findOne({ _id: visitId, status: 'scheduled' });
  if (!visit) throw new ValidationError('Only a scheduled visit can be rescheduled');

  const previous = visit.dueDate;
  visit.rescheduleHistory.push({
    from: previous,
    to: startOfDay(target),
    reason: String(reason || '').trim().slice(0, 300),
    by: { role: 'ADMIN', id: String(reqUser?.userId || ''), name: reqUser?.name || 'Office' },
    at: new Date(),
  });
  visit.dueDate = startOfDay(target);
  visit.reminderSentFor = null;
  await visit.save();

  const when = visit.dueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const line = `Visit ${visit.sequence} of ${visit.totalVisits} (${visit.planName}) is now on ${when}.`;
  notify({
    ownerType: 'USER', ownerId: String(visit.customerId), source: 'PROJECT_STATUS',
    title: 'Maintenance visit rescheduled', message: line,
    link: `/amc/projects/${visit.projectId || ''}`.replace(/\/$/, '') || '/amc/visits',
    metadata: { packageRequestId: String(visit.packageRequestId), visitId: String(visit._id) },
  }).catch(() => {});
  notify({
    ownerType: 'CONTRACTOR', ownerId: String(visit.contractorId), source: 'PROJECT_STATUS',
    title: 'Maintenance visit rescheduled', message: line,
    link: '/contractor/amc-visits',
    metadata: { packageRequestId: String(visit.packageRequestId), visitId: String(visit._id) },
  }).catch(() => {});

  await audit('amc_visit.rescheduled', {
    entityId: visit._id,
    before: { dueDate: previous },
    after: { dueDate: visit.dueDate, reason },
    performedBy: { userId: reqUser?.userId, role: 'ADMIN', actionAt: new Date() },
  });
  return toContractorVisit(visit.toObject());
};

// ---------- Reminders (daily cron) ----------

/** Tell the customer and the contractor about every visit due tomorrow — once per date. */
export const sendDueReminders = async () => {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(from.getTime() + DAY);
  const tomorrowEnd = new Date(from.getTime() + 2 * DAY);

  const due = await AmcVisit.find({
    status: 'scheduled',
    dueDate: { $gte: tomorrowStart, $lt: tomorrowEnd },
    $or: [{ reminderSentFor: null }, { reminderSentFor: { $ne: null, $lt: tomorrowStart } }],
  }).lean();

  let sent = 0;
  for (const v of due) {
    const claimed = await AmcVisit.updateOne(
      { _id: v._id, status: 'scheduled', $or: [{ reminderSentFor: null }, { reminderSentFor: { $ne: v.dueDate } }] },
      { $set: { reminderSentFor: v.dueDate } },
    );
    if (!claimed.modifiedCount) continue;
    const message = `Visit ${v.sequence} of ${v.totalVisits} for ${v.planName} is tomorrow (${new Date(v.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}).`;
    notify({
      ownerType: 'USER', ownerId: String(v.customerId), source: 'PROJECT_STATUS',
      title: 'Maintenance visit tomorrow', message,
      link: `/amc/projects/${v.projectId || ''}`.replace(/\/$/, '') || '/amc/visits',
      metadata: { visitId: String(v._id) },
    }).catch(() => {});
    notify({
      ownerType: 'CONTRACTOR', ownerId: String(v.contractorId), source: 'PROJECT_STATUS',
      title: 'Maintenance visit tomorrow', message: `${message} ${v.site?.city ? `Site: ${v.site.city}.` : ''}`.trim(),
      link: '/contractor/amc-visits',
      metadata: { visitId: String(v._id) },
    }).catch(() => {});
    sent += 1;
  }
  return sent;
};
