import mongoose from 'mongoose';
import agora from 'agora-token';
import { config } from '../../../config/env.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { logger } from '../../../utils/logger.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { ConstructionVideoCall } from '../models/videoCall.model.js';
import { contractorName, notify, notifyAdmins } from './notify.service.js';
import { isCancelled } from './packageDispatch.service.js';
import { adminRequestsLink, customerProjectLink, customerVisitLink } from '../utils/packageLinks.js';

const { RtcTokenBuilder, RtcRole } = agora;

/**
 * Customer -> contractor video call, while the contractor is visiting the customer's site.
 *
 * The customer rings; the contractor has RING_SECONDS to accept. A call the contractor
 * declines, or lets ring out, is a miss. TWO misses on one booking and the office is told, and
 * the customer is shown that the support team will reach them. The office clears it from the
 * admin panel once they have called, which also resets the count.
 *
 * Every state change is one conditional update keyed on the state it expects, so a double
 * tap, the timer and a poll cannot all count the same miss. `videoSupport.activeCallId` on the
 * request is the lock that allows only one live call per booking.
 */
export const RING_SECONDS = 30;
export const MAX_MISSES = 2;
/** A call nobody hung up on (closed tab, dead phone) must not block the booking forever. */
const MAX_CALL_MINUTES = 90;
/** Agora needs a numeric uid per person in a channel. */
const UID = { customer: 1, contractor: 2 };
const CALL_STAGES = ['on_the_way', 'arrived'];

const reference = (id) => `#${String(id).slice(-6).toUpperCase()}`;

export const isConfigured = () => Boolean(config.agoraAppId && config.agoraAppCertificate);

const minutesAllowed = (call) => call.maxMinutes || MAX_CALL_MINUTES;

export const joinInfo = (call, who) => {
  const uid = UID[who];
  // The pass runs out just after the call must end, so the limit holds even if an app ignores it.
  const from = call.answeredAt ? new Date(call.answeredAt).getTime() : Date.now() + RING_SECONDS * 2000;
  const expires = Math.floor(from / 1000) + minutesAllowed(call) * 60 + 60;
  return {
    appId: config.agoraAppId,
    channel: call.channel,
    uid,
    token: RtcTokenBuilder.buildTokenWithUid(
      config.agoraAppId,
      config.agoraAppCertificate,
      call.channel,
      uid,
      RtcRole.PUBLISHER,
      expires,
      expires,
    ),
  };
};

export const callView = (call) => ({
  id: String(call._id),
  status: call.status,
  endsAt: call.answeredAt ? new Date(new Date(call.answeredAt).getTime() + minutesAllowed(call) * 60000) : null,
  ringExpiresAt: call.ringExpiresAt,
  secondsLeft: call.status === 'ringing'
    ? Math.max(0, Math.ceil((new Date(call.ringExpiresAt) - Date.now()) / 1000))
    : 0,
});

// ---------- Settling: turn a call nobody answered into a miss, exactly once ----------

export const releaseLock = (requestId, callId) => PackageRequest.updateOne(
  { _id: requestId, 'videoSupport.activeCallId': callId },
  { $set: { 'videoSupport.activeCallId': null } },
);

/** One more miss on the booking; the second one tells the office. */
const countMiss = async (call) => {
  // The customer not picking up is nobody's fault, and nothing the office has to act on.
  if (call.startedBy === 'contractor') {
    await releaseLock(call.requestId, call._id);
    return;
  }
  const request = await PackageRequest.findOneAndUpdate(
    { _id: call.requestId },
    { $inc: { 'videoSupport.missedCount': 1 }, $set: { 'videoSupport.activeCallId': null } },
    { new: true },
  ).select('customerId videoSupport package contact').lean();
  if (!request || (request.videoSupport?.missedCount || 0) < MAX_MISSES) return;

  // Only the call that crosses the line raises the alarm — never twice for one stretch of misses.
  const escalated = await PackageRequest.findOneAndUpdate(
    { _id: call.requestId, 'videoSupport.escalatedAt': null },
    { $set: { 'videoSupport.escalatedAt': new Date(), 'videoSupport.resolvedAt': null } },
    { new: true },
  ).select('_id').lean();
  if (!escalated) return;

  const ref = reference(call.requestId);
  const job = call.projectId ? 'their project' : 'a site visit';
  notifyAdmins({
    source: 'NEW_LEAD',
    title: 'Customer could not reach their contractor on video',
    message: `${request.contact?.name || 'A customer'} tried to video call the contractor on ${request.package?.name || job} (${ref}) ${MAX_MISSES} times with no answer. Please call them.`,
    link: call.projectId ? `/admin/construction/projects/${call.projectId}` : adminRequestsLink(request),
    metadata: { packageRequestId: String(call.requestId), videoSupport: 'escalated' },
  }).catch(() => {});
  notify({
    ownerType: 'USER',
    ownerId: String(request.customerId),
    source: 'NEW_LEAD',
    title: 'Our support team will reach you soon',
    message: 'Your contractor could not take the video call. Our support team has been told and will contact you shortly.',
    link: call.projectId ? customerProjectLink(request, call.projectId) : customerVisitLink(request, call.requestId),
    metadata: { packageRequestId: String(call.requestId) },
  }).catch(() => {});
  logger.info(`[construction] video support escalated for ${call.requestId}`);
};

