import { PackageRequest } from '../../construction/models/packageRequest.model.js';
import { ConstructionProject } from '../../construction/models/constructionProject.model.js';
import { ConstructionPaymentLedger } from '../../construction/models/paymentLedger.model.js';
import { ContractorProfile } from '../../construction/models/contractorProfile.model.js';
import { getSettings } from '../../construction/services/settings.service.js';
import { AmcSubscription } from '../models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../models/amcMembershipVisit.model.js';

/**
 * AMC money, read-only. Every source is turned into the same row shape (a payment, a refund or a
 * contractor payout) so the overview, the transaction list and the GST report can never disagree.
 *
 * GST is INCLUDED in what the customer pays: gst = amount × rate / (100 + rate). The rate used is
 * the one in force on the day of the sale, so changing it later does not rewrite old sales.
 */

export const FINANCE_SOURCES = {
  membership: 'Memberships',
  plan: 'Single plans',
  inspection: 'Inspection fees',
  site_visit: 'Site-visit fees',
  contract: 'Maintenance contracts',
  contractor_fee: 'Contractor job fees',
};
export const FINANCE_KINDS = ['payment', 'refund', 'payout'];

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const ref = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const gstIn = (amount, rate) => (rate > 0 ? round2((amount * rate) / (100 + rate)) : 0);
// Months are counted on the Indian calendar, whatever timezone the server runs in.
const monthOf = (d) => new Date(new Date(d).getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 7);

/** The GST rate that applied on a given day. */
const rateResolver = (amc = {}) => {
  const current = Number(amc.taxPercent) || 0;
  const history = [...(amc.gstHistory || [])].sort((a, b) => new Date(a.from) - new Date(b.from));
  if (!history.length) return () => current;
  return (date) => {
    const at = new Date(date || Date.now()).getTime();
    let rate = Number(history[0].percent) || 0;
    for (const h of history) if (new Date(h.from).getTime() <= at) rate = Number(h.percent) || 0;
    return rate;
  };
};

/** What to store as `amc.gstHistory` when the rate changes from the current one to `percent`. */
export const nextGstHistory = (amc = {}, percent) => {
  const current = Number(amc.taxPercent) || 0;
  const history = amc.gstHistory?.length
    ? amc.gstHistory.map((h) => ({ percent: h.percent, from: h.from }))
    : [{ percent: current, from: new Date(0) }];
  if (percent === current) return history;
  return [...history, { percent, from: new Date() }];
};

const SUB_SOURCE = { membership: 'membership', plan: 'plan', inspection: 'inspection' };

const subscriptionRows = async (rateAt) => {
  const subs = await AmcSubscription.find({ 'payment.status': 'paid' })
    .select('bookingType contact plan.name payment dues refunds')
    .lean();
  const rows = [];
  for (const s of subs) {
    const base = {
      source: SUB_SOURCE[s.bookingType] || 'membership',
      customer: s.contact?.name || '',
      phone: s.contact?.phone || '',
      reference: ref(s._id),
      link: `/admin/amc/members/${s._id}`,
    };
    const rate = rateAt(s.payment.paidAt);
    rows.push({
      ...base, id: `s_${s._id}`, kind: 'payment', date: s.payment.paidAt, amount: s.payment.amount,
      label: s.plan?.name || 'Plan', method: 'Online', gstPercent: rate,
    });
    for (const d of s.dues || []) {
      if (d.status !== 'paid') continue;
      rows.push({
        ...base, id: `d_${d._id}`, kind: 'payment', date: d.paidAt, amount: d.amount,
        label: `${s.plan?.name || 'Plan'} · ${d.label || 'Balance'}`, method: 'Online', gstPercent: rateAt(d.paidAt),
      });
    }
    (s.refunds || []).forEach((r, i) => {
      rows.push({
        ...base, id: `r_${s._id}_${i}`, kind: 'refund', date: r.at, amount: r.amount,
        label: `${s.plan?.name || 'Plan'} · ${r.serviceName}`, note: r.reason || '', method: 'Wallet',
        // The GST handed back is at the rate the sale was made at.
        gstPercent: rate,
      });
    });
  }
  return rows;
};

