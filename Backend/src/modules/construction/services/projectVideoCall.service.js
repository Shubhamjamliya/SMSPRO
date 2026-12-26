import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { logger } from '../../../utils/logger.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { ConstructionVideoCall } from '../models/videoCall.model.js';
import { customerProjectBase } from '../utils/packageLinks.js';
import { indiaNow } from './dailyUpdate.service.js';
import { contractorName, notify } from './notify.service.js';
import { getSettings } from './settings.service.js';
import {
  callView, getIncoming, isConfigured, joinInfo, releaseLock, resolveSupport, settleCall, settleRequest,
} from './videoCall.service.js';

/**
 * Video calls on a running project, started by the customer or the contractor.
 *
 * Built on the site-visit calls: the booking behind the project still holds the one-call-at-a-time
 * lock and the count of missed calls, so the office is told after two in a row exactly as before.
 */
/** Longer than on a visit: the other person may have to open the app from the notification first. */
export const PROJECT_RING_SECONDS = 60;
const LIVE = ['ringing', 'accepted'];
const alive = { isDeleted: { $ne: true } };

const ownProject = async ({ who, id }, projectId) => {
  const project = await ConstructionProject.findOne({ _id: projectId, [`${who}Id`]: id, ...alive }).lean();
  if (!project) throw new ValidationError('Project not found');
  return project;
};

const isOn = (settings, project) => isConfigured() && (settings.videoCalls?.segments || []).includes(project.segment);

