import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';
import { Counter } from '../../../core/models/counter.model.js';

/**
 * SupplierOrder — the company buying material from one supplier, for one job.
 *
 *   draft -> sent -> confirmed -> dispatched -> delivered
 *   rejected (the supplier said no) or cancelled (the office stopped it) at any point before delivered
 *
 * The office may skip a step: a shop that simply turns up with the goods was never "dispatched".
 *
 * Buying prices live only here. They are for the office: no customer or contractor answer carries them.
 * Payments are a RECORD of money the office sent outside the app. They never touch a wallet, a hold
 * or the project's payment ledger.
 */
export const ORDER_STATUSES = ['draft', 'sent', 'confirmed', 'dispatched', 'delivered', 'rejected', 'cancelled'];
/** With the supplier: placed, and not finished either way. */
export const OPEN_ORDER_STATUSES = ['sent', 'confirmed', 'dispatched'];
export const DEAD_ORDER_STATUSES = ['rejected', 'cancelled'];

const orderItemSchema = new mongoose.Schema(
  {
    /** Position of the line in the quotation (project) or the booking (customer) it was ordered for. */
    line: { type: Number, required: true, min: 0 },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    brand: { type: String, default: '', trim: true, maxlength: 80 },
    specification: { type: String, default: '', trim: true, maxlength: 200 },
    unit: { type: String, default: '', trim: true, maxlength: 60 },
    quantity: { type: Number, required: true, min: 0 },
    /** Rupees per unit, before GST. */
    buyRate: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    /** Usable quantity that arrived. Null until delivered; what is short or damaged can be ordered again. */
    received: { type: Number, default: null, min: 0 },
    damaged: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    paidAt: { type: Date, required: true },
    method: { type: String, default: '', trim: true, maxlength: 40 },
    reference: { type: String, default: '', trim: true, maxlength: 120 },
    by: { type: actionPerformerSchema, default: null },
    /** A wrong entry is struck out with a reason, never removed. */
    voidedAt: { type: Date, default: null },
    voidReason: { type: String, default: '', trim: true, maxlength: 300 },
    voidedBy: { type: actionPerformerSchema, default: null },
    /** Credited to the supplier's wallet by the server, not money the office sent. */
    wallet: { type: Boolean, default: false },
  },
);

const supplierOrderSchema = new mongoose.Schema(
  {
    number: { type: String, unique: true, sparse: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialSupplier', required: true, index: true },
    /** As they were when the order was made. */
    supplier: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      gstNumber: { type: String, default: '' },
    },
    sourceType: { type: String, enum: ['project', 'material_request'], required: true },
    sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    /** "PRJ000012" or "#A1B2C3": what the office calls the job. */
    sourceLabel: { type: String, default: '' },

    items: { type: [orderItemSchema], validate: [(v) => v.length > 0, 'An order needs at least one item'] },
    subtotal: { type: Number, required: true, min: 0 },
    transportCharge: { type: Number, default: 0, min: 0 },
    gstPercent: { type: Number, default: 0, min: 0, max: 28 },
    gstAmount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    /** Why more was ordered than the job still needed. Empty when it was not. */
    overOrderReason: { type: String, default: '', trim: true, maxlength: 300 },

    /** Made from a supplier's own price on a booking: it goes out by itself, and moves on if they decline. */
    auto: { type: Boolean, default: false },
    /** Area and city only: all a supplier sees in their app until they accept. */
    deliveryArea: { type: String, default: '', trim: true, maxlength: 200 },
    deliveryAddress: { type: String, default: '', trim: true, maxlength: 600 },
    siteContact: { type: String, default: '', trim: true, maxlength: 200 },
    deliveryDate: { type: Date, default: null },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    /** The office's order terms when it was sent. */
    terms: { type: String, default: '', trim: true },

    status: { type: String, enum: ORDER_STATUSES, default: 'draft', index: true },
    statusHistory: {
      type: [new mongoose.Schema({
        status: String,
        note: { type: String, default: '' },
        at: { type: Date, default: Date.now },
        by: { type: actionPerformerSchema, default: null },
      }, { _id: false })],
      default: [],
    },
    dispatchNote: { type: String, default: '', trim: true, maxlength: 300 },

    receipt: {
      type: new mongoose.Schema({
        at: { type: Date, default: null },
        byRole: { type: String, enum: ['contractor', 'office', 'supplier'], default: 'office' },
        by: { type: actionPerformerSchema, default: null },
        reason: { type: String, default: '', trim: true, maxlength: 120 },
        note: { type: String, default: '', trim: true, maxlength: 1000 },
        photos: { type: [String], default: [] },
        /** Why the office confirmed without the customer's delivery code. */
        overrideReason: { type: String, default: '', trim: true, maxlength: 300 },
      }, { _id: false }),
      default: null,
    },
    /** Fixed when the order is placed. The code is shown to the customer and nobody else. */
    deliveryOtp: {
      required: { type: Boolean, default: false },
      code: { type: String, select: false, default: undefined },
      attempts: { type: Number, default: 0, min: 0 },
    },
    /** Fixed at delivery: paid through the wallet, and from when it may be taken out. */
    walletEligible: { type: Boolean, default: false, index: true },
    walletAvailableAt: { type: Date, default: null },
    /** The customer's complaint about this delivery. An open one holds the money. */
    complaint: {
      status: { type: String, enum: ['', 'open', 'upheld', 'dismissed'], default: '' },
      text: { type: String, default: '', trim: true, maxlength: 500 },
      at: { type: Date, default: null },
      resolution: { type: String, default: '', trim: true, maxlength: 500 },
      resolvedAt: { type: Date, default: null },
      resolvedBy: { type: actionPerformerSchema, default: null },
    },
    /** The supplier's own bills for this order. */
    bills: {
      type: [new mongoose.Schema({
        url: { type: String, required: true, trim: true, maxlength: 1000 },
        at: { type: Date, default: Date.now },
        byRole: { type: String, enum: ['supplier', 'office'], default: 'office' },
      })],
      default: [],
    },
    payments: { type: [paymentSchema], default: [] },

    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'construction_supplier_orders', timestamps: true },
);

supplierOrderSchema.index({ sourceType: 1, sourceId: 1, createdAt: 1 });
supplierOrderSchema.index({ status: 1, createdAt: -1 });

supplierOrderSchema.pre('save', async function assignNumber() {
  if (!this.isNew || this.number) return;
  const counter = await Counter.findOneAndUpdate(
    { model: 'ConstructionSupplierOrder' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true },
  );
  this.number = `SO${String(counter.seq).padStart(6, '0')}`;
});

export const SupplierOrder = mongoose.models.SupplierOrder
  || mongoose.model('SupplierOrder', supplierOrderSchema, 'construction_supplier_orders');
