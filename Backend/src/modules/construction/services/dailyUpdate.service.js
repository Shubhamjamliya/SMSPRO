import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { logger } from '../../../utils/logger.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { DailyUpdate } from '../models/dailyUpdate.model.js';
import { getSettings } from './settings.service.js';
import { notify, notifyAdmins, tellCustomer } from './notify.service.js';

const alive = { isDeleted: { $ne: true } };
const DONE = ['approved', 'payment_released'];
/** Stages the contractor is expected to be working on. One waiting for approval or frozen is not. */
const WORKABLE = ['pending', 'in_progress', 'rejected'];

/** Today in India: { day: 'YYYY-MM-DD', hour: 0-23, weekday: 0 (Sunday) - 6 }. */
export const indiaNow = (at = new Date()) => {
  const local = new Date(at.getTime() + 330 * 60000); // India is UTC+5:30 all year
  return { day: local.toISOString().slice(0, 10), hour: local.getUTCHours(), weekday: local.getUTCDay() };
};

export const isDailyOn = (settings, segment) => (settings.dailyUpdates?.segments || []).includes(segment);

const configFor = (settings, project) => {
  const own = settings.dailyUpdates;
  return {
    enabled: isDailyOn(settings, project.segment),
    minPhotos: own.minPhotos,
    problemReasons: own.problemReasons,
    officeChecksFirst: own.officeChecksFirst,
    today: indiaNow().day,
  };
};

const forCustomer = ({ problem, visibleToCustomer, contractorId, ...rest }) => rest;

/** At most one message a day for the whole project, however often the update is changed. */
const tellCustomerOnce = async (project, update, stageName) => {
  const claim = await ConstructionProject.updateOne(
    { _id: project._id, dailyUpdateToldDay: { $ne: update.day } },
    { $set: { dailyUpdateToldDay: update.day } },
  );
  if (!claim.modifiedCount) return;
  const count = update.photos.length;
  await tellCustomer(project, {
    title: "Today's update from your site",
    message: update.noWork
      ? `No work today on ${project.projectNumber}.${update.note ? ` ${update.note.slice(0, 140)}` : ''}`
      : `${stageName}: ${update.progressPercent}% done${count ? `, ${count} photo${count === 1 ? '' : 's'}` : ''}.`
        + `${update.note ? ` ${update.note.slice(0, 140)}` : ''}`,
    metadata: { stageId: String(update.stageId) },
  });
};

/**
 * Save the contractor's record for today. Called while saving progress on a stage, which has already
 * checked that the stage is theirs and the project is live. `check` runs first and only refuses.
 */
export const checkDaily = async (project, data) => {
  const settings = await getSettings();
  const config = configFor(settings, project);
  if (config.enabled && !data.noWork && data.photos.length < config.minPhotos) {
    throw new ValidationError(
      `Add at least ${config.minPhotos} photo${config.minPhotos === 1 ? '' : 's'} of today's work, or choose "No work today"`,
    );
  }
  return config;
};

