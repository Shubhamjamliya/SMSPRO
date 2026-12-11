import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * Profession — what a contractor DOES, and therefore what work reaches them.
 *
 * One list shared by Construction and AMC, because the same person works in both:
 * an "Electrician" fixes an AMC-covered fan and wires a new floor. A profession
 * carries categories from either module, so the office defines the trade once and
 * attaches whatever it covers on each side.
 *
 *   AmcCategory / ConstructionCategory  --attached to-->  Profession
 *   Profession                          --listed on  -->  ContractorProfile.professions
 *
 * Dispatch is the join of those two, intersected with the zone:
 *   a booking for category C at pin P goes to approved contractors who
 *   cover the zone containing P and hold a profession that lists C.
 *
 * Why a profession instead of attaching categories to contractors directly: a
 * category list changes often (BRD A8 — no release to add one). Routing through a
 * trade means adding "Inverter AMC" under Electrician reaches every electrician at
 * once, instead of needing every contractor record to be edited.
 */
const professionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 140 },
    /** Lowercase lucide key, resolved the same way as the catalogue icons. */
    icon: { type: String, default: 'wrench', trim: true, maxlength: 40 },
    description: { type: String, default: '', trim: true, maxlength: 600 },

    /**
     * What this trade covers. A category may sit under more than one profession
     * (a water cooler is fair game for an electrician and an appliance technician);
     * dispatch deduplicates contractors, so overlap widens reach without double-sending.
     */
    amcCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'AmcCategory' }],
    constructionCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionCategory' }],
    /** The AMC services this trade does. Membership jobs are matched on these, not on categories. */
    amcSubcategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'AmcSubcategory' }],

    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    displayOrder: { type: Number, default: 0 },

    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'professions', timestamps: true },
);

professionSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });
professionSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
/** The dispatch lookup: "which professions cover this category?" */
professionSchema.index({ amcCategories: 1 });
professionSchema.index({ amcSubcategories: 1 });
professionSchema.index({ constructionCategories: 1 });

export const Profession = mongoose.models.Profession
  || mongoose.model('Profession', professionSchema, 'professions');
