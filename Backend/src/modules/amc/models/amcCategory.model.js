import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * AmcCategory — the top level of the AMC catalogue: "Home AMC", "Onsite AMC", "IT AMC".
 *
 * A category is only a grouping, never something a customer buys. It holds the
 * subcategories (RO repair, AC service ...) that in turn hold the sellable plans:
 *
 *   AmcCategory  ->  AmcSubcategory  ->  AmcPlan (Silver / Gold / Diamond)
 *
 * Deleting is soft, because a booking snapshots the names it was sold under and the
 * office still needs to read its own history.
 */
const amcCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** URL-friendly name, unique among live categories (see the partial index below). */
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 140 },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    /** A lucide icon key the apps know how to draw; unknown keys fall back to a wrench. */
    icon: { type: String, default: 'home', trim: true, maxlength: 40 },
    image: { type: String, default: '', trim: true },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'amc_categories', timestamps: true },
);

amcCategorySchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });
// Partial, so a deleted category never blocks the name being used again.
amcCategorySchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

export const AmcCategory = mongoose.models.AmcCategory
  || mongoose.model('AmcCategory', amcCategorySchema, 'amc_categories');