export const saveDaily = async (project, stage, data, config) => {
  const { day } = indiaNow();
  // Switched off, "Save progress" is still just a percentage and a note.
  const full = config.enabled;
  // Switched off, a change of percentage alone leaves nothing worth a row, but it must be able to clear today's note.
  const key = { stageId: stage._id, contractorId: stage.contractorId, day };
  const before = await DailyUpdate.findOne(key).lean();
  if (!full && !data.notes && !before) return null;

  const values = {
    progressPercent: stage.progressPercent,
    note: data.notes,
    ...(full ? {
      photos: data.noWork ? [] : data.photos,
      workers: data.noWork ? 0 : data.workers,
      noWork: data.noWork,
      problem: data.problem,
      // Changed after the office looked at it: it needs another look.
      visibleToCustomer: !config.officeChecksFirst,
    } : {}),
  };
  const write = () => DailyUpdate.findOneAndUpdate(
    key,
    { $set: values, $setOnInsert: { projectId: project._id } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  // A double tap makes two requests race to create the day; the second then finds it and updates.
  const update = await write().catch((error) => {
    if (error?.code === 11000) return write();
    throw error;
  });

  if (full) {
    if (update.visibleToCustomer) await tellCustomerOnce(project, update, stage.name);
    if (update.problem && update.problem !== before?.problem) {
      await notifyAdmins({
        source: 'PROJECT_STATUS',
        title: `Problem on site: ${project.projectNumber}`,
        message: update.problem.slice(0, 200),
        link: '/admin/construction/daily-updates',
        metadata: { projectId: String(project._id) },
      });
    }
  }
  return update;
};

const PAGE = 14;

/** Newest first, a page at a time. `before` is the last day already shown. */
const listFor = async (project, { stageId, before, customer = false } = {}) => {
  const filter = { projectId: project._id };
  if (customer) filter.visibleToCustomer = true;
  if (stageId) filter.stageId = stageId;
  if (/^\d{4}-\d{2}-\d{2}$/.test(before || '')) filter.day = { $lt: before };
  // Whole days only: a day with two stages must not be cut in half by the page.
  const days = (await DailyUpdate.distinct('day', filter)).sort().reverse();
  const shown = days.slice(0, PAGE);
  const [rows, stages] = await Promise.all([
    DailyUpdate.find({ ...filter, day: { $in: shown } }).sort({ day: -1, updatedAt: -1 }).lean(),
    ProjectStage.find({ projectId: project._id }).select('name').lean(),
  ]);
  const names = new Map(stages.map((s) => [String(s._id), s.name]));
  return {
    updates: rows.map((u) => ({ ...(customer ? forCustomer(u) : u), stageName: names.get(String(u.stageId)) || '' })),
    more: days.length > PAGE,
  };
};

const ownProject = async (filter) => {
  const project = await ConstructionProject.findOne({ ...filter, ...alive }).lean();
  if (!project) throw new ValidationError('Project not found');
  return project;
};

export const listForCustomer = async (customerId, projectId, query) => (
  listFor(await ownProject({ _id: projectId, customerId }), { ...query, customer: true })
);

export const listForContractor = async (contractorId, projectId, query) => {
  const project = await ownProject({ _id: projectId, contractorId });
  const { officeChecksFirst, ...config } = configFor(await getSettings(), project);
  return { config, ...(await listFor(project, query)) };
};

export const listForOffice = async (projectId, query) => listFor(await ownProject({ _id: projectId }), query);

/** The stage each live project is on, for the projects that owe a daily update. */
const projectsExpected = async (settings) => {
  const segments = settings.dailyUpdates?.segments || [];
  if (!segments.length) return [];
  const projects = await ConstructionProject.find({ ...alive, status: 'active', segment: { $in: segments } })
    .select('projectNumber title segment contractorId customerId').lean();
  const stages = await ProjectStage.find({ projectId: { $in: projects.map((p) => p._id) }, status: { $nin: DONE } })
    .sort({ sequence: 1 }).select('projectId name status').lean();
  const current = new Map();
  for (const s of stages) if (!current.has(String(s.projectId))) current.set(String(s.projectId), s);
  return projects
    .map((project) => ({ project, stage: current.get(String(project._id)) }))
    .filter(({ stage }) => stage && WORKABLE.includes(stage.status));
};

/** What the office watches: who has not sent today's update, and what came in lately. */
export const getOfficeBoard = async () => {
  const settings = await getSettings();
  const now = indiaNow();
  const since = indiaNow(new Date(Date.now() - 6 * 86400000)).day;
  const expected = await projectsExpected(settings);
  const ids = expected.map(({ project }) => project._id);

  const [sentToday, lastRows, recent] = await Promise.all([
    DailyUpdate.distinct('projectId', { projectId: { $in: ids }, day: now.day }),
    DailyUpdate.aggregate([{ $match: { projectId: { $in: ids } } }, { $group: { _id: '$projectId', day: { $max: '$day' } } }]),
    // Those still to be checked are shown however old they are, or they would never reach the customer.
    DailyUpdate.find({ $or: [{ day: { $gte: since } }, { visibleToCustomer: false }] })
      .sort({ visibleToCustomer: 1, day: -1, updatedAt: -1 }).limit(100)
      .populate('projectId', 'projectNumber title segment').populate('contractorId', 'businessName phone')
      .populate('stageId', 'name').lean(),
  ]);
  const sent = new Set(sentToday.map(String));
  const last = new Map(lastRows.map((r) => [String(r._id), r.day]));
  const waiting = expected.filter(({ project }) => !sent.has(String(project._id)));
  const { ContractorProfile } = await import('../models/contractorProfile.model.js');
  const people = new Map((await ContractorProfile.find({ _id: { $in: waiting.map((w) => w.project.contractorId) } })
    .select('businessName phone').lean()).map((c) => [String(c._id), c]));

  return {
    on: (settings.dailyUpdates?.segments || []).length > 0,
    today: now.day,
    offDay: (settings.dailyUpdates?.offDays || []).includes(now.weekday),
    expected: expected.length,
    missing: waiting.map(({ project, stage }) => {
      const contractor = people.get(String(project.contractorId));
      return {
        projectId: String(project._id),
        projectNumber: project.projectNumber,
        title: project.title || '',
        stageName: stage.name,
        contractorName: contractor?.businessName || '',
        contractorPhone: contractor?.phone || '',
        lastDay: last.get(String(project._id)) || '',
      };
    }),
    recent: recent.filter((u) => u.projectId).map((u) => ({
      ...u,
      projectId: String(u.projectId._id),
      projectNumber: u.projectId.projectNumber,
      contractorId: undefined,
      contractorName: u.contractorId?.businessName || '',
      stageId: undefined,
      stageName: u.stageId?.name || '',
    })),
  };
};

/** The office has checked an update: let the customer see it, or take it back. */
export const setShownToCustomer = async (updateId, shown, reqUser = null) => {
  const update = await DailyUpdate.findByIdAndUpdate(updateId, { $set: { visibleToCustomer: shown } }, { new: true }).lean();
  if (!update) throw new ValidationError('Update not found');
  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: update.projectId,
    action: shown ? 'daily_update.shown' : 'daily_update.hidden',
    after: { day: update.day, visibleToCustomer: shown },
    performedBy: extractPerformer(reqUser),
  });
  // An old one is shown quietly: "today's update" would be wrong.
  if (shown && update.day === indiaNow().day) {
    const [project, stage] = await Promise.all([
      ConstructionProject.findById(update.projectId).lean(),
      ProjectStage.findById(update.stageId).select('name').lean(),
    ]);
    if (project) await tellCustomerOnce(project, update, stage?.name || 'Work');
  }
  return update;
};

