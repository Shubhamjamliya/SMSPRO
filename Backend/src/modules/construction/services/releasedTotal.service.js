import { ConstructionProject } from '../models/constructionProject.model.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * What left the project's holding with one stage. A paid stage with no recorded amount is an old
 * one, from before the amount was kept, and counts in full. A stage settled by a dispute is
 * different: there a zero is real, because everything went back to the customer.
 */
const releasedWith = (stage) => {
  if (stage.status !== 'payment_released') return 0;
  const recorded = round2(stage.releasedAmount);
  if (recorded > 0 || String(stage.releaseReference || '').startsWith('dispute_')) return recorded;
  return round2(stage.amount);
};

/**
 * Put `project.releasedAmount` right if a payout was interrupted between marking the stage paid and
 * updating the project. Changes the object it is given, and the database only when they differ.
 *
 * Left alone where the stages are not the whole story:
 *   AMC                 pays per visit, not per stage
 *   retention released  that money belongs to no stage, and nothing moves after it
 *
 * `stages` are all of the project's stages, with status, amount, releasedAmount and releaseReference.
 */
export const healReleasedTotal = async (project, stages) => {
  if (project.segment === 'amc' || project.retentionReleasedAt) return;
  // Material kept on cancellation left the holding without belonging to a stage.
  const correct = round2(stages.reduce((sum, s) => sum + releasedWith(s), 0) + (project.materialKeptOnCancel || 0));
  if (project.releasedAmount === correct) return;
  project.releasedAmount = correct;
  await ConstructionProject.updateOne({ _id: project._id }, { $set: { releasedAmount: correct } });
};