const clock = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`;

/** Why a call cannot be started right now, in words for the caller. Empty = it can. */
const whyNot = (settings, project, now = new Date()) => {
  if (!isOn(settings, project)) return 'Video calls are not available for this project';
  if (project.status !== 'active') return 'Video calls are available while work is under way';
  const { fromHour, toHour } = settings.videoCalls;
  const { hour } = indiaNow(now);
  if (hour < fromHour || hour >= toHour) return `Video calls are open from ${clock(fromHour)} to ${clock(toHour)}`;
  return '';
};

const historyOf = async (projectId) => {
  const calls = await ConstructionVideoCall.find({ projectId, status: { $nin: LIVE } }).sort({ createdAt: -1 }).limit(20).lean();
  const stages = await ProjectStage.find({ _id: { $in: calls.map((c) => c.stageId).filter(Boolean) } }).select('name').lean();
  const names = new Map(stages.map((s) => [String(s._id), s.name]));
  return calls.map((c) => ({
    id: String(c._id),
    startedBy: c.startedBy,
    status: c.status,
    stageName: names.get(String(c.stageId)) || '',
    at: c.createdAt,
    minutes: c.answeredAt && c.endedAt ? Math.max(1, Math.round((new Date(c.endedAt) - new Date(c.answeredAt)) / 60000)) : 0,
  }));
};

export const getState = async (actor, projectId, now = new Date()) => {
  const project = await ownProject(actor, projectId);
  await settleRequest(project.packageRequestId);
  const [settings, request, history] = await Promise.all([
    getSettings(),
    PackageRequest.findById(project.packageRequestId).select('videoSupport').lean(),
    historyOf(project._id),
  ]);
  const enabled = isOn(settings, project);
  const escalated = actor.who === 'customer' && Boolean(request?.videoSupport?.escalatedAt);
  const reason = whyNot(settings, project, now);
  const live = request?.videoSupport?.activeCallId
    ? await ConstructionVideoCall.findOne({ _id: request.videoSupport.activeCallId, projectId: project._id, status: { $in: LIVE } }).lean()
    : null;
  return {
    enabled,
    canCall: !reason && !escalated,
    reason: enabled ? reason : '',
    escalated: enabled && escalated,
    // One still ringing for me is offered by the incoming-call screen, not as a call to return to.
    activeCallId: live && (live.status === 'accepted' || live.startedBy === actor.who) ? String(live._id) : null,
    history,
  };
};

export const startProjectCall = async (actor, projectId, { stageId = null } = {}, now = new Date()) => {
  const project = await ownProject(actor, projectId);
  const settings = await getSettings();
  const reason = whyNot(settings, project, now);
  if (reason) throw new ValidationError(reason);
  const { customerId, contractorId, packageRequestId: requestId } = project;
  const stage = stageId ? await ProjectStage.findOne({ _id: stageId, projectId: project._id }).select('name').lean() : null;
  if (stageId && !stage) throw new ValidationError('Stage not found');

  // Someone already talking on another job cannot hear this one ring; that is not a missed call.
  const others = await ConstructionVideoCall.find({ status: { $in: LIVE }, $or: [{ customerId }, { contractorId }] }).select('_id').lean();
  await Promise.all(others.map((c) => settleCall(c._id)));
  if (others.length && await ConstructionVideoCall.exists({ _id: { $in: others.map((c) => c._id) }, status: { $in: LIVE } })) {
    throw new ValidationError('One of you is already on a video call. Try again in a few minutes.');
  }

  const callId = new mongoose.Types.ObjectId();
  const locked = await PackageRequest.findOneAndUpdate(
    {
      _id: requestId,
      'videoSupport.activeCallId': null,
      ...(actor.who === 'customer' ? { 'videoSupport.escalatedAt': null } : {}),
    },
    { $set: { 'videoSupport.activeCallId': callId } },
    { new: true },
  ).select('contact').lean();
  if (!locked) {
    const request = await PackageRequest.findById(requestId).select('videoSupport').lean();
    throw new ValidationError(actor.who === 'customer' && request?.videoSupport?.escalatedAt
      ? 'Our support team will reach you soon.'
      : 'A video call is already in progress for this project');
  }

  let call;
  try {
    call = await ConstructionVideoCall.create({
      _id: callId,
      requestId,
      projectId: project._id,
      stageId: stage?._id || null,
      startedBy: actor.who,
      customerId,
      contractorId,
      maxMinutes: settings.videoCalls.maxMinutes,
      channel: `pj_${project._id}_${callId}`,
      ringExpiresAt: new Date(Date.now() + PROJECT_RING_SECONDS * 1000),
    });
  } catch (error) {
    await releaseLock(requestId, callId);
    throw error;
  }

  // Settle it even if nobody is polling any more. Must never keep the server from stopping.
  setTimeout(
    () => settleCall(callId).catch((e) => logger.warn(`[construction] video settle failed: ${e.message}`)),
    (PROJECT_RING_SECONDS + 1) * 1000,
  ).unref();

  const toContractor = actor.who === 'customer';
  notify({
    ownerType: toContractor ? 'CONTRACTOR' : 'USER',
    ownerId: String(toContractor ? contractorId : customerId),
    source: 'PROJECT_STATUS',
    title: toContractor ? 'Video call from your customer' : 'Video call from your contractor',
    message: `${toContractor ? (locked.contact?.name || 'The customer') : await contractorName(contractorId)} is calling you on video`
      + `${stage ? ` about ${stage.name}` : ''} (${project.projectNumber}). Open the app to answer.`,
    link: toContractor ? `/contractor/projects/${project._id}` : customerProjectBase(project),
    metadata: { projectId: String(project._id), videoCallId: String(callId) },
  }).catch(() => {});

  return { call: callView(call) };
};

export const getProjectCall = async ({ who, id }, projectId, callId) => {
  await settleCall(callId);
  const call = await ConstructionVideoCall.findOne({ _id: callId, projectId, [`${who}Id`]: id }).lean();
  if (!call) throw new ValidationError('Call not found');
  const request = await PackageRequest.findById(call.requestId).select('videoSupport').lean();
  return {
    call: callView(call),
    // Nobody gets into the room before it is answered.
    join: call.status === 'accepted' ? joinInfo(call, who) : null,
    escalated: who === 'customer' && Boolean(request?.videoSupport?.escalatedAt),
  };
};

/** Hanging up while it still rings is a cancel, and counts against nobody. */
export const endProjectCall = async (actor, projectId, callId) => {
  const call = await ConstructionVideoCall.findOneAndUpdate(
    { _id: callId, projectId, [`${actor.who}Id`]: actor.id, status: { $in: LIVE } },
    [{ $set: { status: { $cond: [{ $eq: ['$status', 'ringing'] }, 'cancelled', 'ended'] }, endedAt: new Date() } }],
    { new: true },
  ).lean();
  if (call) await releaseLock(call.requestId, call._id);
  return getProjectCall(actor, projectId, callId);
};

/** `mayRing` false tells the app to stop asking: this customer has no project a contractor could call from. */
export const incomingForCustomer = async (customerId) => {
  const segments = (await getSettings()).videoCalls?.segments || [];
  const mayRing = isConfigured() && segments.length > 0
    && Boolean(await ConstructionProject.exists({ customerId, status: 'active', segment: { $in: segments }, ...alive }));
  return { mayRing, call: mayRing ? (await getIncoming('customer', customerId)).call : null };
};

// ---------- Office ----------

export const getForOffice = async (projectId) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive }).select('packageRequestId').lean();
  if (!project) throw new ValidationError('Project not found');
  await settleRequest(project.packageRequestId);
  const [request, history] = await Promise.all([
    PackageRequest.findById(project.packageRequestId).select('videoSupport').lean(),
    historyOf(project._id),
  ]);
  return { escalated: Boolean(request?.videoSupport?.escalatedAt), history };
};

export const resolveForProject = async (projectId) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive }).select('packageRequestId').lean();
  if (!project) throw new ValidationError('Project not found');
  await resolveSupport(project.packageRequestId);
  return getForOffice(projectId);
};
