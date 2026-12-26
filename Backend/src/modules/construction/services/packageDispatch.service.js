import { takingWork, workTypeOf } from '../utils/availability.js';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { buildPaginationOptions, buildPaginatedResult } from '../../../utils/helpers.js';
import { logger } from '../../../utils/logger.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { debitWallet, creditWallet } from '../../../core/payments/wallet.service.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { getSettings } from './settings.service.js';
import { notify, notifyAdmins, contractorName } from './notify.service.js';
import { adminRequestsLink, customerVisitLink } from '../utils/packageLinks.js';
import { distanceKm, pinOfRequest } from '../utils/location.js';
import { professionsForCategory } from './profession.service.js';
import { zonesForPoint, zonesConfigured } from './serviceZone.service.js';

/**
 * Sending a paid package request to nearby contractors, and what they do with it.
 *
 * "Nearby" means DISTANCE: an approved contractor whose base location (the pin they set
 * at registration) is within the office's dispatch radius (settings.matching.dispatchRadiusKm)
 * of the customer's pin, nearest first. A contractor who has set their own, smaller travel
 * radius is only offered what falls inside it. A contractor with no base location is never
 * offered a request.
 *
 * A customer who booked without a map pin (the map would not load) cannot be measured, so
 * only that request falls back to the old rule: the contractor lists the customer's city or
 * locality among the areas they work in.
 *
 * The request is BROADCAST to the best few (settings.matching.shortlistSize) and
 * the first to accept takes it — the customer has already paid for a visit, so
 * speed matters more than choice. If none of them answer in time, the next batch
 * gets it; if nobody covers the area at all, or the batches run out, the request is
 * flagged for the office instead of sitting silently.
 */
const alive = { isDeleted: { $ne: true } };

const adminLink = adminRequestsLink;

/** Commercial visits are never broadcast: the office chooses the contractor. */
export const isCommercial = (request) => request?.package?.segment === 'commercial';

const shortRef = (id) => `#${String(id).slice(-6).toUpperCase()}`;

/** A push to the office. Best effort — a failed alert must never undo the dispatch that raised it. */
const alertOffice = (request, title, message) => notifyAdmins({
  source: 'NEW_LEAD',
  title,
  message,
  link: adminLink(request),
  metadata: { packageRequestId: String(request._id), segment: request.package?.segment || '' },
}).catch(() => {});

const assignSlaHours = async () => Number((await getSettings()).matching?.assignSlaHours) || 4;

/**
 * The customer has paid and nobody has taken the visit yet: say so, instead of leaving
 * them wondering. Once per request. Not for commercial, where the office assigns from the start.
 */
const tellCustomerWaiting = async (request) => {
  if (isCommercial(request) || request.package?.segment === 'amc' || !request.customerId) return;
  try {
    const first = await PackageRequest.updateOne(
      { _id: request._id, assignedContractorId: null, 'dispatch.customerWaitNotifiedAt': null },
      { $set: { 'dispatch.customerWaitNotifiedAt': new Date() } },
    );
    if (!first.modifiedCount) return;
    const hours = await assignSlaHours();
    await notify({
      ownerType: 'USER',
      ownerId: String(request.customerId),
      source: 'NEW_LEAD',
      title: 'We are finding your contractor',
      message: `We are finding the right contractor for your ${request.package?.name || 'booking'}`
        + ` and will confirm within ${hours} hour${hours === 1 ? '' : 's'}.`,
      link: customerVisitLink(request),
      metadata: { packageRequestId: String(request._id) },
    });
  } catch (error) {
    logger.warn(`[construction] waiting notice failed for ${request._id}: ${error.message}`);
  }
};

/**
 * Sweep: requests still without a contractor past the promised time. The office is
 * paged again and the customer told it is being handled personally. Once per request.
 */
export const escalateUnassignedRequests = async () => {
  const hours = await assignSlaHours();
  const overdue = await PackageRequest.find({
    ...alive,
    assignedContractorId: null,
    status: { $nin: ['awaiting_payment', 'lost', 'won'] },
    'dispatch.state': { $in: ['awaiting_admin', 'unassigned', 'no_contractors'] },
    'dispatch.customerWaitNotifiedAt': { $ne: null, $lt: new Date(Date.now() - hours * 3600000) },
    'dispatch.slaBreachedAt': null,
  }).select('customerId package site payment').lean();

  let escalated = 0;
  for (const request of overdue) {
    const claim = await PackageRequest.updateOne(
      { _id: request._id, assignedContractorId: null, 'dispatch.slaBreachedAt': null },
      { $set: { 'dispatch.slaBreachedAt': new Date() } },
    );
    if (!claim.modifiedCount) continue;
    escalated += 1;
    alertOffice(
      request,
      'Overdue: site visit still has no contractor',
      `${request.package?.name || 'Package'} in ${request.site?.city} (${shortRef(request._id)}) has waited more than ${hours} hours. The customer was promised a contractor by now.`,
    );
    await notify({
      ownerType: 'USER',
      ownerId: String(request.customerId),
      source: 'NEW_LEAD',
      title: 'We are still arranging your visit',
      message: 'Our team is assigning a contractor personally.'
        + (request.payment?.status === 'paid' ? ' If you would rather not wait, contact us for a refund of the visiting fee.' : ''),
      link: customerVisitLink(request),
      metadata: { packageRequestId: String(request._id) },
    }).catch(() => {});
  }
  return { escalated };
};

/** Array filters and positional updates are not always cast by Mongoose, so ids are made real ObjectIds up front. */
const oid = (value) => new mongoose.Types.ObjectId(String(value));

/** How long a site-visit offer rings. Unanswered after this, the office assigns it. */
const OFFER_SECONDS = Number(process.env.PACKAGE_OFFER_SECONDS) > 0 ? Number(process.env.PACKAGE_OFFER_SECONDS) : 60;

/** Act the moment offers lapse; the every-minute cron only catches what a restart missed. */
const sweepWhenOffersLapse = () => {
  setTimeout(
    () => expireStalePackageOffers().catch((e) => logger.warn(`[construction] offer sweep failed: ${e.message}`)),
    OFFER_SECONDS * 1000 + 1000,
  ).unref?.();
};

const audit = (action, extra) => recordAudit({
  module: 'construction',
  entityType: 'package_request',
  ...extra,
  action,
});

