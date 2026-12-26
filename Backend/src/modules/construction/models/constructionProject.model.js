import mongoose from 'mongoose';
import { Counter } from '../../../core/models/counter.model.js';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ConstructionProject — the long-lived aggregate (BRD steps 9–16, C14, W14).
 *
 * Created once both sides have committed — the customer accepted a price and
 * the contractor confirmed they will do the work — which is where "the agreed
 * price and scope are locked". Always sourced from `packageRequestId`: the
 * office's fixed-price `contract` on a `PackageRequest` (Residential,
 * Commercial or Budget Friendly) — see
 * `project.service.js#createProjectFromPackageContract`, which synthesises an
 * advance/balance split (or a single stage) since a package contract has no
 * staged plan of its own. (A `MaterialRequest` never becomes a project — it is
 * a one-off delivery, not ongoing work.)
 *
 * Everything commercial is SNAPSHOTTED here rather than read live from
 * settings or from the source document:
 *
 *   - `agreedValue` is frozen at acceptance. If the quotation were later revised
 *     or the settings changed, a project already under way must not silently
 *     re-price itself.
 *   - `retentionPercent`, `defectLiabilityDays` and the commission terms are
 *     copied in at creation for the same reason. A customer who signed up to 5%
 *     retention keeps 5% even if the platform later changes its default.
 *
 * Money totals here are a CACHE of the escrow ledger. `wallet_hold_ledger` is
 * the source of truth, and `reconcileProjectMoney()` recomputes from it.
 */
const PROJECT_STATUSES = [
  'awaiting_funding',   // created; customer has not put money in yet
  'active',             // funded, work under way
  'on_hold',            // admin intervention (BRD A6)
  'stages_complete',    // every stage approved and paid
  'handover_pending',   // final confirmation from the customer
  'completed',          // handed over; retention may still be held
  'closed',             // retention released, defect period over
  'cancelled',
];

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: PROJECT_STATUSES, required: true },
    reason: { type: String, trim: true, default: '' },
    at: { type: Date, default: Date.now },
    by: { type: actionPerformerSchema, default: null },
  },
  { _id: false },
);

/**
 * BRD §5 — enterprise customers may have several staff on one project with
 * different permissions ("a site engineer can see progress but only the finance
 * head can approve a payment"). Present from day one so switching it on later
 * needs no migration; a normal project simply has one owner participant.
 */
const participantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true },
    role: { type: String, enum: ['owner', 'viewer', 'approver'], default: 'owner' },
    canApproveStages: { type: Boolean, default: true },
    canApprovePayments: { type: Boolean, default: true },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const constructionProjectSchema = new mongoose.Schema(
  {
    projectNumber: { type: String, unique: true, sparse: true, trim: true },

    packageRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PackageRequest',
      default: null,
      unique: true,
      sparse: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodUser',
      required: true,
      index: true,
    },
    contractorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ContractorProfile',
      required: true,
      index: true,
    },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionService', default: null },

    title: { type: String, trim: true, default: '', maxlength: 200 },

    /** Frozen at acceptance — the whole escrow invariant is measured against it. */
    agreedValue: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    /**
     * Only on a job where the company supplies material: how `agreedValue` divides between the
     * contractor and that material, frozen from the quotation. Null = all of it is the contractor's.
     */
    contractorValue: { type: Number, default: null, min: 0 },
    companyMaterialValue: { type: Number, default: null, min: 0 },
    /** The part of `releasedAmount` that was company material rather than the contractor's. */
    companyMaterialReleased: { type: Number, default: 0, min: 0 },
    /** Company material the office kept when the project was cancelled. Not tied to a stage. */
    materialKeptOnCancel: { type: Number, default: 0, min: 0 },
    /** Bumped by every supplier order written for this job, so two at once collide instead of over-ordering. */
    supplyVersion: { type: Number, default: 0 },
    /** The office's material supply rules the quotation was made with. */
    supply: {
      type: new mongoose.Schema({
        discountBearer: { type: String, default: 'shared' },
        contractorSeesCompanyPrices: { type: Boolean, default: false },
        commissionOnCompanyMaterial: { type: Boolean, default: false },
      }, { _id: false }),
      default: null,
    },

    // ---------- Money (cache of wallet_hold_ledger) ----------
    holdId: { type: mongoose.Schema.Types.ObjectId, ref: 'WalletHold', default: null, index: true },
    fundedAmount: { type: Number, default: 0, min: 0 },
    releasedAmount: { type: Number, default: 0, min: 0 },
    refundedAmount: { type: Number, default: 0, min: 0 },
    /**
     * The part of `fundedAmount` the customer paid in CASH to the office (confirmed by an
     * admin). It never went through the wallet hold, so reconciliation subtracts it before
     * comparing against the hold ledger. `cashReleasedAmount` is the part of the payouts
     * that came out of that cash pot rather than the hold.
     */
    cashFundedAmount: { type: Number, default: 0, min: 0 },
    cashReleasedAmount: { type: Number, default: 0, min: 0 },
    /**
     * AMC: cash the customer paid straight to the contractor (confirmed with the customer's OTP).
     * They already hold it, so when a stage is released the office pays only what is left after it;
     * `contractorCashSettled` is how much of it has been set against stage payouts so far.
     */
    /**
     * AMC payout plan, frozen when the contractor confirms the contract (see amcPayout.service.js), and
     * the running totals against it: gross released out of the customer's held money, the net value
     * delivered to the contractor (wallet credit plus cash they collected), a running counter that makes
     * every payout's reference unique, and the office's cut of cash the contractor kept, still to recover.
     */
    amcPayout: { type: mongoose.Schema.Types.Mixed, default: null },
    amcReleasedGross: { type: Number, default: 0, min: 0 },
    amcPaidNet: { type: Number, default: 0, min: 0 },
    amcPayoutSeq: { type: Number, default: 0, min: 0 },
    contractorFeeOwed: { type: Number, default: 0, min: 0 },
    contractorCashHeld: { type: Number, default: 0, min: 0 },
    contractorCashSettled: { type: Number, default: 0, min: 0 },
    /** Cash the office handed back to the customer on cancellation. */
    cashRefundedAmount: { type: Number, default: 0, min: 0 },

    /**
     * The customer's payment plan set by the office: an advance first, then the other
     * installments. Amounts must sum to `agreedValue`. Empty means "use one installment per
     * work stage" (see paymentSchedule.service.js). What has been paid is NOT stored here —
     * it is worked out from `fundedAmount`.
     */
    paymentPlan: {
      type: [{
        label: { type: String, required: true, trim: true, maxlength: 120 },
        amount: { type: Number, required: true, min: 0 },
        note: { type: String, trim: true, default: '', maxlength: 300 },
      }],
      default: [],
    },

    /** Snapshotted from settings at creation — see the note at the top. */
    retentionPercent: { type: Number, default: 0, min: 0, max: 25 },
    defectLiabilityDays: { type: Number, default: 0, min: 0 },
    retentionReleasedAt: { type: Date, default: null },
    /**
     * AMC only: how much of the agreed value the customer may pay straight away. Anything beyond
     * it opens once every maintenance visit has been completed (see paymentSchedule.service.js).
     * Null on every other kind of project, which has no such gate.
     */
    amcAdvanceAmount: { type: Number, default: null, min: 0 },
    /** 'residential' | 'commercial' | 'budget_service' | 'amc' — copied from the package request. */
    segment: { type: String, default: '', index: true },
    commission: {
      model: { type: String, default: 'percentage' },
      value: { type: Number, default: 0 },
      chargedAt: { type: String, default: 'per_stage' },
      chargedTo: { type: String, default: 'contractor' },
      collectedAmount: { type: Number, default: 0, min: 0 },
    },

    /**
     * GST's share of every rupee the customer pays: gstAmount / total of the accepted quotation
     * (0 when it had no GST). The platform's commission is taken on the amount WITHOUT tax,
     * because tax is collected on the government's behalf and is not the contractor's earnings.
     */
    taxRatio: { type: Number, default: 0, min: 0, max: 0.5 },
    gstPercent: { type: Number, default: 0, min: 0 },

    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'awaiting_funding',
      index: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },

    /**
     * BRD A6 — every time the contractor was changed, and why.
     *
     * Kept on the project rather than only in the audit log because it changes
     * how the record reads: money released before a handover was earned by a
     * different firm, and anyone looking at this project later needs to see that
     * without cross-referencing an audit trail.
     */
    reassignmentHistory: {
      type: [new mongoose.Schema({
        fromContractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile' },
        toContractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile' },
        reason: { type: String, trim: true, default: '', maxlength: 1000 },
        stagesTransferred: { type: Number, default: 0, min: 0 },
        at: { type: Date, default: Date.now },
        by: { type: actionPerformerSchema, default: null },
      }, { _id: false })],
      default: [],
    },

    /** BRD A6 — admin can put a project on hold; the reason is on the record. */
    onHoldReason: { type: String, trim: true, default: '' },
    cancelledReason: { type: String, trim: true, default: '' },

    participants: { type: [participantSchema], default: [] },

    startedAt: { type: Date, default: null },
    expectedCompletionAt: { type: Date, default: null },
    stagesCompletedAt: { type: Date, default: null },
    weeklyDigestSentAt: { type: Date, default: null },
    /** YYYY-MM-DD: the last day the customer was told about a daily update, and the contractor reminded to send one. */
    // No defaults: on an older project a default is written by the next save(), over the mark just made.
    dailyUpdateToldDay: { type: String },
    dailyReminderDay: { type: String },
    handedOverAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },

    /** BRD C23 — the customer's rating, which feeds the contractor's score. */
    rating: { type: Number, default: null, min: 1, max: 5 },
    review: { type: String, trim: true, default: '', maxlength: 2000 },
    ratedAt: { type: Date, default: null },

    /**
     * The one online-funding attempt currently in flight, if any. Set when the
     * server issues a Razorpay order for a specific amount, and used to gate the
     * verify step: only a payment against THIS order (never one the browser made
     * up) can fund this project, and it can be claimed ('pending' → 'paid') only
     * once. Overwritten by the next attempt — an abandoned order is harmless.
     */
    pendingFund: {
      type: {
        gatewayOrderId: { type: String, default: '' },
        amount: { type: Number, default: 0, min: 0 },
        status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
        gatewayPaymentId: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
      default: null,
    },

    lastActivityAt: { type: Date, default: Date.now, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    collection: 'construction_projects',
    timestamps: true,
  },
);

