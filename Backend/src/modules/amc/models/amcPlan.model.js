import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * AmcPlan — what a customer actually buys: one service level of one subcategory.
 * "RO repair" is sold as Silver (1 visit), Gold (3 visits) and Diamond (5 visits),
 * each at its own price, all set by the office.
 *
 * TWO WAYS TO BUY, and the plan carries both prices so the customer picks:
 *
 *   direct      — pay `directPrice` now and the cover starts straight away. The
 *                 office never quotes; what is listed is what is charged.
 *   inspection  — pay the smaller `inspectionFee`, a technician inspects first and
 *                 the office then quotes the real yearly amount. For work that
 *                 cannot be priced off a list (how bad is the damage?).
 *
 * At least one of the two must be switched on, or the plan cannot be sold — enforced
 * in the validator, because a plan with neither is a dead card on the customer's screen.
 *
 * `categoryId` is denormalized from the subcategory so the catalogue can be filtered
 * by category in one query; the subcategory remains the owner.
 */
export const AMC_PLAN_TIERS = ['silver', 'gold', 'diamond', 'platinum', 'other'];

/** How the listed price is expressed. Purely a label — `durationMonths` is the real term. */
export const AMC_BILLING_CYCLES = ['monthly', 'quarterly', 'half_yearly', 'yearly', 'one_time'];

const amcPlanSchema = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AmcCategory',
      required: true,
      index: true,
    },
    subcategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AmcSubcategory',
      required: true,
      index: true,
    },

    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Card accent and ordering hint. Visual only — `name` is what the customer reads. */
    tier: { type: String, enum: AMC_PLAN_TIERS, default: 'other', index: true },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    /** Small ribbon on the card, e.g. "Most popular". */
    badge: { type: String, default: '', trim: true, maxlength: 40 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    image: { type: String, default: '', trim: true },

    // ---------- Term and service limits ----------
    /** How long the cover runs. The office's "3 / 6 / 12 months". */
    durationMonths: { type: Number, default: 12, min: 1, max: 60 },
    billingCycle: { type: String, enum: AMC_BILLING_CYCLES, default: 'yearly' },
    /** Scheduled visits included across the whole term. Silver 1, Gold 3, Diamond 5. */
    totalVisits: { type: Number, default: 1, min: 0, max: 60 },
    /**
     * Breakdown/ad-hoc call-outs included on top of the scheduled visits.
     * null = unlimited, 0 = none (scheduled visits only).
     */
    includedCallouts: { type: Number, default: 0, min: 0, max: 365 },
    /** Hours the office promises to respond in. 0 = not promised. */
    responseTimeHours: { type: Number, default: 0, min: 0, max: 720 },

    // ---------- Direct booking: buy at this price, no inspection ----------
    directEnabled: { type: Boolean, default: true },
    /** What the customer pays to start the cover. Required when `directEnabled`. */
    directPrice: { type: Number, default: null, min: 0 },
    /** Optional strike-through "was" price. Ignored unless above `directPrice`. */
    directMrp: { type: Number, default: null, min: 0 },

    /** Paid while booking. 0 = the whole price up front. */
    advanceAmount: { type: Number, default: 0, min: 0 },
    /** When the rest is paid: a part with each visit, or all before the last one. */
    balanceMode: { type: String, enum: ['per_visit', 'at_end'], default: 'per_visit' },
    /** What the contractor earns for each completed visit. Never sent to customers. */
    contractorAmount: { type: Number, default: 0, min: 0 },
    inspectionContractorAmount: { type: Number, default: 0, min: 0 },

    // ---------- Inspection first: pay a visit fee, the office quotes after ----------
    inspectionEnabled: { type: Boolean, default: false },
    /** Charged up front for the inspection visit. 0 = free inspection. */
    inspectionFee: { type: Number, default: 0, min: 0 },
    /** Shown on the card so the customer knows roughly what the quote will land at. */
    inspectionFromPrice: { type: Number, default: null, min: 0 },

    features: { type: [String], default: [] },
    terms: { type: String, default: '', trim: true, maxlength: 3000 },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'amc_plans', timestamps: true },
);

amcPlanSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });
amcPlanSchema.index({ subcategoryId: 1, displayOrder: 1 });

export const AmcPlan = mongoose.models.AmcPlan
  || mongoose.model('AmcPlan', amcPlanSchema, 'amc_plans');