/** `{ enabled, amount }` for `settings.money.siteVisitAcceptanceFee*` — `amount` is 0 when disabled. */
export const getAcceptanceFeeConfig = async () => {
  const settings = await getSettings();
  const money = settings.money || {};
  const enabled = money.siteVisitAcceptanceFeeEnabled === true;
  return { enabled, amount: enabled ? (Number(money.siteVisitAcceptanceFee) || 0) : 0 };
};

// ---------- Matching ----------

const SCORE = {
  CITY_EXACT: 25,      // a listed area is exactly the customer's city
  CITY_PARTIAL: 18,    // a listed area mentions it: "Indore, Madhya Pradesh"
  AREA_EXACT: 30,      // works in the customer's own locality
  AREA_PARTIAL: 22,
  RATING: 10,
  EXPERIENCE: 5,
};

/**
 * Lower-case, punctuation to spaces, whitespace collapsed — so "Indore, M.P." and
 * "indore  mp" compare as the same words.
 */
const normalizePlace = (value) => String(value || '')
  .toLowerCase()
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

/** Whole-word containment: "indore madhya pradesh" contains "indore", "indorex" does not. */
const containsPhrase = (haystack, needle) => Boolean(needle) && ` ${haystack} `.includes(` ${needle} `);

/**
 * How well one place name a contractor typed matches the place the customer gave:
 * 'exact', 'partial' (one mentions the other as whole words), or null.
 *
 * Contractors type their areas freely — "each city or locality" — so "Indore",
 * "Indore, MP" and "Vijay Nagar, Indore" are all real answers, and demanding an
 * exact string would leave a customer in Indore matching nobody who works there.
 * Very short fragments are ignored either way so a stray "a" cannot match a city.
 */
const placeMatch = (listedArea, wanted) => {
  const area = normalizePlace(listedArea);
  const target = normalizePlace(wanted);
  if (!area || !target) return null;
  if (area === target) return 'exact';
  if (target.length >= 3 && containsPhrase(area, target)) return 'partial';
  if (area.length >= 3 && containsPhrase(target, area)) return 'partial';
  return null;
};

/** The best match among all the areas a contractor lists. */
const bestPlaceMatch = (listedAreas, wanted) => {
  let best = null;
  for (const listed of listedAreas || []) {
    const match = placeMatch(listed, wanted);
    if (match === 'exact') return 'exact';
    if (match) best = match;
  }
  return best;
};

/**
 * EVERY approved, active contractor who covers the request's place, best first —
 * including any who have already been asked. Kept separate from "who is left to
 * ask" so the office can be told the difference between "nobody works there" and
 * "everyone who works there has already been asked".
 *
 * `isActive` is only excluded when it is explicitly false, the same rule the
 * contractor login guard uses: an older profile with no value at all is not suspended.
 */
const matchByRadius = async (pin, {
  categoryId = null, categoryModule = '', workType = null, radiusMultiplier = 1,
} = {}) => {
  const settings = await getSettings();
  const radiusKm = (Number(settings.matching?.dispatchRadiusKm) || 10) * radiusMultiplier;

  const filter = {
    ...alive,
    status: 'approved',
    isActive: { $ne: false },
    'baseLocation.lat': { $type: 'number' },
    'baseLocation.lng': { $type: 'number' },
    ...(workType ? takingWork(workType) : {}),
  };

  /**
   * Narrow to the right trade and area when the request knows its category.
   *
   * Only applied when a profession actually covers the category: if none does, that
   * is an office setup gap, and falling back to plain radius matching keeps work
   * flowing instead of stranding the request while someone notices. The empty case
   * is still visible through the admin match preview.
   */
  if (categoryId && categoryModule) {
    const professions = await professionsForCategory(categoryModule, categoryId);
    if (professions.length) {
      filter.professions = { $in: professions.map((p) => p._id) };
      const zoneIds = (await zonesForPoint(pin.lat, pin.lng)).map((z) => z._id);
      if (zoneIds.length) {
        // A contractor with no zones set has not been zoned yet, so they stay eligible.
        filter.$or = [{ zones: { $in: zoneIds } }, { zones: { $size: 0 } }];
      } else if (await zonesConfigured()) {
        // Zones are in use and this pin is in none of them: the site is outside the
        // service area, so no contractor is eligible. Returning early matters — without
        // it the zone clause is simply dropped and the job goes to the whole trade.
        return [];
      }
    }
  }

  const candidates = await ContractorProfile
    .find(filter)
    .select('businessName ownerName phone serviceAreas yearsExperience rating baseLocation travelRadiusKm zones professions')
    .lean();

  const matches = [];
  for (const contractor of candidates) {
    const km = distanceKm(pin.lat, pin.lng, contractor.baseLocation.lat, contractor.baseLocation.lng);
    const own = Number(contractor.travelRadiusKm) || 0;
    const limit = own > 0 ? Math.min(radiusKm, own) : radiusKm;
    if (km > limit) continue;

    const rating = Number(contractor.rating) || 0;
    const years = Number(contractor.yearsExperience) || 0;
    const reasons = [`${km.toFixed(1)} km from the site`];
    if (rating > 0) reasons.push(`Rated ${rating.toFixed(1)}`);
    if (years >= 10) reasons.push(`${years} years experience`);
    matches.push({
      contractor,
      distanceKm: Math.round(km * 10) / 10,
      score: Math.round((rating / 5) * SCORE.RATING + Math.min(years / 4, 1) * SCORE.EXPERIENCE),
      reasons,
    });
  }
  return matches.sort((a, b) => a.distanceKm - b.distanceKm || b.score - a.score);
};

