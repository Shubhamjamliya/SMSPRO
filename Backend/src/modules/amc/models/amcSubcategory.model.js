import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * AmcSubcategory — one kind of work inside a category: "RO repair", "AC service",
 * "Laptop AMC". This is the page a customer actually lands on: it says what the
 * cover includes, and lists the plans (Silver / Gold / Diamond) they can buy.
 *
 * Still not sellable itself — the price and the visit count live on AmcPlan, because
 * the same subcategory is sold at several service levels.
 */

/** One "what we provide" card on the subcategory page. */
const highlightSchema = new mongoose.Schema(
  {
    icon: { type: String, default: 'wrench', trim: true, maxlength: 40 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
  },
  { _id: false },
);

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    answer: { type: String, default: '', trim: true, maxlength: 1500 },
  },
  { _id: false },
);

const amcSubcategorySchema = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AmcCategory',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Unique within its category, so "AC service" can exist under both Home and Onsite AMC. */
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 140 },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 3000 },
    icon: { type: String, default: 'wrench', trim: true, maxlength: 40 },
    image: { type: String, default: '', trim: true },

    /** The "what we provide" cards shown above the plans. */
    highlights: { type: [highlightSchema], default: [] },
    /** Plain bullet lists, for the cover summary. */
    inclusions: { type: [String], default: [] },
    exclusions: { type: [String], default: [] },
    faqs: { type: [faqSchema], default: [] },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'amc_subcategories', timestamps: true },
);

amcSubcategorySchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });
amcSubcategorySchema.index({ categoryId: 1, displayOrder: 1 });
amcSubcategorySchema.index(
  { categoryId: 1, slug: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } },
);

export const AmcSubcategory = mongoose.models.AmcSubcategory
  || mongoose.model('AmcSubcategory', amcSubcategorySchema, 'amc_subcategories');
