import { takingWork } from '../../construction/utils/availability.js';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { refundWalletBalance } from '../../food/user/services/userWallet.service.js';
import { logger } from '../../../utils/logger.js';
import { Profession } from '../../construction/models/profession.model.js';
import { ContractorProfile } from '../../construction/models/contractorProfile.model.js';
import { ServiceZone } from '../../construction/models/serviceZone.model.js';
import { zonesForPoint } from '../../construction/services/serviceZone.service.js';
import { notify } from '../../construction/services/notify.service.js';
import { AmcSubscription } from '../models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../models/amcMembershipVisit.model.js';

/**
 * Who does the work on a bought membership.
 *
 *   1. Contractors in the customer's zone who do EVERY service of the plan are offered the
 *      whole thing first.
 *   2. If none of them takes it (or there is none), each service is offered on its own to
 *      the contractors in the zone who do that service.
 *   3. A service nobody takes waits for the office, which assigns it by hand or refunds the
 *      customer's money for it to their wallet.
 *
 * A contractor with no zone is never offered anything.
 */

export const OFFER_MINUTES = Number(process.env.AMC_OFFER_MINUTES) > 0 ? Number(process.env.AMC_OFFER_MINUTES) : 1;
const alive = { isDeleted: { $ne: true } };
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const same = (a, b) => String(a) === String(b);
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const OPEN_VISIT = { $in: ['pending', 'scheduled'] };

const audit = (action, entityId, after, performedBy = null) => recordAudit({
  module: 'amc', entityType: 'amc_subscription', action, entityId, after, performedBy,
}).catch(() => {});

export const tell = (ownerType, ownerId, title, message, link = '') => notify({
  ownerType, ownerId: String(ownerId), source: 'PROJECT_STATUS', title, message, link, metadata: { module: 'amc' },
}).catch(() => {});

// ---------------------------------------------------------------- zones

/**
 * Give a contractor the zone their base location falls in, once. A contractor who already has
 * a zone keeps it — moving needs a request the office approves.
 */
export const ensureContractorZones = async (contractor) => {
  if (contractor.zones?.length) return contractor.zones.map(String);
  const { lat, lng } = contractor.baseLocation || {};
  if (lat == null || lng == null) return [];
  const zones = await zonesForPoint(lat, lng);
  if (!zones.length) return [];
  const ids = zones.map((z) => z._id);
  await ContractorProfile.updateOne({ _id: contractor._id, zones: { $size: 0 } }, { $set: { zones: ids } });
  contractor.zones = ids;
  return ids.map(String);
};

export const syncContractorZones = async () => {
  const unzoned = await ContractorProfile
    .find({ ...alive, status: 'approved', zones: { $size: 0 }, 'baseLocation.lat': { $ne: null } })
    .select('_id zones baseLocation').lean();
  for (const c of unzoned) await ensureContractorZones(c);
};

const siteZoneIds = async (sub) => {
  const [lng, lat] = sub.site?.location?.coordinates || [];
  if (lat == null || lng == null) return [];
  return (await zonesForPoint(lat, lng)).map((z) => String(z._id));
};

/** service id -> the profession ids that do it. */
const professionsByService = async (serviceIds) => {
  const rows = await Profession
    .find({ ...alive, status: 'active', amcSubcategories: { $in: serviceIds.map(oid) } })
    .select('_id amcSubcategories').lean();
  const map = new Map(serviceIds.map((id) => [String(id), new Set()]));
  rows.forEach((p) => (p.amcSubcategories || []).forEach((s) => map.get(String(s))?.add(String(p._id))));
  return map;
};

const contractorDoes = (contractor, professionIds) => (contractor.professions || []).some((p) => professionIds.has(String(p)));

/** Approved contractors who cover one of the zones the customer's pin is in. */
const contractorsInZones = async (zoneIds) => {
  if (!zoneIds.length) return [];
  await syncContractorZones();
  return ContractorProfile
    .find({ ...alive, ...takingWork('amc'), status: 'approved', isActive: { $ne: false }, zones: { $in: zoneIds.map(oid) } })
    .select('_id businessName professions zones').lean();
};

// ---------------------------------------------------------------- offering

const waiting = (sub) => sub.services.filter((s) => s.assignment === 'offering' && !s.contractorId);

