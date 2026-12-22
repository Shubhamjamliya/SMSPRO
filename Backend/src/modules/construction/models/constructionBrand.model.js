import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ConstructionBrand — a maker of construction materials (UltraTech, ACC, Tata Tiscon…).
 *
 * A material points at its brand by id, and keeps the brand's NAME as text as well, so the customer
 * app, the search and every quotation keep working from the one string they always read. Renaming a
 * brand rewrites that text on its materials.
 *
 * A brand switched off cannot be picked for a new material and its name and logo are hidden from
 * customers; the materials themselves stay on sale. A brand that materials still use cannot be
 * deleted, only switched off.
 */
const constructionBrandSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    /** Lower-cased, whitespace-collapsed name: what "the same brand" means ("UltraTech" = "ultratech"). */
    nameKey: { type: String, required: true, index: true },
    logo: { type: String, default: '', trim: true },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },

    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'construction_brands', timestamps: true },
);

export const ConstructionBrand = mongoose.models.ConstructionBrand
  || mongoose.model('ConstructionBrand', constructionBrandSchema, 'construction_brands');
