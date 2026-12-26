import mongoose from 'mongoose';

/**
 * DailyUpdate — what happened on site on one day: photos, a note, how far along the stage is.
 *
 * One row per stage, contractor and day (India time). It can be changed until that day ends and
 * never afterwards, so it can be relied on when a delay or a defect is argued about later.
 * It never releases money: only a StageSubmission the customer approves does that.
 */
const dailyUpdateSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionProject', required: true },
    stageId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectStage', required: true },
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile', required: true },
    /** YYYY-MM-DD in India, so a day never shifts with the server's clock. */
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },

    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    note: { type: String, trim: true, default: '', maxlength: 3000 },
    photos: { type: [String], default: [] },
    /** People on site. Null = not said. */
    workers: { type: Number, default: null, min: 0, max: 5000 },
    noWork: { type: Boolean, default: false },
    /** Told to the office only; the customer is never shown it. */
    problem: { type: String, trim: true, default: '', maxlength: 500 },

    /** False while the office still has to check it (see settings.dailyUpdates.officeChecksFirst). */
    visibleToCustomer: { type: Boolean, default: true },
  },
  { collection: 'construction_daily_updates', timestamps: true },
);

dailyUpdateSchema.index({ stageId: 1, contractorId: 1, day: 1 }, { unique: true });
dailyUpdateSchema.index({ projectId: 1, day: -1 });
dailyUpdateSchema.index({ day: -1 });

export const DailyUpdate = mongoose.models.DailyUpdate
  || mongoose.model('DailyUpdate', dailyUpdateSchema, 'construction_daily_updates');
