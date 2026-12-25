import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * MaterialSupplier — a shop the COMPANY buys construction material from.
 *
 * Not the quick-commerce Seller: a supplier sells to the office, never to a customer, so nothing
 * the customer pays or the office earns is ever shown to them. The office keeps this list and
 * places orders by hand (see supplierOrder.model.js).
 */
export const SUPPLIER_STATUSES = ['pending', 'approved', 'rejected'];

const materialSupplierSchema = new mongoose.Schema(
  {
    businessName: { type: String, required: true, trim: true, maxlength: 160 },
    ownerName: { type: String, default: '', trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    /** Last ten digits: what "the same phone" means, and where the WhatsApp message goes. */
    phoneLast10: { type: String, required: true },
    gstNumber: { type: String, default: '', trim: true, uppercase: true, maxlength: 15 },

    /** The shop. Distance to a site is measured from this pin. */
    baseLocation: {
      type: new mongoose.Schema({
        address: { type: String, trim: true, default: '', maxlength: 400 },
        city: { type: String, trim: true, default: '', maxlength: 80 },
        area: { type: String, trim: true, default: '', maxlength: 120 },
        state: { type: String, trim: true, default: '', maxlength: 80 },
        pincode: { type: String, trim: true, default: '', maxlength: 12 },
        lat: { type: Number, default: null, min: -90, max: 90 },
        lng: { type: Number, default: null, min: -180, max: 180 },
      }, { _id: false }),
      default: null,
    },
    deliveryRadiusKm: { type: Number, default: 25, min: 1, max: 1000 },

    /** What they sell. A category covers every material in it; `materials` adds single ones. */
    categories: { type: [String], default: [] },
    materials: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionMaterial' }],
    brands: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionBrand' }],

    bank: {
      accountName: { type: String, default: '', trim: true, maxlength: 120 },
      accountNumber: { type: String, default: '', trim: true, maxlength: 40 },
      ifsc: { type: String, default: '', trim: true, uppercase: true, maxlength: 20 },
      upi: { type: String, default: '', trim: true, maxlength: 80 },
    },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },

    status: { type: String, enum: SUPPLIER_STATUSES, default: 'approved', index: true },
    isActive: { type: Boolean, default: true, index: true },

    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'construction_material_suppliers', timestamps: true },
);

/** One live supplier per phone number, enforced here so two people saving at once cannot make two. */
materialSupplierSchema.index(
  { phoneLast10: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false }, name: 'one_supplier_per_phone' },
);

export const MaterialSupplier = mongoose.models.MaterialSupplier
  || mongoose.model('MaterialSupplier', materialSupplierSchema, 'construction_material_suppliers');
