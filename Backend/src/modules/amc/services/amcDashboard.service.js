import { PackageRequest } from '../../construction/models/packageRequest.model.js';
import { ConstructionProject } from '../../construction/models/constructionProject.model.js';
import { ContractorProfile } from '../../construction/models/contractorProfile.model.js';
import { AmcVisit } from '../models/amcVisit.model.js';
import { AmcMembership } from '../models/amcMembership.model.js';
import { AmcSubscription } from '../models/amcSubscription.model.js';

const DAY = 24 * 60 * 60 * 1000;
const alive = { isDeleted: { $ne: true } };
const AMC = { 'package.segment': 'amc' };
const ref = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Same rule the requests screen uses for "the office has to pick someone". */
const NEEDS_ASSIGNMENT = {
  ...AMC,
  assignedContractorId: null,
  status: { $nin: ['awaiting_payment', 'lost'] },
  'payment.status': { $ne: 'refunded' },
  'dispatch.state': { $in: ['awaiting_admin', 'unassigned', 'no_contractors'] },
};

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/**
 * The membership business: what has been sold, what it earned, what is about to lapse.
 * "Active" and "expired" are worked out from endsAt, the same way the Members screen does.
 */
const membershipStats = async (now) => {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const in30 = new Date(now.getTime() + 30 * DAY);
  const paid = { 'payment.status': 'paid' };
  // An inspection booking is not a member until the customer pays for the cover.
  const running = { ...paid, status: 'active', bookingType: { $ne: 'inspection' }, endsAt: { $gte: now } };
  // What a sale has really brought in: the advance, plus balances paid, minus refunds.
  const net = {
    $subtract: [
      {
        $add: [
          '$payment.amount',
          {
            $sum: {
              $map: {
                input: { $filter: { input: { $ifNull: ['$dues', []] }, as: 'd', cond: { $eq: ['$$d.status', 'paid'] } } },
                as: 'd',
                in: '$$d.amount',
              },
            },
          },
        ],
      },
      { $sum: '$refunds.amount' },
    ],
  };
  const sum = (match) => AmcSubscription.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: net }, count: { $sum: 1 } } },
  ]);

  const [
    livePlans, hiddenPlans, active, expired, unpaid, expiringSoon,
    allTime, thisMonth, lastMonth, trendRows, byPlan, visitAgg, recent, expiring, needsContractor, toQuote,
  ] = await Promise.all([
    AmcMembership.countDocuments({ ...alive, status: 'active' }),
    AmcMembership.countDocuments({ ...alive, status: 'inactive' }),
    AmcSubscription.countDocuments(running),
    AmcSubscription.countDocuments({ ...running, endsAt: { $lt: now } }),
    AmcSubscription.countDocuments({ status: 'pending_payment' }),
    AmcSubscription.countDocuments({ ...running, endsAt: { $gte: now, $lte: in30 } }),
    sum(paid),
    sum({ ...paid, 'payment.paidAt': { $gte: monthStart } }),
    sum({ ...paid, 'payment.paidAt': { $gte: lastMonthStart, $lt: monthStart } }),
    AmcSubscription.aggregate([
      { $match: { ...paid, 'payment.paidAt': { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { y: { $year: '$payment.paidAt' }, m: { $month: '$payment.paidAt' } },
          sold: { $sum: 1 },
          revenue: { $sum: net },
        },
      },
    ]),
    AmcSubscription.aggregate([
      { $match: paid },
      { $group: { _id: '$plan.name', sold: { $sum: 1 }, revenue: { $sum: net } } },
      { $sort: { sold: -1, revenue: -1 } },
      { $limit: 5 },
    ]),
    AmcSubscription.aggregate([
      { $match: running },
      { $unwind: '$services' },
      { $group: { _id: null, total: { $sum: '$services.visitsTotal' }, used: { $sum: '$services.visitsUsed' } } },
    ]),
    AmcSubscription.find(paid).sort({ 'payment.paidAt': -1 }).limit(6)
      .select('contact plan.name payment.amount payment.paidAt endsAt').lean(),
    AmcSubscription.find({ ...running, endsAt: { $gte: now, $lte: in30 } }).sort({ endsAt: 1 }).limit(5)
      .select('contact plan.name endsAt').lean(),
    AmcSubscription.countDocuments({ status: 'active', endsAt: { $gte: now }, 'services.assignment': 'needs_admin' }),
    AmcSubscription.countDocuments({ status: 'active', bookingType: 'inspection', 'quote.status': 'none', 'services.visitsUsed': { $gte: 1 } }),
  ]);

  const trendMap = new Map(trendRows.map((r) => [`${r._id.y}-${String(r._id.m).padStart(2, '0')}`, r]));
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const row = trendMap.get(monthKey(d));
    return {
      month: monthKey(d),
      label: d.toLocaleDateString('en-IN', { month: 'short' }),
      sold: row?.sold || 0,
      revenue: round2(row?.revenue || 0),
    };
  });

  const visits = visitAgg[0] || { total: 0, used: 0 };
  const a = allTime[0] || { total: 0, count: 0 };
  const t = thisMonth[0] || { total: 0, count: 0 };
  const l = lastMonth[0] || { total: 0, count: 0 };

  return {
    plans: { live: livePlans, hidden: hiddenPlans },
    members: { active, expired, unpaid, expiringSoon, needsContractor, toQuote, totalSold: a.count },
    revenue: { total: round2(a.total), thisMonth: round2(t.total), lastMonth: round2(l.total), soldThisMonth: t.count },
    visits: { available: visits.total, used: visits.used },
    trend,
    topPlans: byPlan.map((p) => ({ name: p._id || 'Plan', sold: p.sold, revenue: round2(p.revenue) })),
    recentMembers: recent.map((r) => ({
      id: String(r._id),
      customer: r.contact?.name || '',
      phone: r.contact?.phone || '',
      plan: r.plan?.name || '',
      amount: r.payment?.amount || 0,
      paidAt: r.payment?.paidAt || null,
      endsAt: r.endsAt || null,
    })),
    expiring: expiring.map((r) => ({
      id: String(r._id),
      customer: r.contact?.name || '',
      phone: r.contact?.phone || '',
      plan: r.plan?.name || '',
      endsAt: r.endsAt,
      daysLeft: Math.max(0, Math.ceil((new Date(r.endsAt).getTime() - now.getTime()) / DAY)),
    })),
  };
};