const sendOffers = async (sub, contractors, serviceIds, stage, title = 'New AMC job') => {
  const expiresAt = new Date(Date.now() + OFFER_MINUTES * 60 * 1000);
  const offers = contractors.map((c) => ({
    contractorId: c._id, subcategoryIds: serviceIds.map(oid), stage, status: 'pending', sentAt: new Date(), expiresAt,
  }));
  await AmcSubscription.updateOne({ _id: sub._id }, { $push: { offers: { $each: offers } } });
  contractors.forEach((c) => tell(
    'CONTRACTOR',
    c._id,
    title,
    `${sub.plan.name} in ${sub.site?.city || 'your zone'}. Accept it within ${OFFER_MINUTES} minute${OFFER_MINUTES === 1 ? '' : 's'}.`,
    '/contractor/amc-jobs',
  ));
  // Move on the moment the offer lapses; the cron only catches what a restart missed.
  setTimeout(
    () => advanceDispatch(sub._id).catch((e) => logger.error(`[amc] dispatch ${sub._id}: ${e.message}`)),
    OFFER_MINUTES * 60 * 1000 + 1000,
  ).unref?.();
};

const toOffice = async (sub, serviceIds) => {
  if (!serviceIds.length) return;
  await AmcSubscription.updateOne(
    { _id: sub._id },
    { $set: { 'services.$[s].assignment': 'needs_admin' } },
    { arrayFilters: [{ 's.subcategoryId': { $in: serviceIds.map(oid) }, 's.contractorId': null, 's.assignment': 'offering' }] },
  );
  await audit('amc_subscription.needs_assignment', sub._id, { services: serviceIds.map(String) });
};

const offerSingles = async (sub, services) => {
  const ids = services.map((s) => String(s.subcategoryId));
  const [byService, nearby] = await Promise.all([professionsByService(ids), siteZoneIds(sub).then(contractorsInZones)]);
  const nobody = [];
  for (const id of ids) {
    const takers = nearby.filter((c) => contractorDoes(c, byService.get(id)));
    if (takers.length) await sendOffers(sub, takers, [id], 'single');
    else nobody.push(id);
  }
  await toOffice(sub, nobody);
};

/**
 * Move a subscription's offers on: close the ones that ran out of time, and go to the next
 * step for any service left with nobody to answer. Safe to call as often as liked.
 */
export const advanceDispatch = async (subscriptionId) => {
  const now = new Date();
  await AmcSubscription.updateOne(
    { _id: subscriptionId },
    { $set: { 'offers.$[o].status': 'expired' } },
    { arrayFilters: [{ 'o.status': 'pending', 'o.expiresAt': { $lte: now } }] },
  );
  const sub = await AmcSubscription.findById(subscriptionId).lean();
  if (!sub || sub.status !== 'active') return;

  const open = waiting(sub);
  if (!open.length) return;

  const covered = (id) => (sub.offers || []).some((o) => o.status === 'pending' && o.subcategoryIds.some((s) => same(s, id)));
  const idle = open.filter((s) => !covered(s.subcategoryId));
  if (!idle.length) return;

  // An office pick that was turned down goes back to the office, not out to everyone again.
  const triedSingle = (id) => (sub.offers || []).some((o) => ['all', 'single', 'office'].includes(o.stage) && o.subcategoryIds.some((s) => same(s, id)));
  await toOffice(sub, idle.filter((s) => triedSingle(s.subcategoryId)).map((s) => s.subcategoryId));
  const fresh = idle.filter((s) => !triedSingle(s.subcategoryId));
  if (!fresh.length) return;

  // Nothing offered yet and several services: first try one person for all of them.
  if (!(sub.offers || []).length && fresh.length > 1) {
    const ids = fresh.map((s) => String(s.subcategoryId));
    const [byService, nearby] = await Promise.all([professionsByService(ids), siteZoneIds(sub).then(contractorsInZones)]);
    const allRounders = nearby.filter((c) => ids.every((id) => contractorDoes(c, byService.get(id))));
    if (allRounders.length) {
      await sendOffers(sub, allRounders, ids, 'all');
      return;
    }
  }
  await offerSingles(sub, fresh);
};

export const advanceExpiredOffers = async () => {
  const rows = await AmcSubscription
    .find({ status: 'active', offers: { $elemMatch: { status: 'pending', expiresAt: { $lte: new Date() } } } })
    .select('_id').lean();
  for (const row of rows) {
    await advanceDispatch(row._id).catch((e) => logger.error(`[amc] dispatch ${row._id}: ${e.message}`));
  }
  return rows.length;
};

