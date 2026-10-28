import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * AmcService — one kind of maintenance work the office offers under AMC
 * (plumbing, water leakage, plaster, painting ...).
 *
 * It is a catalogue entry, not a price list: the price lives on the AmcPackage that
 * bundles it. Packages reference services by id, so renaming a service here renames
 * it everywhere, while a booking keeps its own snapshot of the names it was sold with.
 */
export const AMC_TIERS = ['silver', 'gold', 'platinum', 'other'];

/**
 * One row of a service type's rate card: what a kind of space costs for one tier.
 *
 *   price = basePrice                                   when the space is up to `baseAreaSqft`
 *   price = basePrice + (area - baseAreaSqft) * extraRatePerSqft   when it is bigger
 *
 * e.g. Painting / Silver / "Room": a 10 x 10 (100 sq.ft) room is Rs 4,000 and every extra sq.ft
 * beyond that is Rs 30. The admin owns these numbers; the contractor only measures.
 */
const rateCardRowSchema = new mongoose.Schema(
  {
    tier: { type: String, enum: AMC_TIERS, required: true },
    /** Copied from the service's pricing mode when saved: 'area' | 'sqft' | 'unit'. Old rows have none and are inferred. */
    pricing: { type: String, enum: ['area', 'sqft', 'unit'], default: undefined },
    spaceType: { type: String, required: true, trim: true, maxlength: 60 },
    /** Null on a per-item service (plumbing ...): the price is then simply `basePrice` for each one. */
    baseAreaSqft: { type: Number, default: null, min: 1 },
    basePrice: { type: Number, required: true, min: 0 },
    extraRatePerSqft: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const amcServiceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    /** A lucide icon name the apps know how to draw; unknown names fall back to a wrench. */
    icon: { type: String, default: 'wrench', trim: true, maxlength: 40 },
    image: { type: String, default: '', trim: true },
    /**
     * How this kind of work is priced. 'area' = by size (painting: a room up to N sq.ft is X, extra sq.ft
     * beyond it cost Y each). 'unit' = a flat price per item (plumbing: tap repair, per bathroom ...),
     * where the contractor only counts and never measures.
     */
    pricingMode: { type: String, enum: ['area', 'sqft', 'unit'], default: 'area' },
    /** What one 'unit' is called when priced per item: item, bathroom, hour, visit ... Shown to the contractor. */
    unitLabel: { type: String, default: 'item', trim: true, maxlength: 30 },
    /** What this kind of work costs, per tier and per kind of space. Empty = cannot be quoted yet. */
    rateCards: { type: [rateCardRowSchema], default: [] },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'amc_services', timestamps: true },
);

amcServiceSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });

export const AmcService = mongoose.models.AmcService
  || mongoose.model('AmcService', amcServiceSchema, 'amc_services');