export const matchNearbyContractors = async (request, { radiusMultiplier = 1 } = {}) => {
  const pin = pinOfRequest(request);
  if (pin) {
    return matchByRadius(pin, {
      categoryId: request?.package?.categoryId || null,
      categoryModule: request?.package?.categoryModule || '',
      workType: workTypeOf(request),
      radiusMultiplier,
    });
  }

  const city = request.site?.city;
  const area = request.site?.area;
  if (!normalizePlace(city) && !normalizePlace(area)) return [];

  const candidates = await ContractorProfile
    .find({
      ...alive,
      status: 'approved',
      isActive: { $ne: false },
      ...(workTypeOf(request) ? takingWork(workTypeOf(request)) : {}),
      $or: [{ 'serviceAreas.0': { $exists: true } }, { 'baseLocation.lat': { $type: 'number' } }],
    })
    .select('businessName ownerName serviceAreas baseLocation yearsExperience rating')
    .lean();

  const matches = [];
  for (const contractor of candidates) {
    // Only used for a booking made without a map pin: the city / locality of the contractor's
    // base location counts as a place they work in (plus any list an older registration saved).
    const places = [
      ...(contractor.serviceAreas || []),
      contractor.baseLocation?.city,
      contractor.baseLocation?.area,
    ].filter(Boolean);
    const cityMatch = bestPlaceMatch(places, city);
    const areaMatch = area ? bestPlaceMatch(places, area) : null;
    if (!cityMatch && !areaMatch) continue;

    const reasons = [];
    let score = 0;
    if (cityMatch) {
      score += cityMatch === 'exact' ? SCORE.CITY_EXACT : SCORE.CITY_PARTIAL;
      reasons.push(`Works in ${city}`);
    }
    if (areaMatch) {
      score += areaMatch === 'exact' ? SCORE.AREA_EXACT : SCORE.AREA_PARTIAL;
      reasons.push(`Works in ${area}`);
    }
    const rating = Number(contractor.rating) || 0;
    if (rating > 0) {
      score += (rating / 5) * SCORE.RATING;
      reasons.push(`Rated ${rating.toFixed(1)}`);
    }
    const years = Number(contractor.yearsExperience) || 0;
    score += Math.min(years / 4, 1) * SCORE.EXPERIENCE;
    if (years >= 10) reasons.push(`${years} years experience`);

    matches.push({ contractor, score: Math.round(score), reasons });
  }
  return matches.sort((a, b) => b.score - a.score);
};

/**
 * Contractors working in the customer's city/locality, for the customer's home
 * screen — same matching as dispatch, but only public profile fields go out
 * (no phone, email, documents or bank details).
 */
export const listNearbyContractorsForCustomer = async ({ city, area, limit = 10 } = {}) => {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 20));
  const top = (await matchNearbyContractors({ site: { city, area } })).slice(0, safeLimit);
  if (!top.length) return [];

  const rows = await ContractorProfile
    .find({ _id: { $in: top.map((m) => m.contractor._id) } })
    .select('businessName profileImage rating totalRatings yearsExperience completedProjects trades')
    .populate('trades', 'name')
    .lean();
  const byId = new Map(rows.map((row) => [String(row._id), row]));

  return top.map(({ contractor, reasons }) => {
    const row = byId.get(String(contractor._id)) || contractor;
    return {
      id: String(contractor._id),
      businessName: row.businessName || '',
      profileImage: row.profileImage || '',
      rating: Number(row.rating) || 0,
      totalRatings: Number(row.totalRatings) || 0,
      yearsExperience: Number(row.yearsExperience) || 0,
      completedProjects: Number(row.completedProjects) || 0,
      trades: (row.trades || []).map((t) => t?.name).filter(Boolean).slice(0, 3),
      reasons,
    };
  });
};

/** Contractors covering the place who have NOT already been offered this request, best first. */
export const rankNearbyContractors = async (request, { excludeIds = [], radiusMultiplier = 1 } = {}) => {
  const skip = new Set(excludeIds.map(String));
  return (await matchNearbyContractors(request, { radiusMultiplier })).filter((m) => !skip.has(String(m.contractor._id)));
};

// ---------- Sending ----------

/**
 * Offer a PAID request to the next batch of nearby contractors.
 *
 * Refuses an unpaid one. That check lives here, not only in the caller, so no
 * future code path can send a request whose visiting fee has not been verified.
 *
 * Always answers `{ sent, candidates, coverage, state, reason? }`. `coverage` is how
 * many contractors cover the place AT ALL, so a caller can tell "nobody works
 * there" (`no_coverage`) from "everyone who does has already been asked"
 * (`all_asked`) — two very different problems for the office.
 */
export const dispatchRequest = async (requestId) => {
  const request = await PackageRequest.findById(requestId).lean();
  if (!request) throw new ValidationError('Request not found');

  const paymentStatus = request.payment?.status || 'not_required';
  if (!['paid', 'not_required'].includes(paymentStatus)) {
    throw new ValidationError('The visiting fee has not been paid for this request');
  }
  if (request.assignedContractorId) return { sent: 0, candidates: 0, coverage: 0, state: 'accepted' };

  // Commercial: straight to the office, nothing goes to contractors. Claimed with a
  // conditional update so a payment reconciled by both the browser and the webhook
  // alerts the office once.
  if (isCommercial(request)) {
    const claimed = await PackageRequest.findOneAndUpdate(
      { _id: requestId, assignedContractorId: null, 'dispatch.state': { $ne: 'awaiting_admin' } },
      { $set: { 'dispatch.state': 'awaiting_admin', 'dispatch.lastDispatchedAt': new Date() } },
    ).select('_id').lean();
    if (claimed) {
      alertOffice(
        request,
        'New commercial site visit — assign a contractor',
        `${request.package?.name || 'Package'} in ${request.site?.city} (${shortRef(requestId)}) has been paid for and needs a contractor.`,
      );
      await audit('package_request.awaiting_admin', { entityId: requestId, after: { segment: 'commercial' } });
    }
    return { sent: 0, candidates: 0, coverage: 0, state: 'awaiting_admin' };
  }

  const settings = await getSettings();
  // AMC: offer to everyone in range at once and hand it to the office if nobody takes it — never a "next batch".
  const isAmc = request.package?.segment === 'amc';
  const batchSize = isAmc ? Number.MAX_SAFE_INTEGER : (Number(settings.matching?.shortlistSize) || 5);

  const alreadyOffered = new Set((request.offers || []).map((o) => String(o.contractorId)));
  const everyone = await matchNearbyContractors(request);
  const coverage = everyone.length;
  const ranked = everyone.filter((m) => !alreadyOffered.has(String(m.contractor._id)));

  if (!ranked.length) {
    // Nobody left to ask. Say why: nobody works there, or everyone who does was asked.
    // If some offers are still open the request is simply waiting on them — it is NOT
    // unassigned, and must not be flagged as if the office needed to step in.
    const hasOpenOffers = (request.offers || []).some((o) => o.status === 'offered');
    const state = hasOpenOffers ? 'sent' : (alreadyOffered.size ? 'unassigned' : 'no_contractors');
    const reason = coverage === 0 ? 'no_coverage' : 'all_asked';
    await PackageRequest.updateOne(
      { _id: requestId, assignedContractorId: null },
      { $set: { 'dispatch.state': state, 'dispatch.lastDispatchedAt': new Date() } },
    );
    logger.warn(`[construction] package request ${requestId}: ${state} (${reason}) for ${request.site?.city}`);

    // Nobody took it and nobody is left to ask: the office has to step in. Only on the
    // transition, so a repeated sweep does not page them over and over.
    if (['unassigned', 'no_contractors'].includes(state) && request.dispatch?.state !== state) {
      alertOffice(
        request,
        state === 'no_contractors' ? 'Site visit: no contractor covers this area' : 'Site visit: nobody accepted',
        state === 'no_contractors'
          ? `${request.package?.name || 'Package'} in ${request.site?.city} (${shortRef(requestId)}) — no approved contractor works there. Assign one.`
          : `${request.package?.name || 'Package'} in ${request.site?.city} (${shortRef(requestId)}) — every contractor asked has declined or not answered. Assign one.`,
      );
    }
    if (['unassigned', 'no_contractors'].includes(state)) await tellCustomerWaiting(request);
    return { sent: 0, candidates: 0, coverage, state, reason };
  }

  const chosen = ranked.slice(0, batchSize);
  const updated = await sendOffers(request, chosen);
  if (!updated) return { sent: 0, candidates: ranked.length, coverage, state: 'accepted' };

  await audit('package_request.dispatched', {
    entityId: requestId,
    after: { sent: chosen.length, round: updated.dispatch?.rounds, candidates: ranked.length, coverage },
  });
  logger.info(`[construction] package request ${requestId}: offered to ${chosen.length} of ${ranked.length} contractor(s)`);
  return { sent: chosen.length, candidates: ranked.length, coverage, state: 'sent' };
};