/** After services get a contractor: put them on the open visits and withdraw stale offers. */
const settleAssignment = async (subscriptionId, contractorId, serviceIds) => {
  await AmcMembershipVisit.updateMany(
    { subscriptionId, subcategoryId: { $in: serviceIds.map(oid) }, status: OPEN_VISIT },
    { $set: { contractorId } },
  );
  const sub = await AmcSubscription.findById(subscriptionId).lean();
  const stillWaiting = new Set(waiting(sub).map((s) => String(s.subcategoryId)));
  const dead = (sub.offers || [])
    .filter((o) => o.status === 'pending' && !o.subcategoryIds.some((s) => stillWaiting.has(String(s))))
    .map((o) => o._id);
  if (dead.length) {
    await AmcSubscription.updateOne(
      { _id: subscriptionId },
      { $set: { 'offers.$[o].status': 'closed' } },
      { arrayFilters: [{ 'o._id': { $in: dead } }] },
    );
  }
};

// ---------------------------------------------------------------- the contractor answers

/** What a contractor sees before accepting: the work and the area, never the customer. */
export const listContractorOffers = async (contractorId) => {
  const rows = await AmcSubscription
    .find({ status: 'active', offers: { $elemMatch: { contractorId, status: 'pending' } } })
    .lean();
  const now = new Date();
  const out = [];
  for (const sub of rows) {
    for (const offer of sub.offers) {
      if (!same(offer.contractorId, contractorId) || offer.status !== 'pending' || offer.expiresAt <= now) continue;
      const services = sub.services.filter((s) => offer.subcategoryIds.some((id) => same(id, s.subcategoryId)) && !s.contractorId);
      if (!services.length) continue;
      out.push({
        offerId: String(offer._id),
        subscriptionId: String(sub._id),
        planName: sub.plan.name,
        area: [sub.site?.area, sub.site?.city].filter(Boolean).join(', '),
        endsAt: sub.endsAt,
        expiresAt: offer.expiresAt,
        wholePlan: offer.stage === 'all',
        fromOffice: offer.stage === 'office',
        schedule: sub.schedule?.at ? { mode: sub.schedule.mode, at: sub.schedule.at } : null,
        services: services.map((s) => ({ name: s.name, visits: s.visitsTotal, amountPerVisit: (s.contractorAmount || 0) + (sub.instant?.contractorShare || 0) })),
      });
    }
  }
  return out.sort((a, b) => a.expiresAt - b.expiresAt);
};

export const acceptOffer = async (contractorId, subscriptionId, offerId) => {
  const sub = await AmcSubscription.findOne({ _id: subscriptionId, status: 'active' }).lean();
  const offer = sub?.offers?.find((o) => same(o._id, offerId) && same(o.contractorId, contractorId));
  if (!offer) throw new ValidationError('That job is no longer available');
  const ids = offer.subcategoryIds;
  const now = new Date();

  // One conditional update: it succeeds only while the offer is open and EVERY service in it
  // is still free, so two contractors can never both get the same work.
  const claimed = await AmcSubscription.updateOne(
    {
      _id: subscriptionId,
      offers: { $elemMatch: { _id: offer._id, contractorId: oid(contractorId), status: 'pending', expiresAt: { $gt: now } } },
      $and: ids.map((id) => ({ services: { $elemMatch: { subcategoryId: id, contractorId: null, assignment: { $ne: 'cancelled' } } } })),
    },
    {
      $set: {
        'services.$[s].contractorId': oid(contractorId),
        'services.$[s].assignment': 'assigned',
        'services.$[s].assignedAt': now,
        'offers.$[o].status': 'accepted',
        'offers.$[o].respondedAt': now,
      },
    },
    { arrayFilters: [{ 's.subcategoryId': { $in: ids } }, { 'o._id': offer._id }] },
  );
  if (!claimed.modifiedCount) throw new ValidationError('That job has already been taken');

  await settleAssignment(sub._id, oid(contractorId), ids);
  await audit('amc_subscription.job_accepted', sub._id, { contractorId: String(contractorId), services: ids.map(String) });
  tell('USER', sub.customerId, 'Technician assigned', `Your ${sub.plan.name} plan now has a technician.`, `/amc/my-plans/${sub._id}`);
  return { accepted: true };
};