const requestRows = async (rateAt) => {
  const requests = await PackageRequest.find({
    'package.segment': 'amc',
    $or: [{ 'payment.status': { $in: ['paid', 'refunded'] } }, { 'acceptanceFee.chargedAt': { $ne: null } }],
  })
    .select('contact package.name payment acceptanceFee assignedContractorId')
    .populate('assignedContractorId', 'businessName phone')
    .lean();

  const rows = [];
  for (const r of requests) {
    const base = { reference: ref(r._id), link: '/admin/amc/requests', label: r.package?.name || 'AMC booking' };
    const customer = { customer: r.contact?.name || '', phone: r.contact?.phone || '' };
    const p = r.payment || {};
    if (['paid', 'refunded'].includes(p.status) && p.amount > 0) {
      const rate = rateAt(p.paidAt);
      rows.push({
        ...base, ...customer, id: `v_${r._id}`, source: 'site_visit', kind: 'payment', date: p.paidAt,
        amount: p.amount, method: 'Online', gstPercent: rate,
      });
      if (p.status === 'refunded') {
        rows.push({
          ...base, ...customer, id: `vr_${r._id}`, source: 'site_visit', kind: 'refund', date: p.refundedAt,
          amount: p.amount, note: p.refundNote || '', method: 'Refund', gstPercent: rate,
        });
      }
    }
    const fee = r.acceptanceFee || {};
    if (fee.chargedAt && fee.amount > 0) {
      const who = {
        customer: r.assignedContractorId?.businessName || 'Contractor',
        phone: r.assignedContractorId?.phone || '',
      };
      const rate = rateAt(fee.chargedAt);
      rows.push({
        ...base, ...who, id: `f_${r._id}`, source: 'contractor_fee', kind: 'payment', date: fee.chargedAt,
        amount: fee.amount, method: 'Wallet', gstPercent: rate,
      });
      if (fee.refundedAt) {
        rows.push({
          ...base, ...who, id: `fr_${r._id}`, source: 'contractor_fee', kind: 'refund', date: fee.refundedAt,
          amount: fee.amount, note: 'Customer accepted the contract', method: 'Wallet', gstPercent: rate,
        });
      }
    }
  }
  return rows;
};

/** Maintenance contracts: the shared construction payment ledger, limited to AMC projects. */
const contractRows = async (rateAt) => {
  const projects = await ConstructionProject.find({ segment: 'amc' })
    .select('title projectNumber amcPayout createdAt contractorId')
    .populate('contractorId', 'businessName phone')
    .lean();
  if (!projects.length) return [];

  const byId = new Map(projects.map((p) => [String(p._id), p]));
  const ids = projects.map((p) => p._id);
  const [entries, requests] = await Promise.all([
    ConstructionPaymentLedger.find({ projectId: { $in: ids } }).lean(),
    PackageRequest.find({ projectId: { $in: ids } }).select('projectId contact').lean(),
  ]);
  const contacts = new Map(requests.map((r) => [String(r.projectId), r.contact]));

  const rows = [];
  for (const e of entries) {
    const project = byId.get(String(e.projectId));
    const contact = contacts.get(String(e.projectId));
    const toContractor = e.direction === 'out' && e.payee?.entityType === 'contractor';
    const kind = e.direction === 'in' ? 'payment' : toContractor ? 'payout' : e.payee?.entityType === 'customer' ? 'refund' : null;
    if (!kind) continue;
    rows.push({
      id: `l_${e._id}`,
      source: 'contract',
      kind,
      date: e.createdAt,
      // On a payout the ledger holds the gross; the contractor receives it less the office's cut.
      amount: kind === 'payout' ? round2(e.amount - (e.commissionAmount || 0)) : e.amount,
      customer: kind === 'payout' ? project?.contractorId?.businessName || 'Contractor' : contact?.name || '',
      phone: kind === 'payout' ? project?.contractorId?.phone || '' : contact?.phone || '',
      label: project?.title || project?.projectNumber || 'Maintenance contract',
      note: e.reason || '',
      reference: project?.projectNumber || ref(e.projectId),
      link: '/admin/amc/visits',
      method: e.method === 'cash' ? 'Cash' : 'Online',
      gstPercent: kind === 'payout' ? 0 : Number(project?.amcPayout?.taxPercent ?? rateAt(project?.createdAt)) || 0,
    });
  }
  return rows;
};

const visitPayoutRows = async () => {
  const visits = await AmcMembershipVisit.find({ 'payout.status': 'paid' })
    .select('subscriptionId serviceName planName sequence totalForService payout completedAt updatedAt contractorId')
    .populate('contractorId', 'businessName ownerName phone')
    .lean();
  if (!visits.length) return [];
  const subs = await AmcSubscription.find({ _id: { $in: visits.map((v) => v.subscriptionId) } })
    .select('bookingType').lean();
  const types = new Map(subs.map((s) => [String(s._id), s.bookingType]));
  return visits.map((v) => ({
    id: `p_${v._id}`,
    source: SUB_SOURCE[types.get(String(v.subscriptionId))] || 'membership',
    kind: 'payout',
    date: v.completedAt || v.updatedAt,
    amount: v.payout.amount,
    customer: v.contractorId?.businessName || v.contractorId?.ownerName || 'Contractor',
    phone: v.contractorId?.phone || '',
    label: `${v.serviceName} · visit ${v.sequence} of ${v.totalForService}`,
    reference: ref(v.subscriptionId),
    link: `/admin/amc/members/${v.subscriptionId}`,
    method: 'Wallet',
    gstPercent: 0,
  }));
};

