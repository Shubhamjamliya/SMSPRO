import mongoose from 'mongoose';

/**
 * SupplierEnquiry — asking ONE supplier for a price on ONE customer's material booking.
 *
 *   asked -> answered | declined | expired
 *   answered -> won (the customer accepted and this supplier was chosen) | closed (it went elsewhere)
 *
 * It holds no customer name, phone or street: a supplier answers from what, how much and roughly where.
 */
export const ENQUIRY_STATUSES = ['asked', 'answered', 'declined', 'expired', 'won', 'closed'];

const supplierEnquirySchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialRequest', required: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialSupplier', required: true },
    supplier: { name: { type: String, default: '' }, phone: { type: String, default: '' } },
    /** City and pincode only. */
    area: { type: String, default: '', trim: true, maxlength: 200 },
    distanceKm: { type: Number, default: null },
    /** Only the lines this supplier sells. `line` is the position on the booking. */
    items: {
      type: [new mongoose.Schema({
        line: { type: Number, required: true, min: 0 },
        name: { type: String, required: true, trim: true },
        brand: { type: String, default: '', trim: true },
        unit: { type: String, default: '', trim: true },
        quantity: { type: Number, required: true, min: 0 },
      }, { _id: false })],
      default: [],
    },
    round: { type: Number, default: 1 },
    status: { type: String, enum: ENQUIRY_STATUSES, default: 'asked' },
    expiresAt: { type: Date, required: true },
    reply: {
      type: new mongoose.Schema({
        items: [new mongoose.Schema({
          line: { type: Number, required: true },
          available: { type: Boolean, default: false },
          /** Rupees per unit INCLUDING GST: a booking's own prices are all-in, so the two can be compared. */
          rate: { type: Number, default: null, min: 0 },
          /** The office's own buying price, which this supplier has not agreed to yet. */
          office: { type: Boolean, default: false },
        }, { _id: false })],
        transportCharge: { type: Number, default: 0, min: 0 },
        deliveryDate: { type: Date, default: null },
        note: { type: String, default: '', trim: true, maxlength: 500 },
        at: { type: Date, default: Date.now },
        /** 'office' = told over the phone and typed in by the office; 'list' = from their approved price list. */
        byRole: { type: String, enum: ['supplier', 'office', 'list'], default: 'supplier' },
      }, { _id: false }),
      default: null,
    },
    declineReason: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { collection: 'construction_supplier_enquiries', timestamps: true },
);

/** A supplier is asked once per booking, however many sweeps run at the same moment. */
supplierEnquirySchema.index({ requestId: 1, supplierId: 1 }, { unique: true });
supplierEnquirySchema.index({ supplierId: 1, createdAt: -1 });
supplierEnquirySchema.index({ status: 1, expiresAt: 1 });

export const SupplierEnquiry = mongoose.models.SupplierEnquiry
  || mongoose.model('SupplierEnquiry', supplierEnquirySchema, 'construction_supplier_enquiries');