export const rejectOffer = async (contractorId, subscriptionId, offerId) => {
  const result = await AmcSubscription.updateOne(
    { _id: subscriptionId, offers: { $elemMatch: { _id: oid(offerId), contractorId: oid(contractorId), status: 'pending' } } },
    { $set: { 'offers.$.status': 'rejected', 'offers.$.respondedAt': new Date() } },
  );
  if (!result.modifiedCount) throw new ValidationError('That job is no longer available');
  await advanceDispatch(subscriptionId);
  return { rejected: true };
};

// ---------------------------------------------------------------- the office

/**
 * Contractors the office can hand a service to. Everyone listed has a zone; `inZone` and
 * `doesService` say how well they fit, best first.
 */
export const listAssignable = async (subscriptionId, subcategoryId) => {
  const sub = await AmcSubscription.findById(subscriptionId).lean();
  if (!sub) throw new ValidationError('Plan not found');
  await syncContractorZones();
  const [zoneIds, byService, rows] = await Promise.all([
    siteZoneIds(sub),
    professionsByService([String(subcategoryId)]),
    ContractorProfile
      .find({ ...alive, status: 'approved', isActive: { $ne: false }, 'zones.0': { $exists: true } })
      .select('businessName ownerName phone professions zones').lean(),
  ]);
  return rows
    .map((c) => ({
      id: String(c._id),
      name: c.businessName || c.ownerName,
      phone: c.phone,
      inZone: c.zones.some((z) => zoneIds.includes(String(z))),
      doesService: contractorDoes(c, byService.get(String(subcategoryId))),
    }))
    .sort((a, b) => (Number(b.inZone) + Number(b.doesService)) - (Number(a.inZone) + Number(a.doesService)));
};

/**
 * The office picks a contractor for one service. This SENDS them the job — it is theirs only
 * once they accept. If they reject it, or do not answer in OFFER_MINUTES, the service comes
 * back to the office (see `advanceDispatch`).
 */
export const adminAssign = async (subscriptionId, subcategoryId, contractorId, performer = null) => {
  const contractor = await ContractorProfile.findOne({ _id: contractorId, ...alive, status: 'approved' })
    .select('businessName zones baseLocation isActive').lean();
  if (!contractor || contractor.isActive === false) throw new ValidationError('Choose an approved, active contractor');
  const zones = await ensureContractorZones(contractor);
  if (!zones.length) throw new ValidationError('This contractor has no zone. Assign them a zone first.');

  const sub = await AmcSubscription.findOne({ _id: subscriptionId, status: 'active' }).lean();
  const service = sub?.services.find((s) => same(s.subcategoryId, subcategoryId));
  if (!service || service.assignment === 'cancelled') throw new ValidationError('That service cannot be assigned');
  if (service.contractorId && same(service.contractorId, contractorId)) {
    throw new ValidationError('This contractor already has this service');
  }
  const previous = service.contractorId;

  // Nobody else may take it while this contractor is deciding.
  await AmcSubscription.updateOne(
    { _id: subscriptionId },
    { $set: { 'offers.$[o].status': 'closed' } },
    { arrayFilters: [{ 'o.status': 'pending', 'o.subcategoryIds': oid(subcategoryId) }] },
  );
  await AmcSubscription.updateOne(
    { _id: subscriptionId, 'services.subcategoryId': oid(subcategoryId) },
    { $set: { 'services.$.contractorId': null, 'services.$.assignment': 'offering', 'services.$.assignedAt': null } },
  );
  if (previous) {
    await AmcMembershipVisit.updateMany(
      { subscriptionId, subcategoryId: oid(subcategoryId), status: OPEN_VISIT },
      { $set: { contractorId: null } },
    );
    tell('CONTRACTOR', previous, 'AMC job moved', 'The office has given this AMC service to someone else.', '/contractor/amc-jobs');
  }

  await sendOffers(sub, [{ _id: oid(contractorId) }], [String(subcategoryId)], 'office', 'The office has sent you an AMC job');
  // A combined offer closed above may have covered other services too: keep those moving.
  await advanceDispatch(subscriptionId);
  await audit('amc_subscription.offered_by_office', subscriptionId, { contractorId: String(contractorId), subcategoryId: String(subcategoryId) }, performer);
};

/**
 * No contractor for a service: return the money paid towards it to the customer's wallet and
 * take the service off the plan. The amount is worked out here, from what was actually paid.
 */
