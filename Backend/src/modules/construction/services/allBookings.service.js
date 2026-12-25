import mongoose from 'mongoose';
import { FoodUser } from '../../../core/users/user.model.js';
import { buildPaginationOptions } from '../../../utils/helpers.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { AmcSubscription } from '../../amc/models/amcSubscription.model.js';

/**
 * Every booking the office might have to act on, in one list: construction and AMC site visits
 * (`PackageRequest`) and bought AMC plans / memberships (`AmcSubscription`). A booking nobody
 * has accepted can be handed to a contractor from here; the assigning itself goes through the
 * same endpoints as the individual pages, so the same rules apply.
 *
 * `state`
 *   needs_admin  offers ran out, nobody covers it, or it is never auto-sent (commercial)
 *   waiting      still with contractors — the office may assign without waiting
 *   assigned     a contractor has it
 *   unpaid       the customer has not paid yet, so nothing has been sent
 *   closed       cancelled, refunded or expired
 */
const OFFICE_STATES = ['awaiting_admin', 'unassigned', 'no_contractors'];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reference = (id) => `#${String(id).slice(-6).toUpperCase()}`;

const searchFilter = (search, fields) => {
  const text = String(search || '').trim().slice(0, 60);
  if (!text) return null;
  const rx = new RegExp(escapeRegex(text), 'i');
  return { $or: fields.map((f) => ({ [f]: rx })) };
};

const visitFilter = (view) => {
  const open = {
    assignedContractorId: null,
    status: { $nin: ['awaiting_payment', 'lost'] },
    'payment.status': { $nin: ['pending', 'refunded'] },
  };
  if (view === 'unassigned') return open;
  if (view === 'needs_admin') return { ...open, 'dispatch.state': { $in: OFFICE_STATES } };
  return {};
};

const planFilter = (view) => {
  if (view === 'unassigned') {
    return {
      status: 'active',
      services: { $elemMatch: { contractorId: null, assignment: { $in: ['offering', 'needs_admin'] } } },
    };
  }
  if (view === 'needs_admin') return { status: 'active', 'services.assignment': 'needs_admin' };
  return {};
};

const VISIT_TYPE = {
  residential: 'Construction · Residential',
  commercial: 'Construction · Commercial',
  budget_service: 'Construction · Budget Friendly',
  amc: 'AMC · Site visit',
};
const PLAN_TYPE = { membership: 'AMC · Membership', plan: 'AMC · Plan', inspection: 'AMC · Inspection' };

const visitState = (d) => {
  if (d.status === 'lost' || (d.payment?.status === 'refunded' && d.status !== 'won')) return 'closed';
  if (d.assignedContractorId) return 'assigned';
  if (d.status === 'awaiting_payment' || d.payment?.status === 'pending') return 'unpaid';
  return OFFICE_STATES.includes(d.dispatch?.state) ? 'needs_admin' : 'waiting';
};

const planState = (d) => {
  if (d.status === 'pending_payment') return 'unpaid';
  if (d.status !== 'active') return 'closed';
  const live = (d.services || []).filter((s) => s.assignment !== 'cancelled');
  if (!live.length) return 'closed';
  if (live.some((s) => !s.contractorId && s.assignment === 'needs_admin')) return 'needs_admin';
  return live.some((s) => !s.contractorId) ? 'waiting' : 'assigned';
};

/** The newest contractor the office sent this booking to, if it ever did. */
const officeOffer = ({ kind, d }) => [...(d.offers || [])]
  .reverse()
  .find((o) => (kind === 'visit' ? o.byOffice : o.stage === 'office'));

const officeNote = (row, state, names) => {
  const offer = officeOffer(row);
  if (!offer) return '';
  const who = names.get(String(offer.contractorId)) || 'The contractor';
  const open = ['offered', 'pending'].includes(offer.status) && new Date(offer.expiresAt) > new Date();
  if (state === 'waiting' && open) return `Waiting for ${who} to accept`;
  if (state === 'needs_admin') {
    return ['declined', 'rejected'].includes(offer.status) ? `${who} rejected it` : `${who} did not answer`;
  }
  return '';
};

