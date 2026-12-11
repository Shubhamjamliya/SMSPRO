import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';
import { AMC_PLAN_TIERS } from './amcPlan.model.js';

/**
 * AmcMembership — a "box" on the AMC home screen: Silver, Gold, Diamond.
 *
 * One membership bundles SEVERAL catalogue services under one price and one term:
 *
 *   Diamond  ->  RO repair x5 visits, AC service x4 visits, Plumbing x3 visits
 *                for 12 months, at ₹9,999
 *
 * Buying it gives the customer every service in the bundle for the whole term. The
 * office decides which services go in, how many visits each gets, how long it runs
 * and what it costs — nothing here is hardcoded to a tier name; `tier` is only the
 * card's colour.
 *
 * Distinct from AmcPlan on purpose. An AmcPlan is ONE service sold at a level
 * (RO repair, Gold) and is bought directly or after an inspection; a membership is a
 * pre-priced bundle of many services and is always bought up front.
 *
 * The services are referenced, not copied: renaming "RO repair" in the catalogue
 * renames it here. What a customer actually bought is frozen separately on the
 * AmcSubscription at purchase time, so editing a membership later never changes
 * what someone already paid for.
 */
const includedServiceSchema = new mongoose.Schema(
  {
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcSubcategory', required: true },
    /** Scheduled visits of THIS service across the whole term. */
    visits: { type: Number, required: true, min: 1, max: 60 },
    /** What the customer gets from this service inside THIS plan (shown when they tap it). */
    description: { type: String, default: '', trim: true, maxlength: 600 },
    includes: { type: [String], default: [] },
    /** What the contractor is paid for each completed visit of this service. */
    contractorAmount: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const amcMembershipSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Card colour only. `name` is what the customer reads. */
    tier: { type: String, enum: AMC_PLAN_TIERS, default: 'other', index: true },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    /** Small ribbon on the box, e.g. "Most popular". */
    badge: { type: String, default: '', trim: true, maxlength: 40 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    image: { type: String, default: '', trim: true },

    /** How long the cover runs from the day it is paid for. */
    durationMonths: { type: Number, default: 12, min: 1, max: 60 },
    /** What the customer pays. Always charged up front, so it has to be a real amount. */
    price: { type: Number, required: true, min: 1 },
    /** Optional strike-through "was" price. Ignored unless above `price`. */
    mrp: { type: Number, default: null, min: 0 },

    services: { type: [includedServiceSchema], default: [] },

    /** Paid to book. 0 = the whole price is paid up front. */
    advanceAmount: { type: Number, default: 0, min: 0 },
    /** When the rest is paid: split across the visits, or in one go before the last visit. */
    balanceMode: { type: String, enum: ['per_visit', 'at_end'], default: 'per_visit' },

    /**
     * Where the plan is sold. Empty = every zone that serves all of its services' categories.
     * Filled = only inside these zones, whatever the zones' own category settings say —
     * the office picking a zone for a plan is the decision.
     */
    zoneIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ServiceZone' }],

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
  { collection: 'amc_memberships', timestamps: true },
);

amcMembershipSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });

export const AmcMembership = mongoose.models.AmcMembership
  || mongoose.model('AmcMembership', amcMembershipSchema, 'amc_memberships');
