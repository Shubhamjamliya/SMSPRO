import mongoose from 'mongoose';
import { FoodUser } from '../../../core/users/user.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { AmcSubscription } from '../../amc/models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../../amc/models/amcMembershipVisit.model.js';
import { summariseBooking } from './allBookings.service.js';
import { cancelOptions } from './bookingCancel.service.js';

/**
 * One booking, everything about it, in a shape the admin page can draw without caring whether
 * it is a site visit (`PackageRequest`) or a bought AMC plan (`AmcSubscription`). Only figures
 * that are actually stored or directly added up are returned.
 */
const sum = (rows, pick) => Math.round(rows.reduce((total, r) => total + (Number(pick(r)) || 0), 0) * 100) / 100;
const words = (value) => String(value || '').replace(/_/g, ' ');

const peopleByIds = async (ids) => {
  const valid = [...new Set(ids.filter(Boolean).map(String))].filter((id) => mongoose.Types.ObjectId.isValid(id));
  const rows = await ContractorProfile.find({ _id: { $in: valid } })
    .select('businessName ownerName phone contractorCode').lean();
  return new Map(rows.map((c) => [String(c._id), {
    id: String(c._id),
    name: c.businessName || c.ownerName || 'Contractor',
    owner: c.ownerName || '',
    phone: c.phone || '',
    code: c.contractorCode || '',
  }]));
};

const locationOf = (site = {}) => ({
  address: site.address || '',
  landmark: site.landmark || '',
  area: site.area || '',
  city: site.city || '',
  state: site.state || '',
  pincode: site.pincode || '',
  lat: site.location?.coordinates?.[1] ?? null,
  lng: site.location?.coordinates?.[0] ?? null,
});

const byTime = (a, b) => new Date(a.at || 0) - new Date(b.at || 0);

const OFFER_ANSWER = {
  accepted: 'accepted', declined: 'rejected', rejected: 'rejected', expired: 'did not answer',
  withdrawn: 'withdrawn', closed: 'withdrawn',
};

const offerEvents = (offers, names, isOffice) => offers.flatMap((o) => {
  const who = names.get(String(o.contractorId))?.name || 'a contractor';
  const sent = {
    at: o.offeredAt || o.sentAt,
    text: isOffice(o) ? `Office sent the booking to ${who}` : `Booking sent to ${who}`,
  };
  const answer = OFFER_ANSWER[o.status];
  if (!answer) return [sent];
  return [sent, { at: o.respondedAt || o.expiresAt, text: `${who} ${answer}` }];
});

// ---------------------------------------------------------------- site visit

const visitDetail = async (d) => {
  const names = await peopleByIds([d.assignedContractorId, ...(d.offers || []).map((o) => o.contractorId)]);
  const contractor = d.assignedContractorId ? names.get(String(d.assignedContractorId)) : null;
  const paid = d.payment?.status === 'paid' || d.payment?.status === 'refunded';
  const fee = d.acceptanceFee || {};
  const visit = d.visit || {};

  const pricing = [
    d.estimatedCost != null && { label: 'Estimated cost of work', value: d.estimatedCost },
    { label: 'Visiting fee', value: d.visitingFee || 0 },
    fee.amount > 0 && { label: `Contractor acceptance fee${fee.refundedAt ? ' (returned)' : ''}`, value: fee.amount },
    d.contract?.price > 0 && { label: `Quotation ${d.contract.number || ''} (${words(d.contract.status)})`, value: d.contract.price },
  ].filter(Boolean);

  const trail = [
    paid && d.payment?.amount > 0 && { at: d.payment.paidAt, title: 'Visiting fee paid by customer', amount: d.payment.amount },
    d.payment?.status === 'refunded' && { at: d.payment.refundedAt, title: 'Visiting fee refunded to customer', sub: d.payment.refundNote || '', amount: -d.payment.amount },
    fee.amount > 0 && { at: fee.chargedAt, title: 'Acceptance fee charged to contractor', amount: fee.amount },
    fee.refundedAt && { at: fee.refundedAt, title: 'Acceptance fee returned to contractor', amount: -fee.amount },
  ].filter(Boolean).sort(byTime);

  const activity = [
    { at: d.createdAt, text: 'Booked by customer' },
    ...offerEvents(d.offers || [], names, (o) => o.byOffice),
    visit.startedAt && { at: visit.startedAt, text: 'Contractor started the journey' },
    visit.arrivedAt && { at: visit.arrivedAt, text: 'Arrival confirmed with OTP' },
    visit.report?.submittedAt && { at: visit.report.submittedAt, text: 'Site report sent to office' },
  ].filter(Boolean).sort(byTime);

  return {
    cancellable: cancelOptions('visit', d),
    details: [
      { label: 'Package / service', value: d.package?.name },
      { label: 'Cancelled because', value: d.cancelReason },
      { label: 'Segment', value: words(d.package?.segment) },
      { label: 'Visit stage', value: contractor ? words(visit.stage || 'assigned') : 'Not assigned' },
      { label: 'Wants to start', value: d.startWindow },
      ...(d.materialChoice ? [{ label: 'Material', value: d.materialChoice === 'with' ? 'With material' : 'Without material' }] : []),
      { label: 'Property type', value: d.site?.propertyType },
      { label: 'Built-up area', value: d.site?.totalBuiltUpArea ? `${d.site.totalBuiltUpArea} sq.ft` : '' },
      { label: 'Floors', value: d.site?.floors },
      { label: 'Customer note', value: d.notes },
      { label: 'Office note', value: d.adminNote },
    ],
    items: [
      {
        title: d.package?.name,
        sub: (d.package?.services || []).join(', '),
        amount: d.visitingFee || null,
      },
    ],
    contractors: contractor ? [{ ...contractor, role: 'Site visit' }] : [],
    pricing: {
      rows: pricing,
      total: { label: 'Received from customer', value: paid ? d.payment?.amount || 0 : 0 },
      method: d.payment?.gateway || (d.visitingFee ? 'Online' : 'Free visit'),
      status: words(d.payment?.status || 'not_required'),
    },
    split: [],
    trail,
    activity,
    visits: visit.report?.submittedAt
      ? [{
        title: 'Site report',
        date: visit.report.submittedAt,
        status: 'submitted',
        note: [visit.report.measurements, visit.report.siteCondition, visit.report.recommendedScope].filter(Boolean).join(' · '),
        photos: visit.report.photos || [],
      }]
      : [],
  };
};

