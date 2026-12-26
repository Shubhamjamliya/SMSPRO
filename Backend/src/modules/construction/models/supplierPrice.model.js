import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * SupplierPrice — what ONE supplier charges the company for ONE material.
 *
 * Rupees for one of the material's own unit, with GST and delivery inside the supplier's delivery
 * distance, so it compares directly with what a customer pays on a booking. Only `approvedRate` is
 * ever used; a new price waits in `pendingRate` until the office has checked it.
 */
const supplierPriceSchema = new mongoose.Schema(
  {
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialSupplier', required: true },
    materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionMaterial', required: true },

    approvedRate: { type: Number, default: null, min: 0 },
    /** The last price a person approved. Small changes are measured from here, so they cannot creep. */
    checkedRate: { type: Number, default: null, min: 0 },
    approvedAt: { type: Date, default: null },
    /** Empty when the change was small enough to need nobody. */
    approvedBy: { type: actionPerformerSchema, default: null },
    /** When the supplier last stood by the approved price; it is not used once this is too old. */
    confirmedAt: { type: Date, default: null },
    remindedAt: { type: Date, default: null },

    pendingRate: { type: Number, default: null, min: 0 },
    pendingAt: { type: Date, default: null },

    rejectedRate: { type: Number, default: null, min: 0 },
    rejectionReason: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { collection: 'construction_supplier_prices', timestamps: true },
);

supplierPriceSchema.index({ supplierId: 1, materialId: 1 }, { unique: true });
supplierPriceSchema.index({ pendingAt: 1 });

export const SupplierPrice = mongoose.models.SupplierPrice
  || mongoose.model('SupplierPrice', supplierPriceSchema, 'construction_supplier_prices');