/** Ringing past its time -> missed. Answered long ago and never ended -> ended. Safe to call any time. */
export const settleCall = async (callId) => {
  const now = new Date();
  const missed = await ConstructionVideoCall.findOneAndUpdate(
    { _id: callId, status: 'ringing', ringExpiresAt: { $lte: now } },
    { $set: { status: 'missed', endedAt: now } },
    { new: true },
  ).lean();
  if (missed) {
    await countMiss(missed);
    return;
  }
  const open = await ConstructionVideoCall.findOne({ _id: callId, status: 'accepted' }).lean();
  if (!open) return;
  const { endsAt } = callView(open);
  if (endsAt > now) return;
  // It ended when its time was up, not when somebody next looked.
  const stale = await ConstructionVideoCall.findOneAndUpdate(
    { _id: callId, status: 'accepted' },
    { $set: { status: 'ended', endedAt: endsAt } },
    { new: true },
  ).lean();
  if (stale) await releaseLock(stale.requestId, stale._id);
};

export const settleRequest = async (requestId) => {
  const request = await PackageRequest.findById(requestId).select('videoSupport.activeCallId').lean();
  if (request?.videoSupport?.activeCallId) await settleCall(request.videoSupport.activeCallId);
};

// ---------- What the customer's page needs to know ----------

/** Part of the customer's booking view: may they call, and is the support-team message showing. */
export const customerVideoView = (doc, stage) => {
  const escalated = Boolean(doc.videoSupport?.escalatedAt);
  return {
    enabled: isConfigured(),
    canCall: isConfigured()
      && doc.package?.segment !== 'amc'
      && CALL_STAGES.includes(stage)
      && !isCancelled(doc)
      && !escalated,
    escalated,
    activeCallId: doc.videoSupport?.activeCallId ? String(doc.videoSupport.activeCallId) : null,
  };
};

// ---------- Customer ----------

const ownRequest = async (customerId, requestId) => {
  const request = await PackageRequest.findOne({ _id: requestId, customerId }).lean();
  if (!request) throw new ValidationError('Request not found');
  return request;
};

export const startCall = async (customerId, requestId) => {
  if (!isConfigured()) throw new ValidationError('Video calling is not set up yet. Please call your contractor instead.');
  await settleRequest(requestId);
  const request = await ownRequest(customerId, requestId);

  if (request.package?.segment === 'amc') throw new ValidationError('Video calls are available for construction site visits');
  if (isCancelled(request)) throw new ValidationError('This booking has been cancelled');
  if (request.videoSupport?.escalatedAt) {
    throw new ValidationError('Our support team will reach you soon.');
  }
  if (!request.assignedContractorId || !CALL_STAGES.includes(request.visit?.stage || 'assigned')) {
    throw new ValidationError('You can start a video call once your contractor is on the way');
  }

  // The lock: only one live call per booking, however many taps or devices.
  const callId = new mongoose.Types.ObjectId();
  const locked = await PackageRequest.findOneAndUpdate(
    { _id: requestId, customerId, 'videoSupport.activeCallId': null },
    { $set: { 'videoSupport.activeCallId': callId } },
    { new: true },
  ).select('_id').lean();
  if (!locked) throw new ValidationError('A video call is already in progress for this booking');

  let call;
  try {
    call = await ConstructionVideoCall.create({
      _id: callId,
      requestId,
      customerId,
      contractorId: request.assignedContractorId,
      channel: `sv_${requestId}_${callId}`,
      ringExpiresAt: new Date(Date.now() + RING_SECONDS * 1000),
    });
  } catch (error) {
    await releaseLock(requestId, callId);
    throw error;
  }

  // Count the miss even if nobody is polling any more (customer closed the page).
  setTimeout(() => settleCall(callId).catch((e) => logger.warn(`[construction] video settle failed: ${e.message}`)), (RING_SECONDS + 1) * 1000);

  notify({
    ownerType: 'CONTRACTOR',
    ownerId: String(request.assignedContractorId),
    source: 'NEW_LEAD',
    title: 'Video call from your customer',
    message: `${request.contact?.name || 'The customer'} is calling you on video for ${reference(requestId)}. Open the app to answer.`,
    link: `/contractor/package-requests/${requestId}`,
    metadata: { packageRequestId: String(requestId), videoCallId: String(callId) },
  }).catch(() => {});

  return { call: callView(call), join: joinInfo(call, 'customer') };
};