constructionProjectSchema.index({ customerId: 1, status: 1, createdAt: -1 });
constructionProjectSchema.index({ contractorId: 1, status: 1, createdAt: -1 });
constructionProjectSchema.index({ status: 1, lastActivityAt: -1 });

/** Money still held against this project. */
constructionProjectSchema.virtual('heldAmount').get(function held() {
  return Math.round((
    (Number(this.fundedAmount) || 0)
    - (Number(this.releasedAmount) || 0)
    - (Number(this.refundedAmount) || 0)
  ) * 100) / 100;
});

/** What the customer still needs to put in to cover the agreed price. */
constructionProjectSchema.virtual('outstandingToFund').get(function outstanding() {
  return Math.round((
    (Number(this.agreedValue) || 0) - (Number(this.fundedAmount) || 0)
  ) * 100) / 100;
});

constructionProjectSchema.set('toObject', { virtuals: true });
constructionProjectSchema.set('toJSON', { virtuals: true });

constructionProjectSchema.pre('validate', function checkSource(next) {
  if (!this.packageRequestId) {
    return next(new Error('A project must be created from a package request contract'));
  }
  next();
});

constructionProjectSchema.pre('validate', function checkMoney(next) {
  const funded = Number(this.fundedAmount) || 0;
  const released = Number(this.releasedAmount) || 0;
  const refunded = Number(this.refundedAmount) || 0;

  // Paying out more than was ever put in is the one thing that must never
  // happen. The ledger enforces it too; this is the second lock on the door.
  if (Math.round((released + refunded) * 100) / 100 > Math.round(funded * 100) / 100) {
    return next(new Error(
      `Project money is inconsistent: released ${released} + refunded ${refunded} exceeds funded ${funded}`,
    ));
  }
  if (Math.round(funded * 100) / 100 > Math.round((Number(this.agreedValue) || 0) * 100) / 100) {
    return next(new Error('Funded amount cannot exceed the agreed project value'));
  }
  next();
});

constructionProjectSchema.pre('save', async function assignNumber(next) {
  if (!this.isNew || this.projectNumber) return next();
  try {
    const counter = await Counter.findOneAndUpdate(
      { model: 'ConstructionProject' },
      { $inc: { seq: 1 } },
      { upsert: true, new: true },
    );
    this.projectNumber = `PRJ${String(counter.seq).padStart(6, '0')}`;
    next();
  } catch (err) {
    next(err);
  }
});

export const ConstructionProject = mongoose.models.ConstructionProject
  || mongoose.model('ConstructionProject', constructionProjectSchema, 'construction_projects');

export const PROJECT_STATUS_VALUES = PROJECT_STATUSES;