// ---------------------------------------------------------------- AMC plan

const planDetail = async (d) => {
  const visits = await AmcMembershipVisit.find({ subscriptionId: d._id }).sort({ sequence: 1 }).lean();
  const names = await peopleByIds([
    ...(d.services || []).map((s) => s.contractorId),
    ...(d.offers || []).map((o) => o.contractorId),
    ...visits.map((v) => v.contractorId),
  ]);
  const live = (d.services || []).filter((s) => s.assignment !== 'cancelled');
  const duesPaid = (d.dues || []).filter((x) => x.status === 'paid');
  const duesOpen = (d.dues || []).filter((x) => x.status === 'due');
  const firstPaid = d.payment?.status === 'paid' ? d.payment.amount : 0;
  const received = firstPaid + sum(duesPaid, (x) => x.amount);
  const refunded = sum(d.refunds || [], (x) => x.amount);
  const addonTotal = sum(d.addons || [], (a) => (a.price || 0) * (a.qty || a.quantity || 1));
  const instantCharge = d.instant?.charge || 0;
  const instantShare = d.instant?.contractorShare || 0;
  const plannedPayout = sum(live, (s) => (s.contractorAmount || 0) * s.visitsTotal) + instantShare;
  const paidOut = sum(visits.filter((v) => v.payout?.status === 'paid'), (v) => v.payout.amount);

  const trail = [
    firstPaid > 0 && { at: d.payment.paidAt, title: d.plan?.advanceAmount ? 'Advance paid by customer' : 'Paid by customer', amount: firstPaid },
    ...duesPaid.map((x) => ({ at: x.paidAt, title: `Balance paid${x.label ? ` · ${x.label}` : ''}`, amount: x.amount })),
    ...(d.refunds || []).map((x) => ({ at: x.at, title: `Refund · ${x.serviceName}`, sub: x.reason, amount: -x.amount })),
    ...visits.filter((v) => v.payout?.status === 'paid').map((v) => ({
      at: v.completedAt, title: `Contractor payout · ${v.serviceName} visit ${v.sequence}`, sub: names.get(String(v.contractorId))?.name || '', amount: -v.payout.amount,
    })),
  ].filter(Boolean).sort(byTime);

  const activity = [
    { at: d.createdAt, text: 'Booked by customer' },
    d.startsAt && { at: d.startsAt, text: 'Plan started' },
    ...offerEvents(d.offers || [], names, (o) => o.stage === 'office'),
    ...visits.filter((v) => v.startedAt).map((v) => ({ at: v.startedAt, text: `${v.serviceName} visit ${v.sequence} started` })),
    ...visits.filter((v) => v.completedAt).map((v) => ({ at: v.completedAt, text: `${v.serviceName} visit ${v.sequence} completed` })),
    d.quote?.sentAt && { at: d.quote.sentAt, text: 'Price sent to customer' },
    d.quote?.respondedAt && { at: d.quote.respondedAt, text: `Customer ${d.quote.status} the price` },
  ].filter(Boolean).sort(byTime);

  const contractors = [];
  live.forEach((s) => {
    const person = s.contractorId && names.get(String(s.contractorId));
    if (person) contractors.push({ ...person, role: s.name });
  });

  // The visit whose time the office can still move.
  const open = d.status === 'active' && visits.find((v) => ['pending', 'scheduled'].includes(v.status));

  return {
    cancellable: cancelOptions('plan', d, visits),
    reschedule: open ? { visitId: String(open._id), date: open.date || null } : null,
    details: [
      { label: 'Plan', value: d.plan?.name },
      { label: 'Cancelled because', value: d.cancelReason },
      { label: 'Booking type', value: words(d.bookingType) },
      { label: 'Plan status', value: words(d.status) },
      { label: 'Duration', value: d.plan?.durationMonths ? `${d.plan.durationMonths} months` : '' },
      { label: 'Starts', value: d.startsAt, date: true },
      { label: 'Ends', value: d.endsAt, date: true },
    ],
    items: [
      ...(d.services || []).map((s) => ({
        title: s.name,
        sub: `${s.visitsUsed || 0} of ${s.visitsTotal} visits used · contractor gets ₹${s.contractorAmount || 0} a visit`
          + (s.assignment === 'cancelled' ? ' · refunded' : ''),
        amount: null,
      })),
      ...(d.addons || []).map((a) => ({
        title: `Add-on · ${a.name}`,
        sub: `Quantity ${a.qty || a.quantity || 1}`,
        amount: (a.price || 0) * (a.qty || a.quantity || 1),
      })),
    ],
    contractors,
    pricing: {
      rows: [
        { label: d.bookingType === 'inspection' ? 'Inspection fee' : 'Plan price', value: (d.plan?.price || 0) - instantCharge },
        instantCharge > 0 && { label: 'Instant charge', value: instantCharge },
        addonTotal > 0 && { label: 'Add-ons included', value: addonTotal },
        d.quote?.price > 0 && { label: `Price sent after inspection (${words(d.quote.status)})`, value: d.quote.price },
        { label: 'Still to be paid', value: sum(duesOpen, (x) => x.amount) },
        refunded > 0 && { label: 'Refunded', value: refunded },
      ].filter(Boolean),
      total: { label: 'Received from customer', value: received },
      method: d.payment?.gateway || 'Online',
      status: words(d.payment?.status),
    },
    split: [
      { label: 'Contractor payout (planned)', value: plannedPayout },
      ...(instantCharge > 0 ? [{ label: 'of it, instant charge share', value: instantShare }] : []),
      { label: 'Contractor paid so far', value: paidOut },
      { label: 'Platform share (expected)', value: Math.max(0, Math.round(((d.plan?.price || 0) - refunded - plannedPayout) * 100) / 100) },
    ],
    trail,
    activity,
    visits: visits.map((v) => ({
      title: `${v.serviceName} · visit ${v.sequence} of ${v.totalForService}`,
      date: v.date,
      status: words(v.status),
      contractor: names.get(String(v.contractorId))?.name || '',
      note: [v.note, (v.addons || []).length ? `Needs: ${v.addons.map((a) => a.name).join(', ')}` : ''].filter(Boolean).join(' · '),
      photos: [...(v.beforePhotos || []), ...(v.afterPhotos || [])],
    })),
  };
};

export const getBookingDetail = async (kind, id) => {
  if (!['visit', 'plan'].includes(kind) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Booking not found');
  }
  const Model = kind === 'visit' ? PackageRequest : AmcSubscription;
  const doc = await Model.findById(id).lean();
  if (!doc) throw new ValidationError('Booking not found');

  const [summary, body, user] = await Promise.all([
    summariseBooking(kind, doc),
    kind === 'visit' ? visitDetail(doc) : planDetail(doc),
    FoodUser.findById(doc.customerId).select('name phone email').lean(),
  ]);

  return {
    ...summary,
    ...body,
    // The list row's assignable services, kept apart from the drawn items.
    services: summary.services,
    details: body.details.filter((x) => x.value !== undefined && x.value !== null && x.value !== ''),
    location: locationOf(doc.site),
    customer: {
      name: user?.name || doc.contact?.name || '',
      phone: user?.phone || doc.contact?.phone || '',
      email: user?.email || '',
      contactName: doc.contact?.name || '',
      contactPhone: doc.contact?.phone || '',
    },
  };
};