export const refundService = async (subscriptionId, subcategoryId, { reason = '' } = {}, performer = null) => {
  const before = await AmcSubscription.findOne({ _id: subscriptionId, status: 'active' }).lean();
  const service = before?.services.find((s) => same(s.subcategoryId, subcategoryId));
  if (!service || service.assignment === 'cancelled') throw new ValidationError('That service cannot be refunded');
  if (service.contractorId) throw new ValidationError('A contractor has this service. Refunds are for services nobody could take.');

  // Claim first, so a double click cannot pay twice.
  const claim = await AmcSubscription.updateOne(
    { _id: subscriptionId, services: { $elemMatch: { subcategoryId: oid(subcategoryId), contractorId: null, assignment: { $ne: 'cancelled' } } } },
    { $set: { 'services.$.assignment': 'cancelled' } },
  );
  if (!claim.modifiedCount) throw new ValidationError('That service cannot be refunded');

  const sub = await AmcSubscription.findById(subscriptionId);
  const allVisits = sub.services.reduce((n, s) => n + s.visitsTotal, 0);
  const share = service.visitsTotal / allVisits;
  const lastOne = sub.services.every((s) => s.assignment === 'cancelled');

  // The advance, split by number of visits; the last service takes whatever rounding is left.
  const advancePaid = sub.payment.status === 'paid' ? sub.payment.amount : 0;
  const advanceReturned = (sub.refunds || []).reduce((n, r) => n + (r.advancePart || 0), 0);
  const advancePart = lastOne ? Math.max(0, round2(advancePaid - advanceReturned)) : round2(advancePaid * share);
  let amount = advancePart;

  // Anything already paid for this service's visits comes back too.
  sub.dues.forEach((due) => {
    if (due.kind === 'visit' && same(due.subcategoryId, subcategoryId)) {
      if (due.status === 'paid') amount = round2(amount + due.amount);
      else due.status = 'cancelled';
    }
  });
  const endDue = sub.dues.find((d) => d.kind === 'end' && d.status !== 'cancelled');
  if (endDue) {
    const balance = Math.max(0, sub.plan.price - sub.payment.amount);
    const part = lastOne ? endDue.amount : Math.min(endDue.amount, round2(balance * share));
    if (endDue.status === 'paid') amount = round2(amount + part);
    else if (lastOne) endDue.status = 'cancelled';
    else {
      endDue.amount = round2(endDue.amount - part);
      endDue.gatewayOrderId = ''; // an order already opened was for the old amount
    }
  }

  let transactionId = '';
  try {
    if (amount > 0) {
      transactionId = `service-refund-${sub._id}-${subcategoryId}`;
      await refundWalletBalance(sub.customerId, amount, `Refund: ${service.name} (${sub.plan.name}) — no technician available`, {
        module: 'construction',
        reasonCode: 'REFUND',
        refundTransactionId: transactionId,
        subscriptionId: String(sub._id),
      });
    }
  } catch (error) {
    await AmcSubscription.updateOne(
      { _id: subscriptionId, 'services.subcategoryId': oid(subcategoryId) },
      { $set: { 'services.$.assignment': 'needs_admin' } },
    );
    logger.error(`[amc] refund failed for ${subscriptionId}: ${error.message}`);
    throw new ValidationError('The money could not be added to the wallet, so nothing was changed. Try again.');
  }

  sub.refunds.push({
    subcategoryId: oid(subcategoryId),
    serviceName: service.name,
    amount,
    advancePart,
    reason: String(reason || '').slice(0, 300) || 'No technician available in this area',
    by: performer,
    at: new Date(),
    walletTransactionId: transactionId,
  });
  if (lastOne) sub.status = 'cancelled';
  await sub.save();

  await AmcMembershipVisit.updateMany(
    { subscriptionId, subcategoryId: oid(subcategoryId), status: OPEN_VISIT },
    { $set: { status: 'cancelled' } },
  );
  await settleAssignment(sub._id, null, []);
  await audit('amc_subscription.service_refunded', sub._id, { service: service.name, amount }, performer);
  tell('USER', sub.customerId, 'Refund added to your wallet', `₹${amount} for ${service.name} — we could not find a technician.`, `/amc/my-plans/${sub._id}`);
  return { amount };
};

// ---------------------------------------------------------------- zone change requests

