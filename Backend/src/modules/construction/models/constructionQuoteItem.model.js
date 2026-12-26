import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ConstructionQuoteItem — one line on the admin's rate card, the catalogue the
 * quotation builder picks from: "Excavation", "RCC slab (M25)", "Interior painting".
 *
 * A template, not a price promise. Picking one into a quotation COPIES its name,
 * unit and rate onto the quotation line, so editing the rate card later never
 * rewrites a quotation that was already sent.
 *
 * `minRate` / `maxRate` are the admin's guard rails: a line priced outside them is
 * flagged in the builder, and refused outright when settings.quotation.enforceRateBands
 * is on.
 */
const constructionQuoteItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    /** The quotation section it lands under — "Foundation", "Finishing"… Free text, like material categories. */
    group: { type: String, required: true, trim: true, maxlength: 80, index: true },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    /**
     * What the rate pays for. `material` = supplied goods (cement, steel, tiles), `labour` = work
     * only, `composite` = work with its materials included (RCC per sq.ft), `other` = equipment,
     * transport, permits. The customer's quotation lists material lines as "materials required".
     */
    costType: { type: String, enum: ['material', 'labour', 'composite', 'other'], default: 'composite' },
    /** Grade, brand or spec shown with the line: "OPC 53, 50 kg bag". */
    specification: { type: String, default: '', trim: true, maxlength: 200 },
    /** What the rate is for: "sq.ft", "cu.m", "nos", "lump sum". */
    unit: { type: String, default: 'sq.ft', trim: true, maxlength: 40 },
    /** Rupees per `unit`. */
    rate: { type: Number, required: true, min: 0 },
    minRate: { type: Number, default: null, min: 0 },
    maxRate: { type: Number, default: null, min: 0 },
    /**
     * A work item's price WITHOUT its materials, for `composite` items only. `rate` above is the price
     * with them, so the material's own share is the difference. Null = never priced apart, and the
     * office types both halves when it splits the item. The limits work like minRate / maxRate.
     */
    labourRate: { type: Number, default: null, min: 0 },
    labourMinRate: { type: Number, default: null, min: 0 },
    labourMaxRate: { type: Number, default: null, min: 0 },
    /**
     * The materials in ONE unit of this work ("0.23 bag of cement per cu.ft"), for `composite` items.
     * Quantities decide what is bought, so they count only once someone has checked them: until
     * `recipeChecked`, nothing outside the rate card uses them.
     */
    recipe: {
      type: [new mongoose.Schema({
        name: { type: String, required: true, trim: true, maxlength: 120 },
        /** The material category a supplier sells it under: Cement, Steel… */
        category: { type: String, default: '', trim: true, maxlength: 80 },
        unit: { type: String, required: true, trim: true, maxlength: 40 },
        quantity: { type: Number, required: true, min: 0 },
        /** Its usual price per unit. Never charged: it shares the job's material money out over the list. */
        rate: { type: Number, required: true, min: 0 },
      }, { _id: false })],
      default: [],
    },
    recipeChecked: { type: Boolean, default: false },
    recipeCheckedBy: { type: actionPerformerSchema, default: null },
    /** Project kinds this item is offered for. Empty = every kind. */
    segments: {
      type: [{ type: String, enum: ['residential', 'commercial', 'budget_service', 'amc'] }],
      default: [],
    },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  {
    collection: 'construction_quote_items',
    timestamps: true,
  },
);

constructionQuoteItemSchema.index({ isDeleted: 1, status: 1, group: 1, displayOrder: 1 });

export const ConstructionQuoteItem = mongoose.models.ConstructionQuoteItem
  || mongoose.model(
    'ConstructionQuoteItem',
    constructionQuoteItemSchema,
    'construction_quote_items',
  );