/** Runs every hour; each contractor is reminded once per project, and only from the hour the office chose. */
export const sendDailyReminders = async (at = new Date()) => {
  const settings = await getSettings();
  const own = settings.dailyUpdates || {};
  const now = indiaNow(at);
  if (!own.remind || !own.segments?.length || now.hour < own.reminderHour || (own.offDays || []).includes(now.weekday)) return { sent: 0 };

  const expected = await projectsExpected(settings);
  const done = new Set((await DailyUpdate.distinct('projectId', {
    projectId: { $in: expected.map((e) => e.project._id) }, day: now.day,
  })).map(String));

  let sent = 0;
  for (const { project, stage } of expected) {
    if (done.has(String(project._id))) continue;
    try {
      // Claimed first, so a second server running the same timer sends nothing.
      const claim = await ConstructionProject.updateOne(
        { _id: project._id, dailyReminderDay: { $ne: now.day } },
        { $set: { dailyReminderDay: now.day } },
      );
      if (!claim.modifiedCount) continue;
      await notify({
        ownerType: 'CONTRACTOR',
        ownerId: project.contractorId,
        source: 'PROJECT_STATUS',
        title: "Add today's update",
        message: `${project.projectNumber}, ${stage.name}: add today's photos, or choose "No work today".`,
        link: `/contractor/projects/${project._id}/work`,
        metadata: { projectId: String(project._id) },
      });
      sent += 1;
    } catch (error) {
      logger.warn(`[construction] daily reminder failed for ${project.projectNumber}: ${error.message}`);
    }
  }
  return { sent };
};