/**
 * Put `chosen` on the request as fresh offers and ring them. Returns the updated request,
 * or null when `guard` no longer matches (someone accepted, or another sweep got there first).
 */
const sendOffers = async (request, chosen, { guard = {}, set = {} } = {}) => {
  const requestId = request._id;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OFFER_SECONDS * 1000);
  sweepWhenOffersLapse();

  // Conditional on nobody having accepted meanwhile, so a slow re-send can never
  // push new offers onto a request that has just been taken.
  const updated = await PackageRequest.findOneAndUpdate(
    { _id: requestId, assignedContractorId: null, ...guard },
    {
      $push: {
        offers: {
          $each: chosen.map((entry) => ({
            contractorId: entry.contractor._id,
            status: 'offered',
            offeredAt: now,
            expiresAt,
            matchReasons: entry.reasons,
          })),
        },
      },
      $set: { 'dispatch.state': 'sent', 'dispatch.lastDispatchedAt': now, ...set },
      $inc: { 'dispatch.rounds': 1 },
    },
    { new: true },
  ).lean();
  if (!updated) return null;

  // Tell them straight away. Best effort: a failed push must never undo an offer
  // that was legitimately made.
  for (const entry of chosen) {
    notify({
      ownerType: 'CONTRACTOR',
      ownerId: String(entry.contractor._id),
      source: 'NEW_LEAD',
      title: 'New site visit request — accept now',
      message: `${request.package?.name || 'Package'} in ${request.site?.city}`
        + ` — first to accept gets it. Reply within ${OFFER_SECONDS} seconds`,
      link: `/contractor/package-requests/${requestId}`,
      metadata: { packageRequestId: String(requestId) },
    }).catch(() => {});
  }
  return updated;
};

/**
 * Nobody in the last batch took it: offer the next best contractors before troubling the
 * office. The final wave also looks further out. Returns true when new offers went out.
 *
 * Never for commercial or AMC requests, or once the office has chosen a contractor.
 */
const dispatchNextWave = async (request) => {
  if (isCommercial(request) || request.package?.segment === 'amc') return false;
  if ((request.offers || []).some((o) => o.byOffice)) return false;

  const settings = await getSettings();
  const maxWaves = Number(settings.matching?.maxDispatchWaves) || 3;
  const wave = Number(request.dispatch?.wave) || 1;
  if (wave >= maxWaves) return false;

  const excludeIds = (request.offers || []).map((o) => o.contractorId);
  const multiplier = Number(settings.matching?.lastWaveRadiusMultiplier) || 1.5;
  let nextWave = wave + 1;
  let ranked = nextWave < maxWaves ? await rankNearbyContractors(request, { excludeIds }) : [];
  if (!ranked.length) {
    // The last wave, or nobody new inside the normal radius: widen the search and make it final.
    nextWave = maxWaves;
    ranked = await rankNearbyContractors(request, { excludeIds, radiusMultiplier: multiplier });
  }
  if (!ranked.length) return false;

  const chosen = ranked.slice(0, Number(settings.matching?.shortlistSize) || 5);
  const updated = await sendOffers(request, chosen, {
    // Requests made before waves existed have no `dispatch.wave`; they are on wave 1.
    guard: { 'dispatch.wave': wave === 1 ? { $in: [1, null] } : wave, 'offers.status': { $ne: 'offered' } },
    set: { 'dispatch.wave': nextWave },
  });
  // The guard failed: another sweep sent this wave, or the request was just taken. Either way
  // there is nothing left for the office to do.
  if (!updated) return true;

  await audit('package_request.next_wave', {
    entityId: request._id,
    after: { wave: nextWave, sent: chosen.length },
  });
  logger.info(`[construction] package request ${request._id}: wave ${nextWave} offered to ${chosen.length} contractor(s)`);
  return true;
};

/** Every offer is answered or lapsed: try the next wave, else hand it to the office. */
const moveOn = async (request, what) => {
  try {
    if (await dispatchNextWave(request)) return;
  } catch (error) {
    logger.warn(`[construction] next dispatch wave failed for ${request._id}: ${error.message}`);
  }
  await backToOffice(request, what);
};