/** Every money movement in the period, newest first. */
const collectRows = async ({ from, to }, amc) => {
  const rateAt = rateResolver(amc);
  const groups = await Promise.all([
    subscriptionRows(rateAt), requestRows(rateAt), contractRows(rateAt), visitPayoutRows(),
  ]);
  return groups
    .flat()
    .filter((r) => {
      if (!(r.amount > 0)) return false;
      if (!from && !to) return true;
      const t = new Date(r.date).getTime();
      return (!from || t >= from.getTime()) && (!to || t <= to.getTime());
    })
    .map((r) => ({
      ...r,
      amount: round2(r.amount),
      note: r.note || '',
      sourceLabel: FINANCE_SOURCES[r.source],
      gst: r.kind === 'payout' ? 0 : gstIn(r.amount, r.gstPercent),
    }))
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
};

const emptyBucket = () => ({
  collected: 0, refunded: 0, gstCollected: 0, gstReversed: 0, contractorPaid: 0, payments: 0, refunds: 0,
});

const addTo = (b, r) => {
  if (r.kind === 'payment') {
    b.collected += r.amount;
    b.gstCollected += r.gst;
    b.payments += 1;
  } else if (r.kind === 'refund') {
    b.refunded += r.amount;
    b.gstReversed += r.gst;
    b.refunds += 1;
  } else {
    b.contractorPaid += r.amount;
  }
};

const finishBucket = (b) => {
  const net = b.collected - b.refunded;
  const gst = b.gstCollected - b.gstReversed;
  return {
    collected: round2(b.collected),
    refunded: round2(b.refunded),
    net: round2(net),
    gstCollected: round2(b.gstCollected),
    gstReversed: round2(b.gstReversed),
    gst: round2(gst),
    taxable: round2(net - gst),
    contractorPaid: round2(b.contractorPaid),
    earning: round2(net - gst - b.contractorPaid),
    payments: b.payments,
    refunds: b.refunds,
  };
};

/** Money still owed to or by the office, as of now (never limited to the chosen dates). */
const pendingMoney = async () => {
  const [dues, projects, failed] = await Promise.all([
    AmcSubscription.aggregate([
      { $match: { status: 'active' } },
      { $unwind: '$dues' },
      { $match: { 'dues.status': 'due' } },
      { $group: { _id: null, total: { $sum: '$dues.amount' } } },
    ]),
    ConstructionProject.aggregate([
      { $match: { segment: 'amc', isDeleted: { $ne: true }, status: { $ne: 'cancelled' } } },
      { $group: { _id: null, total: { $sum: { $max: [0, { $subtract: ['$agreedValue', '$fundedAmount'] }] } } } },
    ]),
    AmcMembershipVisit.countDocuments({ 'payout.status': 'failed' }),
  ]);
  return {
    toCollect: round2((dues[0]?.total || 0) + (projects[0]?.total || 0)),
    failedPayouts: failed,
  };
};

export const getFinanceSummary = async (range = {}) => {
  const amc = (await getSettings()).amc || {};
  const [rows, pending] = await Promise.all([collectRows(range, amc), pendingMoney()]);

  const total = emptyBucket();
  const sources = new Map(Object.keys(FINANCE_SOURCES).map((k) => [k, emptyBucket()]));
  const months = new Map();
  for (const r of rows) {
    addTo(total, r);
    addTo(sources.get(r.source), r);
    if (!r.date) continue;
    const key = monthOf(r.date);
    if (!months.has(key)) months.set(key, emptyBucket());
    addTo(months.get(key), r);
  }

  return {
    gstPercent: Number(amc.taxPercent) || 0,
    totals: finishBucket(total),
    bySource: [...sources].map(([key, b]) => ({ key, label: FINANCE_SOURCES[key], ...finishBucket(b) })),
    byMonth: [...months].sort(([a], [b]) => b.localeCompare(a)).map(([month, b]) => ({ month, ...finishBucket(b) })),
    recentRefunds: rows.filter((r) => r.kind === 'refund').slice(0, 5),
    ...pending,
  };
};

export const listFinanceTransactions = async ({ from, to, kind, source, search, page = 1, limit = 20 }) => {
  const amc = (await getSettings()).amc || {};
  const needle = String(search || '').trim().toLowerCase();
  const rows = (await collectRows({ from, to }, amc)).filter((r) => (
    (!kind || r.kind === kind)
    && (!source || r.source === source)
    && (!needle || [r.customer, r.phone, r.label, r.reference].some((v) => String(v || '').toLowerCase().includes(needle)))
  ));
  const sum = (key) => round2(rows.reduce((n, r) => n + r[key], 0));
  return {
    rows: rows.slice((page - 1) * limit, page * limit),
    total: rows.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(rows.length / limit)),
    sums: { amount: sum('amount'), gst: sum('gst') },
  };
};
