import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { StageSubmission } from '../models/stageSubmission.model.js';
import { DailyUpdate } from '../models/dailyUpdate.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { logger } from '../../../utils/logger.js';
import { getSettings } from './settings.service.js';
import { tellCustomer } from './notify.service.js';
import { indiaNow } from './dailyUpdate.service.js';

/**
 * "What happened on my project this week": one message a week instead of the customer having
 * to piece it together from single alerts. The app screen is built from the same function, so
 * the two can never disagree. AMC has its own visit schedule and is left out.
 */
const alive = { isDeleted: { $ne: true } };
const DAY = 86400000;
const DONE = ['approved', 'payment_released'];
const PHOTO_LIMIT = 6;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const within = (date, since) => Boolean(date) && new Date(date) >= since;

const buildSummary = async (project) => {
  const since = new Date(Date.now() - 7 * DAY);
  const [stages, submissions, daily] = await Promise.all([
    ProjectStage.find({ projectId: project._id }).sort({ sequence: 1 })
      .select('name amount status progressPercent targetDate submittedAt approvedAt releasedAt').lean(),
    StageSubmission.find({ projectId: project._id, createdAt: { $gte: since } })
      .sort({ createdAt: -1 }).select('stageId photos').lean(),
    DailyUpdate.find({ projectId: project._id, day: { $gt: indiaNow(since).day }, visibleToCustomer: true, noWork: false })
      .sort({ day: -1 }).select('stageId photos').lean(),
  ]);

  // Weighted by value: a large stage moves the project further than a small one.
  const total = stages.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const earned = stages.reduce((sum, s) => sum
    + (Number(s.amount) || 0) * (DONE.includes(s.status) ? 100 : Number(s.progressPercent) || 0) / 100, 0);

  const submitted = new Set([...submissions, ...daily].map((s) => String(s.stageId)));
  const worked = stages.filter((s) => submitted.has(String(s._id))
    || within(s.approvedAt, since) || within(s.releasedAt, since));
  // A daily photo reused in the submission is counted once.
  const photos = [...new Map([
    ...submissions.flatMap((s) => s.photos || []),
    ...daily.flatMap((d) => d.photos.map((url) => ({ url, caption: '' }))),
  ].reverse().map((p) => [p.url, p])).values()].reverse();
  const open = stages.filter((s) => !DONE.includes(s.status));
  const next = open[0] || null;

  return {
    from: since,
    to: new Date(),
    percentComplete: total > 0 ? Math.round((earned / total) * 100) : 0,
    stagesThisWeek: worked.map((s) => ({ name: s.name, status: s.status, progressPercent: s.progressPercent })),
    photoCount: photos.length,
    photos: photos.slice(0, PHOTO_LIMIT).map((p) => ({ url: p.url, caption: p.caption || '' })),
    awaitingYou: stages.filter((s) => s.status === 'submitted_for_approval').map((s) => s.name),
    nextStage: next ? { name: next.name, targetDate: next.targetDate || null } : null,
    delayed: open
      .filter((s) => s.targetDate && new Date(s.targetDate) < new Date())
      .map((s) => ({ name: s.name, targetDate: s.targetDate })),
    money: {
      paidIn: round2(project.fundedAmount),
      held: round2(project.fundedAmount - project.releasedAmount - project.refundedAmount),
      released: round2(project.releasedAmount),
      refunded: round2(project.refundedAmount),
      balance: Math.max(0, round2(project.agreedValue - project.fundedAmount)),
    },
  };
};

export const getWeeklySummary = async (customerId, projectId) => {
  const project = await ConstructionProject.findOne({ _id: projectId, customerId, ...alive }).lean();
  if (!project) throw new ValidationError('Project not found');
  return buildSummary(project);
};

const digestText = (project, summary) => {
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  return [
    `${project.projectNumber} is ${summary.percentComplete}% complete.`,
    summary.stagesThisWeek.length
      ? `This week: ${summary.stagesThisWeek.map((s) => s.name).join(', ')}.`
      : 'No stage updates this week.',
    summary.photoCount ? `${summary.photoCount} new photo${summary.photoCount === 1 ? '' : 's'}.` : '',
    `${inr(summary.money.held)} held, ${inr(summary.money.released)} released.`,
    summary.awaitingYou.length ? `Waiting for your approval: ${summary.awaitingYou.join(', ')}.` : '',
    summary.delayed.length ? `Running late: ${summary.delayed.map((s) => s.name).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
};

export const sendWeeklySummaries = async () => {
  const settings = await getSettings();
  if (settings.notifications?.weeklyDigestEnabled === false) return { sent: 0 };

  // Six days, not seven, so last Monday's send never blocks this one.
  const due = { $or: [{ weeklyDigestSentAt: null }, { weeklyDigestSentAt: { $lt: new Date(Date.now() - 6 * DAY) } }] };
  const projects = await ConstructionProject.find({ ...alive, status: 'active', segment: { $ne: 'amc' }, ...due }).lean();

  let sent = 0;
  for (const project of projects) {
    try {
      const summary = await buildSummary(project);
      // Claimed before sending, so a second server running the same cron sends nothing.
      const claim = await ConstructionProject.updateOne(
        { _id: project._id, ...due },
        { $set: { weeklyDigestSentAt: new Date() } },
      );
      if (!claim.modifiedCount) continue;
      await tellCustomer(project, { title: 'Your weekly project update', message: digestText(project, summary) });
      sent += 1;
    } catch (error) {
      logger.warn(`[construction] weekly update failed for ${project.projectNumber}: ${error.message}`);
    }
  }
  return { sent };
};