/**
 * Send a paid request to EVERY contractor who covers the place, again.
 *
 * This is the office's "nobody has picked it up" button, so unlike the automatic
 * batches it does not skip contractors who were already asked — an offer sitting
 * unseen is exactly the problem. For each contractor covering the place:
 *
 *   - never asked           -> a new offer is made
 *   - asked, still waiting  -> the offer is refreshed (new deadline) and they are reminded
 *   - asked, lapsed/withdrawn -> the offer is reopened and they are told again
 *   - asked and DECLINED    -> left alone: they answered, and asking again would be nagging
 *
 * Nobody is ever offered the request twice at once: an existing offer is reopened,
 * not duplicated. Like every path here it refuses an unpaid request.
 *
 * Answers `{ sent, newlyAsked, reminded, declined, coverage, state, reason? }`.
 */
export const resendToAll = async (requestId) => {
  const request = await PackageRequest.findById(requestId).lean();
  if (!request) throw new ValidationError('Request not found');

  const paymentStatus = request.payment?.status || 'not_required';
  if (!['paid', 'not_required'].includes(paymentStatus)) {
    throw new ValidationError('The visiting fee has not been paid for this request');
  }
  if (request.assignedContractorId) throw new ValidationError('A contractor has already taken this request');
  if (isCommercial(request)) {
    throw new ValidationError('Commercial visits are not broadcast — assign a contractor to this request instead');
  }

  const settings = await getSettings();

  const everyone = await matchNearbyContractors(request);
  const coverage = everyone.length;
  const current = request.dispatch?.state || 'not_sent';

  if (!coverage) {
    const hasOffers = (request.offers || []).length > 0;
    if (!hasOffers) {
      await PackageRequest.updateOne(
        { _id: requestId, assignedContractorId: null },
        { $set: { 'dispatch.state': 'no_contractors', 'dispatch.lastDispatchedAt': new Date() } },
      );
    }
    return { sent: 0, newlyAsked: 0, reminded: 0, declined: 0, coverage: 0, state: hasOffers ? current : 'no_contractors', reason: 'no_coverage' };
  }

  const existingById = new Map((request.offers || []).map((o) => [String(o.contractorId), o]));
  const toAdd = [];
  const toReopen = [];
  let declined = 0;
  for (const match of everyone) {
    const existing = existingById.get(String(match.contractor._id));
    if (!existing) toAdd.push(match);
    else if (existing.status === 'declined') declined += 1;
    else toReopen.push(match);
  }

  if (!toAdd.length && !toReopen.length) {
    return { sent: 0, newlyAsked: 0, reminded: 0, declined, coverage, state: current, reason: 'all_declined' };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + OFFER_SECONDS * 1000);
  sweepWhenOffersLapse();

  // Two separate writes: Mongo will not take a push and a positional update on the
  // same array in one statement. Each is conditional on nobody having accepted meanwhile.
  if (toReopen.length) {
    await PackageRequest.updateOne(
      { _id: requestId, assignedContractorId: null },
      {
        $set: {
          'offers.$[o].status': 'offered',
          'offers.$[o].offeredAt': now,
          'offers.$[o].expiresAt': expiresAt,
          'offers.$[o].respondedAt': null,
          'offers.$[o].reminderSentAt': null,
        },
      },
      {
        arrayFilters: [{
          'o.contractorId': { $in: toReopen.map((m) => m.contractor._id) },
          'o.status': { $in: ['offered', 'expired', 'withdrawn'] },
        }],
      },
    );
  }
  if (toAdd.length) {
    await PackageRequest.updateOne(
      { _id: requestId, assignedContractorId: null },
      {
        $push: {
          offers: {
            $each: toAdd.map((entry) => ({
              contractorId: entry.contractor._id,
              status: 'offered',
              offeredAt: now,
              expiresAt,
              matchReasons: entry.reasons,
            })),
          },
        },
      },
    );
  }
  await PackageRequest.updateOne(
    { _id: requestId, assignedContractorId: null },
    { $set: { 'dispatch.state': 'sent', 'dispatch.lastDispatchedAt': now }, $inc: { 'dispatch.rounds': 1 } },
  );

  const tell = (entry, title) => notify({
    ownerType: 'CONTRACTOR',
    ownerId: String(entry.contractor._id),
    source: 'NEW_LEAD',
    title,
    message: `${request.package?.name || 'Package'} in ${request.site?.city} — reply within ${OFFER_SECONDS} seconds`,
    link: `/contractor/package-requests/${requestId}`,
    metadata: { packageRequestId: String(requestId) },
  }).catch(() => {});
  toAdd.forEach((entry) => tell(entry, 'New site visit request — accept now'));
  toReopen.forEach((entry) => tell(entry, 'Reminder: site visit request waiting'));

  await audit('package_request.resent_to_all', {
    entityId: requestId,
    after: { newlyAsked: toAdd.length, reminded: toReopen.length, declined, coverage },
  });
  logger.info(
    `[construction] package request ${requestId}: resent to all — ${toAdd.length} new, ${toReopen.length} reminded, ${declined} declined earlier`,
  );
  return {
    sent: toAdd.length + toReopen.length,
    newlyAsked: toAdd.length,
    reminded: toReopen.length,
    declined,
    coverage,
    state: 'sent',
  };
};

// ---------- What a contractor does with an offer ----------

/** Contractors whose open offer was just closed because someone else got the request. */
const notifyOffersTaken = (request, offers) => {
  for (const offer of offers) {
    notify({
      ownerType: 'CONTRACTOR',
      ownerId: String(offer.contractorId),
      source: 'NEW_LEAD',
      title: 'Site visit already taken',
      message: `${request.package?.name || 'Package'} in ${request.site?.city} was accepted by another contractor.`,
      link: '/contractor/package-requests',
      metadata: { packageRequestId: String(request._id) },
    }).catch(() => {});
  }
};

/**
 * Take a request. First to accept wins.
 *
 * One conditional update decides it: it only succeeds while nobody is assigned AND
 * this contractor still has a live offer, so two contractors tapping at the same
 * moment cannot both get it — the second finds it already taken.
 */