/** One booking as a row of the list, and the header of its own page. */
const toRow = (kind, d, userById, contractorById) => {
  const user = userById.get(String(d.customerId));
  const state = kind === 'visit' ? visitState(d) : planState(d);
  const services = kind === 'plan'
    ? (d.services || []).filter((s) => s.assignment !== 'cancelled').map((s) => ({
      id: String(s.subcategoryId),
      name: s.name,
      contractorName: s.contractorId ? contractorById.get(String(s.contractorId)) || 'Contractor' : null,
    }))
    : [];
  const names = kind === 'visit'
    ? [d.assignedContractorId && (contractorById.get(String(d.assignedContractorId)) || 'Contractor')]
    : services.map((s) => s.contractorName);
  return {
    id: String(d._id),
    kind,
    reference: reference(d._id),
    segment: kind === 'visit' ? d.package?.segment : 'amc',
    type: kind === 'visit' ? VISIT_TYPE[d.package?.segment] || 'Site visit' : PLAN_TYPE[d.bookingType] || 'AMC',
    title: (kind === 'visit' ? d.package?.name : d.plan?.name) || '',
    // The account that booked, and the person the visit is for — not always the same.
    bookedBy: { name: user?.name || '', phone: user?.phone || '' },
    contact: { name: d.contact?.name || '', phone: d.contact?.phone || '' },
    city: d.site?.city || '',
    area: d.site?.area || '',
    paymentStatus: d.payment?.status || 'not_required',
    amount: d.payment?.amount || 0,
    createdAt: d.createdAt,
    state,
    contractors: [...new Set(names.filter(Boolean))],
    schedule: kind === 'plan' && d.schedule?.at ? { mode: d.schedule.mode, at: d.schedule.at } : null,
    note: officeNote({ kind, d }, state, contractorById),
    services,
  };
};

export const listAllBookings = async (query = {}) => {
  const { page, limit, skip } = buildPaginationOptions(query);
  const view = ['unassigned', 'needs_admin'].includes(query.view) ? query.view : 'all';

  const visitWhere = { ...visitFilter(view), ...searchFilter(query.search, ['contact.name', 'contact.phone', 'site.city', 'package.name']) };
  const planWhere = { ...planFilter(view), ...searchFilter(query.search, ['contact.name', 'contact.phone', 'site.city', 'plan.name']) };

  // Two collections, one newest-first page: take enough of each, merge, then cut the page.
  const take = skip + limit;
  const count = (v) => Promise.all([
    PackageRequest.countDocuments(visitFilter(v)),
    AmcSubscription.countDocuments(planFilter(v)),
  ]).then(([a, b]) => a + b);

  const [visits, plans, visitTotal, planTotal, all, unassigned, needsAdmin] = await Promise.all([
    PackageRequest.find(visitWhere).sort({ createdAt: -1 }).limit(take)
      .select('customerId contact package.name package.segment site.city site.area status payment dispatch.state assignedContractorId createdAt offers.contractorId offers.status offers.byOffice offers.expiresAt')
      .lean(),
    AmcSubscription.find(planWhere).sort({ createdAt: -1 }).limit(take)
      .select('customerId contact plan.name bookingType schedule site.city site.area status payment services createdAt offers.contractorId offers.status offers.stage offers.expiresAt')
      .lean(),
    PackageRequest.countDocuments(visitWhere),
    AmcSubscription.countDocuments(planWhere),
    count('all'),
    count('unassigned'),
    count('needs_admin'),
  ]);

  const merged = [
    ...visits.map((d) => ({ kind: 'visit', d })),
    ...plans.map((d) => ({ kind: 'plan', d })),
  ].sort((a, b) => b.d.createdAt - a.d.createdAt).slice(skip, skip + limit);

  const idsOf = (list) => [...new Set(list.filter(Boolean).map(String))].filter((id) => mongoose.Types.ObjectId.isValid(id));
  const [users, contractors] = await Promise.all([
    FoodUser.find({ _id: { $in: idsOf(merged.map((r) => r.d.customerId)) } }).select('name phone').lean(),
    ContractorProfile.find({
      _id: {
        $in: idsOf(merged.flatMap((r) => [
          ...(r.kind === 'visit' ? [r.d.assignedContractorId] : (r.d.services || []).map((s) => s.contractorId)),
          officeOffer(r)?.contractorId,
        ])),
      },
    }).select('businessName ownerName phone').lean(),
  ]);
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const contractorById = new Map(contractors.map((c) => [String(c._id), c.businessName || c.ownerName || 'Contractor']));

  const rows = merged.map(({ kind, d }) => toRow(kind, d, userById, contractorById));

  const total = visitTotal + planTotal;
  return {
    rows,
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    counts: { all, unassigned, needs_admin: needsAdmin },
  };
};

export const summariseBooking = async (kind, d) => {
  const ids = [
    ...(kind === 'visit' ? [d.assignedContractorId] : (d.services || []).map((s) => s.contractorId)),
    officeOffer({ kind, d })?.contractorId,
  ].filter(Boolean);
  const contractors = await ContractorProfile.find({ _id: { $in: ids } }).select('businessName ownerName').lean();
  return toRow(kind, d, new Map(), new Map(contractors.map((c) => [String(c._id), c.businessName || c.ownerName || 'Contractor'])));
};