export const getContractorZoneInfo = async (contractorId) => {
  const contractor = await ContractorProfile.findById(contractorId).select('zones baseLocation zoneRequest').lean();
  if (!contractor) throw new ValidationError('Contractor not found');
  await ensureContractorZones(contractor);
  const zones = await ServiceZone.find({ ...alive, status: 'active' }).select('name city').sort({ name: 1 }).lean();
  const label = (id) => zones.find((z) => same(z._id, id));
  return {
    myZones: (contractor.zones || []).map((id) => label(id)).filter(Boolean),
    zones,
    request: contractor.zoneRequest?.status && contractor.zoneRequest.status !== 'none'
      ? { ...contractor.zoneRequest, zoneName: label(contractor.zoneRequest.zoneId)?.name || '' }
      : null,
  };
};

export const requestZoneChange = async (contractorId, { zoneId, reason = '' }) => {
  if (!mongoose.Types.ObjectId.isValid(zoneId) || !(await ServiceZone.exists({ _id: zoneId, ...alive, status: 'active' }))) {
    throw new ValidationError('Choose a zone');
  }
  const result = await ContractorProfile.updateOne(
    { _id: contractorId, 'zoneRequest.status': { $ne: 'pending' } },
    {
      $set: {
        zoneRequest: {
          zoneId: oid(zoneId), reason: String(reason).trim().slice(0, 300), status: 'pending', requestedAt: new Date(), decidedAt: null,
        },
      },
    },
  );
  if (!result.modifiedCount) throw new ValidationError('You already have a request waiting for the office');
  return getContractorZoneInfo(contractorId);
};

/** For the office: who is waiting for a zone change, and who has no zone at all. */
export const listZoneAttention = async () => {
  await syncContractorZones();
  const [requests, unzoned, zones] = await Promise.all([
    ContractorProfile.find({ ...alive, 'zoneRequest.status': 'pending' })
      .select('businessName ownerName phone zones zoneRequest').lean(),
    ContractorProfile.find({ ...alive, status: 'approved', zones: { $size: 0 } })
      .select('businessName ownerName phone baseLocation').lean(),
    ServiceZone.find({ ...alive, status: 'active' }).select('name city').sort({ name: 1 }).lean(),
  ]);
  const zoneName = (id) => zones.find((z) => same(z._id, id))?.name || '';
  return {
    zones,
    requests: requests.map((c) => ({
      id: String(c._id),
      name: c.businessName || c.ownerName,
      phone: c.phone,
      from: (c.zones || []).map(zoneName).filter(Boolean).join(', '),
      toZoneId: String(c.zoneRequest.zoneId),
      to: zoneName(c.zoneRequest.zoneId),
      reason: c.zoneRequest.reason,
      requestedAt: c.zoneRequest.requestedAt,
    })),
    outsideZones: unzoned.map((c) => ({
      id: String(c._id),
      name: c.businessName || c.ownerName,
      phone: c.phone,
      address: c.baseLocation?.address || '',
    })),
  };
};

export const setContractorZone = async (contractorId, zoneId, performer = null) => {
  if (!(await ServiceZone.exists({ _id: zoneId, ...alive }))) throw new ValidationError('Choose a zone');
  const result = await ContractorProfile.updateOne({ _id: contractorId, ...alive }, { $set: { zones: [oid(zoneId)] } });
  if (!result.matchedCount) throw new ValidationError('Contractor not found');
  await audit('amc_contractor.zone_set', contractorId, { zoneId: String(zoneId) }, performer);
  tell('CONTRACTOR', contractorId, 'Your service zone was updated', 'New AMC jobs will come from this zone.', '/contractor/amc-jobs');
};

export const decideZoneRequest = async (contractorId, approve, performer = null) => {
  const contractor = await ContractorProfile.findOne({ _id: contractorId, 'zoneRequest.status': 'pending' })
    .select('zoneRequest').lean();
  if (!contractor) throw new ValidationError('There is no request waiting');
  await ContractorProfile.updateOne(
    { _id: contractorId },
    { $set: { 'zoneRequest.status': approve ? 'approved' : 'rejected', 'zoneRequest.decidedAt': new Date() } },
  );
  if (approve) await setContractorZone(contractorId, contractor.zoneRequest.zoneId, performer);
  else tell('CONTRACTOR', contractorId, 'Zone change not approved', 'Your current zone stays.', '/contractor/amc-jobs');
};