export const acceptOffer = async (contractorIdRaw, requestId) => {
  const contractorId = oid(contractorIdRaw);
  const now = new Date();
  const { amount: feeAmount } = await getAcceptanceFeeConfig();
  const won = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      assignedContractorId: null,
      offers: {
        $elemMatch: {
          contractorId,
          status: 'offered',
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        },
      },
    },
    {
      $set: {
        assignedContractorId: contractorId,
        assignedAt: now,
        assignedBy: 'contractor',
        'dispatch.state': 'accepted',
        'offers.$[mine].status': 'accepted',
        'offers.$[mine].respondedAt': now,
      },
    },
    { new: true, arrayFilters: [{ 'mine.contractorId': contractorId }] },
  ).lean();

  if (!won) {
    // Work out WHY, so the contractor is told something true instead of "failed".
    const request = await PackageRequest.findById(requestId).select('assignedContractorId offers').lean();
    const mine = request?.offers?.find((o) => String(o.contractorId) === String(contractorId));
    if (!request || !mine) throw new ValidationError('This request is not available to you');
    if (request.assignedContractorId) {
      throw new ValidationError('Another contractor has already taken this request');
    }
    if (mine.status === 'declined') throw new ValidationError('You have already declined this request');
    throw new ValidationError('This request has expired');
  }

  const byOffice = Boolean((won.offers || []).find((o) => String(o.contractorId) === String(contractorId))?.byOffice);
  if (byOffice) {
    won.assignedBy = 'admin';
    await PackageRequest.updateOne({ _id: requestId }, { $set: { assignedBy: 'admin' } });
  }

  // The others no longer need to see it as open — and should be told, so nobody keeps
  // tapping on an offer that is already gone.
  const losers = (won.offers || []).filter((o) => o.status === 'offered');
  await PackageRequest.updateOne(
    { _id: requestId },
    { $set: { 'offers.$[o].status': 'withdrawn', 'offers.$[o].respondedAt': now } },
    { arrayFilters: [{ 'o.status': 'offered' }] },
  );
  notifyOffersTaken(won, losers);

  // The minimum fee for taking a site visit — charged the moment the slot is
  // genuinely won, never before (a contractor who loses the race is never
  // charged). A contractor short on balance is not blocked: the wallet is
  // allowed to go negative here and nets out automatically the next time
  // they are paid out, so this can never brick a brand-new contractor who
  // has not earned anything yet.
  // No fee when the office chose them.
  if (feeAmount > 0 && !byOffice) {
    try {
      const { transaction } = await debitWallet({
        entityType: 'contractor',
        entityId: String(contractorId),
        amount: feeAmount,
        description: `Site visit acceptance fee — ${shortRef(requestId)}`,
        category: 'site_visit_acceptance_fee',
        module: 'construction',
        metadata: { packageRequestId: String(requestId) },
        allowNegative: true,
      });
      won.acceptanceFee = { amount: feeAmount, chargedAt: now, transactionId: transaction._id };
      await PackageRequest.updateOne({ _id: requestId }, { $set: { acceptanceFee: won.acceptanceFee } });

      // Best effort — the fee is already collected from the contractor either way.
      creditWallet({
        entityType: 'admin',
        entityId: 'platform',
        amount: feeAmount,
        description: `Site visit acceptance fee from contractor ${contractorId}`,
        category: 'site_visit_acceptance_fee',
        module: 'construction',
        metadata: { packageRequestId: String(requestId), contractorId: String(contractorId) },
      }).catch((err) => {
        logger.error(`[construction] admin credit for site visit fee failed (${requestId}): ${err.message}`);
      });
    } catch (err) {
      // Should be unreachable with allowNegative — this only fires for a real
      // infra failure. The assignment stands regardless: the customer is
      // already relying on this contractor, and an uncollected fee is far
      // less costly than an unassigned site visit.
      logger.error(`[construction] site visit acceptance fee failed for ${requestId}: ${err.message}`);
      alertOffice(won, 'Site visit fee not collected', `${err.message} — request ${shortRef(requestId)}.`);
    }
  }

  await audit('package_request.accepted', {
    entityId: requestId,
    after: { contractorId: String(contractorId), acceptanceFee: byOffice ? 0 : feeAmount || 0 },
    performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
  });

  // Tell the customer who is coming. Best effort.
  contractorName(contractorId)
    .then((name) => notify({
      ownerType: 'USER',
      ownerId: String(won.customerId),
      source: 'NEW_LEAD', // the same value the enquiry flow uses for "a contractor took it on"
      title: 'A contractor will visit your site',
      message: `${name || 'A contractor'} accepted your ${won.package?.name || 'package'} request in ${won.site?.city}.`,
      link: customerVisitLink(won, requestId),
      metadata: { packageRequestId: String(requestId) },
    }))
    .catch(() => {});

  return won;
};

/** Nobody took it: it is the office's to place (again). */
const backToOffice = async (request, what) => {
  await PackageRequest.updateOne(
    { _id: request._id, assignedContractorId: null },
    { $set: { 'dispatch.state': 'awaiting_admin' } },
  );
  const chosen = (request.offers || []).some((o) => o.byOffice);
  alertOffice(
    request,
    'Assign a contractor to this site visit',
    `${chosen ? 'The contractor you chose' : 'No contractor'} for ${request.package?.name || 'the package'} in ${request.site?.city} (${shortRef(request._id)}) ${chosen ? what : 'accepted it'}.`,
  );
  await tellCustomerWaiting(request);
};

/** Turn a request down. If that was the last open offer, it goes to the office. */
export const declineOffer = async (contractorIdRaw, requestId, { reason = 'other', note = '' } = {}) => {
  const contractorId = oid(contractorIdRaw);
  const now = new Date();
  const updated = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      assignedContractorId: null,
      offers: { $elemMatch: { contractorId, status: 'offered' } },
    },
    {
      $set: {
        'offers.$[mine].status': 'declined',
        'offers.$[mine].respondedAt': now,
        'offers.$[mine].declineReason': reason,
        'offers.$[mine].declineNote': note,
      },
    },
    { new: true, arrayFilters: [{ 'mine.contractorId': contractorId }] },
  ).lean();

  if (!updated) throw new ValidationError('This request is no longer open to you');

  const stillOpen = (updated.offers || []).some((o) => o.status === 'offered');
  if (!stillOpen) await moveOn(updated, 'rejected it');
  return { id: String(requestId) };
};

/**
 * Sweep: offers nobody answered in time are expired, and the request moves on to the
 * next batch. Run from the same 15-minute cron as the enquiry leads.
 */
