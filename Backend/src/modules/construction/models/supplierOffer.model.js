import mongoose from 'mongoose';

export const OFFER_STATUSES = ['open', 'won', 'declined', 'taken', 'expired', 'closed', 'backed_out'];

/**
 * SupplierOffer — one customer's fixed-price booking, offered to ONE nearby supplier. The first to accept
 * an item gets it (firstAccept.service.js). The rates are copied here, so what they accept is what they saw.
 *
 * `taken` somebody else was first · `expired` nobody took it in time · `closed` the booking was cancelled
 * · `backed_out` they won it and the order was then turned down
 */
const supplierOfferSchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialRequest', required: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialSupplier', required: true },
    /** Counts up each time the booking is offered again. */
    round: { type: Number, required: true, min: 1 },
    area: { type: String, default: '', trim: true },
    distanceKm: { type: Number, default: null },
    items: {
      type: [new mongoose.Schema({
        line: { type: Number, required: true, min: 0 },
        name: { type: String, required: true, trim: true },
        brand: { type: String, default: '', trim: true },
        unit: { type: String, default: '', trim: true },
        quantity: { type: Number, required: true, min: 0 },
        /** What the supplier earns for one unit, with GST and delivery. */
        rate: { type: Number, required: true, min: 0 },
      }, { _id: false })],
      default: [],
    },
    status: { type: String, enum: OFFER_STATUSES, default: 'open' },
    expiresAt: { type: Date, required: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupplierOrder', default: null },
  },
  { collection: 'construction_supplier_offers', timestamps: true },
);

supplierOfferSchema.index({ requestId: 1, supplierId: 1, round: 1 }, { unique: true });
supplierOfferSchema.index({ supplierId: 1, status: 1, expiresAt: 1 });

export const SupplierOffer = mongoose.models.SupplierOffer
  || mongoose.model('SupplierOffer', supplierOfferSchema, 'construction_supplier_offers');
