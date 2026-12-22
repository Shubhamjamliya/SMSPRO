import { PackageRequest } from '../models/packageRequest.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { getSettings } from './settings.service.js';
import { notify, notifyAdmins } from './notify.service.js';

/**
 * Deadlines on the steps that wait on the contractor or the office. A customer who has paid
 * should never sit in a queue nobody is watching: each overdue item raises one alert, and
 * the dashboard shows how many are still open.
 */
const DEFAULTS = { visitWithinHours: 48, quoteWithinHours: 48, payoutWithinHours: 24 };
const HOUR = 3600000;

const slaHours = async () => {
  const saved = (await getSettings()).slas || {};
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, Number(saved[k]) || v]));
};

/** Mongo filters for everything currently past its deadline. AMC has its own desk. */
const overdueFilters = async () => {
  const hours = await slaHours();
  const before = (h) => new Date(Date.now() - h * HOUR);
  const openRequest = {
    isDeleted: { $ne: true },
    status: { $nin: ['awaiting_payment', 'lost', 'won'] },
    'payment.status': { $ne: 'refunded' },
    'package.segment': { $ne: 'amc' },
    assignedContractorId: { $ne: null },
  };
  return {
    hours,
    visits: {
      ...openRequest,
      'visit.stage': { $ne: 'report_submitted' },
      assignedAt: { $ne: null, $lt: before(hours.visitWithinHours) },
    },
    quotes: {
      ...openRequest,
      'visit.stage': 'report_submitted',
      'visit.report.submittedAt': { $lt: before(hours.quoteWithinHours) },
      'contract.status': { $in: ['none', null] },
    },
    payouts: { status: 'approved', approvedAt: { $lt: before(hours.payoutWithinHours) } },
  };
};

export const countOverdue = async () => {
  const f = await overdueFilters();
  const [visits, quotes, payouts] = await Promise.all([
    PackageRequest.countDocuments(f.visits),
    PackageRequest.countDocuments(f.quotes),
    ProjectStage.countDocuments(f.payouts),
  ]);
  return { visits, quotes, payouts, hours: f.hours };
};

/** Stamp each document once, and answer only the ones this run claimed. */
const claim = async (Model, filter, stampField) => {
  const rows = await Model.find({ ...filter, [stampField]: null }).limit(200).lean();
  const claimed = [];
  for (const row of rows) {
    const result = await Model.updateOne(
      { _id: row._id, [stampField]: null },
      { $set: { [stampField]: new Date() } },
    );
    if (result.modifiedCount) claimed.push(row);
  }
  return claimed;
};

/** One summary per kind, so a backlog does not bury the office in separate alerts. */
const alertOffice = (count, { source, title, message, link }) => (count
  ? notifyAdmins({ source, title, message, link }).catch(() => {})
  : null);

export const alertOverdue = async () => {
  const f = await overdueFilters();
  const visits = await claim(PackageRequest, f.visits, 'sla.visitAlertedAt');
  const quotes = await claim(PackageRequest, f.quotes, 'sla.quoteAlertedAt');
  const payouts = await claim(ProjectStage, f.payouts, 'payoutOverdueAlertedAt');

  for (const request of visits) {
    await notify({
      ownerType: 'CONTRACTOR',
      ownerId: String(request.assignedContractorId),
      source: 'SITE_VISIT_REMINDER',
      title: 'Site visit overdue',
      message: `Visit the site in ${request.site?.city} and submit your report. It was due within ${f.hours.visitWithinHours} hours.`,
      link: `/contractor/package-requests/${request._id}`,
      metadata: { packageRequestId: String(request._id) },
    }).catch(() => {});
  }

  await alertOffice(visits.length, {
    source: 'SITE_VISIT_REMINDER',
    title: 'Site visits overdue',
    message: `${visits.length} site visit(s) have no report after ${f.hours.visitWithinHours} hours.`,
    link: '/admin/construction/end-to-end/residential/requests',
  });
  await alertOffice(quotes.length, {
    source: 'PROJECT_STATUS',
    title: 'Quotations overdue',
    message: `${quotes.length} customer(s) have waited over ${f.hours.quoteWithinHours} hours for a price after the site visit.`,
    link: '/admin/construction/end-to-end/residential/quotations',
  });
  await alertOffice(payouts.length, {
    source: 'STAGE_APPROVED',
    title: 'Contractor payouts overdue',
    message: `${payouts.length} approved stage(s) are unpaid after ${f.hours.payoutWithinHours} hours.`,
    link: '/admin/construction/payments/contractor',
  });

  return { visits: visits.length, quotes: quotes.length, payouts: payouts.length };
};