export const expireStalePackageOffers = async () => {
  const now = new Date();
  const stale = await PackageRequest.find({
    assignedContractorId: null,
    'dispatch.state': 'sent',
    offers: { $elemMatch: { status: 'offered', expiresAt: { $ne: null, $lt: now } } },
  }).select('_id').lean();

  let expired = 0;
  for (const { _id } of stale) {
    const result = await PackageRequest.updateOne(
      { _id },
      { $set: { 'offers.$[o].status': 'expired', 'offers.$[o].respondedAt': now } },
      { arrayFilters: [{ 'o.status': 'offered', 'o.expiresAt': { $ne: null, $lt: now } }] },
    );
    expired += result.modifiedCount ? 1 : 0;

    const after = await PackageRequest.findById(_id).lean();
    const stillOpen = (after?.offers || []).some((o) => o.status === 'offered');
    if (after && !stillOpen) await moveOn(after, 'did not answer');
  }
  return { expired };
};

/**
 * Sweep: nudge contractors whose open offer is in the last quarter of its window.
 * Each offer is reminded once (`reminderSentAt`), and only while nobody has taken the
 * request. Run from the same 15-minute cron as the expiry sweep, before it.
 */
const REMINDER_FRACTION = 0.25;

export const remindExpiringPackageOffers = async () => {
  const now = new Date();
  const candidates = await PackageRequest.find({
    assignedContractorId: null,
    'dispatch.state': 'sent',
    offers: {
      $elemMatch: { status: 'offered', reminderSentAt: null, expiresAt: { $gt: now } },
    },
  }).select('package site offers').lean();

  let reminded = 0;
  for (const request of candidates) {
    const due = (request.offers || []).filter((o) => {
      if (o.status !== 'offered' || o.reminderSentAt || !o.expiresAt) return false;
      const expires = new Date(o.expiresAt).getTime();
      const window = expires - new Date(o.offeredAt || now).getTime();
      const left = expires - now.getTime();
      return left > 0 && left <= window * REMINDER_FRACTION;
    });
    if (!due.length) continue;

    // Claim first so an overlapping run cannot remind the same offer twice.
    const claim = await PackageRequest.updateOne(
      { _id: request._id, assignedContractorId: null },
      { $set: { 'offers.$[o].reminderSentAt': now } },
      { arrayFilters: [{ 'o.contractorId': { $in: due.map((o) => o.contractorId) }, 'o.status': 'offered', 'o.reminderSentAt': null }] },
    );
    if (!claim.modifiedCount) continue;

    for (const offer of due) {
      const minutes = Math.max(1, Math.round((new Date(offer.expiresAt) - now) / 60000));
      const left = minutes >= 60 ? `${Math.round(minutes / 60)}h` : `${minutes} min`;
      notify({
        ownerType: 'CONTRACTOR',
        ownerId: String(offer.contractorId),
        source: 'NEW_LEAD',
        title: 'Site visit request expiring — accept now',
        message: `${request.package?.name || 'Package'} in ${request.site?.city} lapses in about ${left}.`,
        link: `/contractor/package-requests/${request._id}`,
        metadata: { packageRequestId: String(request._id) },
      }).catch(() => {});
      reminded += 1;
    }
  }
  return { reminded };
};

// ---------- The office picks the contractor ----------

/**
 * Contractors the office can choose from: everyone who covers the place first (with why),
 * then the other approved, active contractors, so a request in an area nobody has listed
 * can still be given to someone.
 */
export const listAssignableContractors = async (requestId) => {
  const request = await PackageRequest.findById(requestId).select('site package offers').lean();
  if (!request) throw new ValidationError('Request not found');

  const nearby = await matchNearbyContractors(request);
  const nearbyIds = new Set(nearby.map((m) => String(m.contractor._id)));
  const offerStatus = new Map((request.offers || []).map((o) => [String(o.contractorId), o.status]));

  const others = await ContractorProfile
    .find({
      ...alive,
      status: 'approved',
      isActive: { $ne: false },
      _id: { $nin: [...nearbyIds] },
    })
    .select('businessName ownerName phone contractorCode serviceAreas rating baseLocation')
    .sort({ businessName: 1 })
    .limit(100)
    .lean();

  const pin = pinOfRequest(request);
  const distanceTo = (c) => (pin && c.baseLocation
    ? Math.round(distanceKm(pin.lat, pin.lng, c.baseLocation.lat, c.baseLocation.lng) * 10) / 10
    : null);

  const shape = (c, extra) => ({
    id: String(c._id),
    address: c.baseLocation?.address || '',
    hasBaseLocation: Boolean(c.baseLocation),
    distanceKm: distanceTo(c),
    businessName: c.businessName,
    ownerName: c.ownerName || '',
    phone: c.phone || '',
    contractorCode: c.contractorCode || '',
    serviceAreas: c.serviceAreas || [],
    rating: c.rating || 0,
    offerStatus: offerStatus.get(String(c._id)) || null,
    ...extra,
  });

  return [
    ...nearby.map((m) => shape(m.contractor, { nearby: true, reasons: m.reasons })),
    ...others.map((c) => shape(c, { nearby: false, reasons: [] })),
  ];
};

/**
 * The office puts a specific contractor on a paid request — the normal path for
 * commercial visits, and the fallback for a residential one nobody accepted.
 *
 * One conditional update decides it (nobody assigned yet, fee not unpaid/refunded), so
 * it cannot overwrite a contractor who accepted a moment earlier. The contractor gets an
 * accepted offer so the request appears in their list exactly like one they took
 * themselves; every other open offer is withdrawn.
 */