/** Everything the AMC dashboard shows, in one round trip. */
export const getAmcDashboard = async () => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const weekAhead = new Date(now.getTime() + 7 * DAY);
  const overdueBefore = new Date(now.getTime() - DAY);

  const [
    totalRequests, newThisMonth, awaitingPayment, findingContractor, needsAssignment,
    visitInProgress, toReviewQuote, awaitingCustomer, accepted, declined,
    feeAgg, projectAgg,
    upcomingWeek, overdueVisits, completedThisMonth, scheduledVisits,
    approvedContractors, pendingContractors, registering, approvedNoLocation,
    trendRows, recentRequests, quotesToReview, upcomingVisits, newContractors,
    membership,
  ] = await Promise.all([
    PackageRequest.countDocuments(AMC),
    PackageRequest.countDocuments({ ...AMC, createdAt: { $gte: monthStart } }),
    PackageRequest.countDocuments({ ...AMC, status: 'awaiting_payment' }),
    PackageRequest.countDocuments({
      ...AMC,
      assignedContractorId: null,
      status: { $nin: ['awaiting_payment', 'lost'] },
      'dispatch.state': { $in: ['not_sent', 'sent'] },
    }),
    PackageRequest.countDocuments(NEEDS_ASSIGNMENT),
    PackageRequest.countDocuments({
      ...AMC,
      assignedContractorId: { $ne: null },
      'visit.stage': { $in: ['assigned', 'on_the_way', 'arrived'] },
    }),
    PackageRequest.countDocuments({ ...AMC, 'amcQuote.status': 'submitted' }),
    PackageRequest.countDocuments({ ...AMC, 'contract.status': 'sent' }),
    PackageRequest.countDocuments({ ...AMC, 'contract.status': 'accepted' }),
    PackageRequest.countDocuments({ ...AMC, 'contract.status': 'rejected' }),

    PackageRequest.aggregate([
      { $match: { ...AMC, 'payment.status': 'paid' } },
      { $group: { _id: null, total: { $sum: '$payment.amount' }, count: { $sum: 1 } } },
    ]),
    ConstructionProject.aggregate([
      { $match: { segment: 'amc', ...alive, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          agreed: { $sum: '$agreedValue' },
          funded: { $sum: '$fundedAmount' },
        },
      },
    ]),

    AmcVisit.countDocuments({ status: 'scheduled', dueDate: { $gte: overdueBefore, $lte: weekAhead } }),
    AmcVisit.countDocuments({ status: 'scheduled', dueDate: { $lt: overdueBefore } }),
    AmcVisit.countDocuments({ status: 'completed', completedAt: { $gte: monthStart } }),
    AmcVisit.countDocuments({ status: 'scheduled' }),

    ContractorProfile.countDocuments({ ...alive, status: 'approved', isActive: { $ne: false } }),
    ContractorProfile.countDocuments({ ...alive, status: 'pending_approval' }),
    ContractorProfile.countDocuments({ ...alive, status: 'onboarding' }),
    ContractorProfile.countDocuments({
      ...alive,
      status: 'approved',
      isActive: { $ne: false },
      $or: [{ baseLocation: null }, { 'baseLocation.lat': { $exists: false } }],
    }),

    PackageRequest.aggregate([
      { $match: { ...AMC, createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, requests: { $sum: 1 } } },
    ]),
    PackageRequest.find(AMC)
      .sort({ createdAt: -1 })
      .limit(6)
      .select('contact package.name site.city status dispatch.state visit.stage amcQuote.status contract.status payment.status createdAt')
      .lean(),
    PackageRequest.find({ ...AMC, 'amcQuote.status': 'submitted' })
      .sort({ 'amcQuote.submittedAt': -1 })
      .limit(5)
      .select('contact package.name site.city amcQuote.total amcQuote.submittedAt')
      .lean(),
    AmcVisit.find({ status: 'scheduled' })
      .sort({ dueDate: 1 })
      .limit(6)
      .populate('contractorId', 'businessName')
      .lean(),
    ContractorProfile.find({ ...alive, status: 'pending_approval' })
      .sort({ submittedAt: -1 })
      .limit(5)
      .select('businessName ownerName phone submittedAt baseLocation.city baseLocation.lat')
      .lean(),
    membershipStats(now),
  ]);

  const trendMap = new Map(trendRows.map((r) => [`${r._id.y}-${String(r._id.m).padStart(2, '0')}`, r.requests]));
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return {
      month: monthKey(d),
      label: d.toLocaleDateString('en-IN', { month: 'short' }),
      requests: trendMap.get(monthKey(d)) || 0,
    };
  });

  const fees = feeAgg[0] || { total: 0, count: 0 };
  const projects = projectAgg[0] || { count: 0, agreed: 0, funded: 0 };

  return {
    membership,
    requests: {
      total: totalRequests,
      newThisMonth,
      awaitingPayment,
      findingContractor,
      needsAssignment,
      visitInProgress,
      toReviewQuote,
      awaitingCustomer,
      accepted,
      declined,
    },
    money: {
      visitFees: round2(fees.total),
      paidBookings: fees.count,
      contracts: projects.count,
      contractValue: round2(projects.agreed),
      collected: round2(projects.funded),
      outstanding: round2(projects.agreed - projects.funded),
    },
    visits: {
      scheduled: scheduledVisits,
      upcomingWeek,
      overdue: overdueVisits,
      completedThisMonth,
    },
    contractors: {
      approved: approvedContractors,
      pending: pendingContractors,
      registering,
      approvedNoLocation,
    },
    trend,
    recentRequests: recentRequests.map((r) => ({
      id: String(r._id),
      reference: ref(r._id),
      customer: r.contact?.name || '',
      plan: r.package?.name || '',
      city: r.site?.city || '',
      status: r.status,
      payment: r.payment?.status || 'not_required',
      dispatch: r.dispatch?.state || 'not_sent',
      visitStage: r.visit?.stage || '',
      quote: r.amcQuote?.status || 'none',
      contract: r.contract?.status || 'none',
      createdAt: r.createdAt,
    })),
    quotesToReview: quotesToReview.map((r) => ({
      id: String(r._id),
      reference: ref(r._id),
      customer: r.contact?.name || '',
      plan: r.package?.name || '',
      city: r.site?.city || '',
      total: r.amcQuote?.total || 0,
      submittedAt: r.amcQuote?.submittedAt || null,
    })),
    upcomingVisits: upcomingVisits.map((v) => ({
      id: String(v._id),
      reference: ref(v.packageRequestId),
      dueDate: v.dueDate,
      overdue: new Date(v.dueDate).getTime() + DAY < now.getTime(),
      sequence: v.sequence,
      totalVisits: v.totalVisits,
      plan: v.planName,
      city: v.site?.city || '',
      contractor: v.contractorId?.businessName || '',
    })),
    newContractors: newContractors.map((c) => ({
      id: String(c._id),
      businessName: c.businessName,
      ownerName: c.ownerName,
      phone: c.phone,
      submittedAt: c.submittedAt,
      city: c.baseLocation?.city || '',
      hasLocation: Number.isFinite(c.baseLocation?.lat),
    })),
  };
};