/** The customer's poll while ringing, and how a reloaded page rejoins a live call. */
export const getCallForCustomer = async (customerId, requestId, callId) => {
  await settleCall(callId);
  const call = await ConstructionVideoCall.findOne({ _id: callId, requestId, customerId, projectId: null }).lean();
  if (!call) throw new ValidationError('Call not found');
  const live = ['ringing', 'accepted'].includes(call.status);
  const request = await PackageRequest.findById(requestId).select('videoSupport package visit status payment').lean();
  return {
    call: callView(call),
    join: live ? joinInfo(call, 'customer') : null,
    escalated: Boolean(request?.videoSupport?.escalatedAt),
  };
};

/** The customer hangs up: before an answer it is a cancel (no strike), after one it is the end of the call. */
export const endCallByCustomer = async (customerId, requestId, callId) => {
  const now = new Date();
  const call = await ConstructionVideoCall.findOneAndUpdate(
    { _id: callId, requestId, customerId, status: { $in: ['ringing', 'accepted'] } },
    [{ $set: { status: { $cond: [{ $eq: ['$status', 'ringing'] }, 'cancelled', 'ended'] }, endedAt: now } }],
    { new: true },
  ).lean();
  if (call) await releaseLock(requestId, call._id);
  return getCallForCustomer(customerId, requestId, callId);
};

// ---------- Contractor ----------

const customerFirstName = (request) => String(request?.contact?.name || 'Customer').trim().split(/\s+/)[0];

/** What each side is matched on, and whose calls ring for them. */
const RINGS_FOR = {
  contractor: (id) => ({ contractorId: id, startedBy: { $ne: 'contractor' } }),
  customer: (id) => ({ customerId: id, startedBy: 'contractor' }),
};

/** The call ringing for this person right now, if any. */
export const getIncoming = async (who, id) => {
  const mine = { ...RINGS_FOR[who](id), status: 'ringing' };
  const ringing = await ConstructionVideoCall.find(mine).select('_id').lean();
  if (!ringing.length) return { call: null };
  await Promise.all(ringing.map((c) => settleCall(c._id)));
  const call = await ConstructionVideoCall.findOne({ ...mine, ringExpiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 }).lean();
  if (!call) return { call: null };
  const [request, contractor, stage] = await Promise.all([
    PackageRequest.findById(call.requestId).select('contact.name package.name').lean(),
    who === 'customer' ? contractorName(call.contractorId) : null,
    call.stageId ? ProjectStage.findById(call.stageId).select('name').lean() : null,
  ]);
  return {
    call: {
      ...callView(call),
      requestId: String(call.requestId),
      reference: reference(call.requestId),
      packageName: request?.package?.name || '',
      stageName: stage?.name || '',
      callerName: who === 'customer' ? contractor : customerFirstName(request),
      customerName: customerFirstName(request),
    },
  };
};

export const answerCall = async (who, id, callId) => {
  const now = new Date();
  const call = await ConstructionVideoCall.findOneAndUpdate(
    { ...RINGS_FOR[who](id), _id: callId, status: 'ringing', ringExpiresAt: { $gt: now } },
    { $set: { status: 'accepted', answeredAt: now } },
    { new: true },
  ).lean();
  if (!call) {
    await settleCall(callId);
    throw new ValidationError('This call has ended or was already answered');
  }
  // A project runs for months: only misses in a row should bring in the office.
  if (call.projectId) await PackageRequest.updateOne({ _id: call.requestId }, { $set: { 'videoSupport.missedCount': 0 } });
  return { call: callView(call), join: joinInfo(call, who) };
};

export const refuseCall = async (who, id, callId) => {
  const call = await ConstructionVideoCall.findOneAndUpdate(
    { ...RINGS_FOR[who](id), _id: callId, status: 'ringing' },
    { $set: { status: 'declined', endedAt: new Date() } },
    { new: true },
  ).lean();
  if (call) await countMiss(call);
  return { ok: true };
};

/** Either side hangs up a call that was answered. */
export const finishCall = async (who, id, callId) => {
  const call = await ConstructionVideoCall.findOneAndUpdate(
    { [`${who}Id`]: id, _id: callId, status: 'accepted' },
    { $set: { status: 'ended', endedAt: new Date() } },
    { new: true },
  ).lean();
  if (call) await releaseLock(call.requestId, call._id);
  return { ok: true };
};

// ---------- Office ----------

/** The office has called the customer back: the "support team will reach you" notice goes, and the count restarts. */
export const resolveSupport = async (requestId) => {
  const updated = await PackageRequest.findOneAndUpdate(
    { _id: requestId, 'videoSupport.escalatedAt': { $ne: null } },
    {
      $set: {
        'videoSupport.escalatedAt': null,
        'videoSupport.missedCount': 0,
        'videoSupport.resolvedAt': new Date(),
      },
    },
    { new: true },
  ).lean();
  if (!updated) throw new ValidationError('Nothing is waiting for a call on this request');
  return updated;
};