export const assignContractor = async (requestId, contractorIdRaw, reqUser = null) => {
  const contractorId = oid(contractorIdRaw);
  const contractor = await ContractorProfile
    .findOne({ _id: contractorId, ...alive })
    .select('businessName status isActive')
    .lean();
  if (!contractor || contractor.status !== 'approved' || contractor.isActive === false) {
    throw new ValidationError('Choose an approved, active contractor');
  }

  // The office picking someone SENDS them the request; it is theirs only once they accept.
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OFFER_SECONDS * 1000);
  sweepWhenOffersLapse();
  const claimed = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      assignedContractorId: null,
      'payment.status': { $in: ['paid', 'not_required'] },
      status: { $nin: ['awaiting_payment', 'lost'] },
    },
    { $set: { 'dispatch.state': 'sent', 'dispatch.lastDispatchedAt': now } },
    { new: true },
  ).lean();

  if (!claimed) {
    const existing = await PackageRequest.findById(requestId).select('assignedContractorId payment status').lean();
    if (!existing) throw new ValidationError('Request not found');
    if (existing.assignedContractorId) throw new ValidationError('A contractor has already taken this request');
    if (existing.payment?.status === 'refunded') throw new ValidationError('The visiting fee has been refunded');
    throw new ValidationError('This request has not been paid for, so it cannot be assigned yet');
  }

  // Nobody else may take it while the chosen contractor is deciding.
  const others = (claimed.offers || []).filter(
    (o) => o.status === 'offered' && String(o.contractorId) !== String(contractorId),
  );
  await PackageRequest.updateOne(
    { _id: requestId },
    { $set: { 'offers.$[o].status': 'withdrawn', 'offers.$[o].respondedAt': now } },
    { arrayFilters: [{ 'o.status': 'offered', 'o.contractorId': { $ne: oid(contractorId) } }] },
  );
  notifyOffersTaken(claimed, others);

  const offer = {
    status: 'offered',
    offeredAt: now,
    expiresAt,
    respondedAt: null,
    reminderSentAt: null,
    declineReason: '',
    byOffice: true,
    matchReasons: ['Chosen by the office'],
  };
  const updated = await PackageRequest.updateOne(
    { _id: requestId, 'offers.contractorId': contractorId },
    { $set: Object.fromEntries(Object.entries(offer).map(([k, v]) => [`offers.$[mine].${k}`, v])) },
    { arrayFilters: [{ 'mine.contractorId': oid(contractorId) }] },
  );
  if (!updated.matchedCount) {
    await PackageRequest.updateOne({ _id: requestId }, { $push: { offers: { contractorId, ...offer } } });
  }

  notify({
    ownerType: 'CONTRACTOR',
    ownerId: String(contractorId),
    source: 'NEW_LEAD',
    title: 'The office has sent you a site visit',
    message: `${claimed.package?.name || 'Package'} in ${claimed.site?.city} (${shortRef(requestId)}). Accept or reject it within ${OFFER_SECONDS} seconds.`,
    link: `/contractor/package-requests/${requestId}`,
    metadata: { packageRequestId: String(requestId) },
  }).catch(() => {});

  await audit('package_request.offered_by_office', {
    entityId: requestId,
    after: { contractorId: String(contractorId) },
    performedBy: reqUser ? extractPerformer(reqUser) : undefined,
  });
  return PackageRequest.findById(requestId).lean();
};

// ---------- What a contractor sees ----------

/**
 * A request as the CONTRACTOR sees it. The customer's contact details only appear once they have accepted.
 *
 * `prospectiveFee` is the current `settings.money.siteVisitAcceptanceFee` — what accepting would cost
 * right now — shown only while the offer is still open. Once assigned, the fee actually charged (if
 * any) is read back off the request itself, since settings may have changed since.
 */
/** Over: the office closed it, or gave the customer the visiting fee back before any work was won. */
const isCancelled = (request) => request.status === 'lost'
  || (request.payment?.status === 'refunded' && request.status !== 'won');

const toContractorView = (request, contractorId, now = new Date(), prospectiveFee = 0) => {
  const cancelled = isCancelled(request);
  const mine = (request.offers || []).find((o) => String(o.contractorId) === String(contractorId));
  const assignedToMe = String(request.assignedContractorId || '') === String(contractorId);
  const takenByOther = Boolean(request.assignedContractorId) && !assignedToMe;
  const open = !cancelled
    && !request.assignedContractorId
    && mine?.status === 'offered'
    && (!mine.expiresAt || new Date(mine.expiresAt) > now);

  return {
    id: String(request._id),
    reference: `#${String(request._id).slice(-6).toUpperCase()}`,
    package: {
      name: request.package?.name,
      segment: request.package?.segment,
      // AMC only: what the plan covers, so the contractor knows what to inspect.
      services: request.package?.services || [],
      durationMonths: request.package?.durationMonths ?? null,
    },
    site: {
      city: request.site?.city,
      area: request.site?.area || '',
      propertyType: request.site?.propertyType || '',
      areaPerFloor: request.site?.areaPerFloor,
      floors: request.site?.floors,
      totalBuiltUpArea: request.site?.totalBuiltUpArea,
    },
    estimatedCost: request.estimatedCost,
    visitingFee: request.visitingFee || 0,
    startWindow: request.startWindow,
    materialChoice: request.materialChoice || '',
    notes: request.notes || '',
    offeredAt: mine?.offeredAt || null,
    expiresAt: mine?.expiresAt || null,
    myStatus: mine?.status || null,
    canRespond: open,
    takenByOther,
    assignedToMe,
    cancelled,
    // What accepting costs from the wallet (open offer) or already cost (assigned) — 0/null otherwise.
    acceptanceFee: assignedToMe ? (request.acceptanceFee?.amount || 0) : (open ? (mine.byOffice ? 0 : prospectiveFee) : null),
    fromOffice: Boolean(mine?.byOffice),
    // Refunded once the customer accepts this request's contract — see `packageVisit.service.js#respond`.
    acceptanceFeeRefunded: assignedToMe ? Boolean(request.acceptanceFee?.refundedAt) : false,
    // Where the site visit has got to, so the list can show "On the way" / "Report sent".
    visitStage: assignedToMe && !cancelled ? (request.visit?.stage || 'assigned') : null,
    contractStatus: assignedToMe ? (request.contract?.status || 'none') : null,
    // The exact address and pin, private until they have committed to the visit.
    siteExact: assignedToMe && !cancelled
      ? {
        address: request.site?.address || '',
        landmark: request.site?.landmark || '',
        pincode: request.site?.pincode || '',
        lat: request.site?.location?.coordinates?.[1] ?? null,
        lng: request.site?.location?.coordinates?.[0] ?? null,
      }
      : null,
    // Private until they have committed to the visit.
    customer: assignedToMe && !cancelled ? { name: request.contact?.name, phone: request.contact?.phone } : null,
  };
};

export const listContractorPackageRequests = async (contractorId, query = {}) => {
  const { page, limit, skip } = buildPaginationOptions(query);
  const filter = { 'offers.contractorId': contractorId };

  const [docs, total, { amount: prospectiveFee }] = await Promise.all([
    PackageRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    PackageRequest.countDocuments(filter),
    getAcceptanceFeeConfig(),
  ]);
  const now = new Date();
  return buildPaginatedResult({
    docs: docs.map((doc) => toContractorView(doc, contractorId, now, prospectiveFee)),
    total,
    page,
    limit,
  });
};

export { toContractorView, isCancelled };
