import mongoose from 'mongoose';
import { pickedAddonSchema } from './amcAddon.model.js';

export const AMC_SUBSCRIPTION_STATUSES = ['pending_payment', 'active', 'cancelled'];

const performerSchema = new mongoose.Schema(
  {
    role: { type: String, default: '', trim: true },
    id: { type: String, default: '' },
    name: { type: String, default: '', trim: true, maxlength: 120 },
  },
  { _id: false },
);

/**
 * One service the customer is entitled to, frozen at the moment they paid.
 *
 * `name`/`icon` are copied rather than looked up: the customer's "My plans" screen
 * must keep reading correctly if the office renames or retires the catalogue service
 * later. `visitsUsed` is the only field that changes after purchase.
 */
const entitlementSchema = new mongoose.Schema(
  {
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcSubcategory', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcCategory', required: true },
    name: { type: String, required: true, trim: true },
    icon: { type: String, default: 'wrench', trim: true },
    visitsTotal: { type: Number, required: true, min: 1 },
    visitsUsed: { type: Number, default: 0, min: 0 },
    /** Copied at purchase: what a contractor is paid per completed visit. Never sent to customers. */
    contractorAmount: { type: Number, default: 0, min: 0 },
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile', default: null },
    /** offering -> assigned, or needs_admin when nobody takes it; cancelled once refunded. */
    assignment: { type: String, enum: ['offering', 'assigned', 'needs_admin', 'cancelled'], default: 'offering' },
    assignedAt: { type: Date, default: null },
  },
  { _id: false },
);

/**
 * AmcSubscription — a customer's purchase: an AmcMembership, or one catalogue plan or inspection.
 *
 * Lifecycle: created `pending_payment` with a Razorpay order; the moment the payment
 * is VERIFIED it becomes `active`, `startsAt` is stamped and `endsAt` is startsAt plus
 * the membership's duration. There is deliberately no stored "expired" state: that is
 * `active` with `endsAt` in the past, worked out when it is read. A stored flag would
 * need a cron to flip it, and would be wrong between the deadline and the next run.
 *
 * Everything a customer bought — plan name, price, term and every service with its
 * visit allowance — is snapshotted here, so the membership can be edited or deleted
 * without touching anyone's paid cover.
 */
const amcSubscriptionSchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    /** Set for a membership; a single catalogue plan has `planId` instead. */
    membershipId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcMembership', default: null, index: true },
    planId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcPlan', default: null },
    bookingType: { type: String, enum: ['membership', 'plan', 'inspection'], default: 'membership', index: true },
    /** Set when the office cancels the booking. */
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: '', trim: true, maxlength: 300 },
    /** Inspections: when the customer wants the visit. The office may move it. */
    schedule: {
      mode: { type: String, enum: ['', 'instant', 'slot'], default: '' },
      at: { type: Date, default: null },
      windowHours: { type: Number, default: null },
    },
    /** What instant booking added to the price, and the contractor's part of it. Frozen at booking. */
    instant: {
      charge: { type: Number, default: 0, min: 0 },
      contractorShare: { type: Number, default: 0, min: 0 },
    },
    /** On a cover bought after an inspection: the inspection booking it came from. */
    inspectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcSubscription', default: null },
    /** On an inspection booking: the price the office sent afterwards. */
    quote: {
      status: { type: String, enum: ['none', 'sent', 'accepted', 'declined'], default: 'none' },
      /** The total: yearly cover + add-ons - the inspection fee if the office gave it back. */
      price: { type: Number, default: 0 },
      coverPrice: { type: Number, default: 0 },
      addons: { type: [pickedAddonSchema], default: [] },
      feeDiscount: { type: Number, default: 0 },
      note: { type: String, default: '', maxlength: 600 },
      sentAt: { type: Date, default: null },
      respondedAt: { type: Date, default: null },
      coverId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },

    /** One-time parts or work bought with this cover; the contractor is paid for them with the first visit. */
    addons: { type: [pickedAddonSchema], default: [] },
    addonPayoutVisitId: { type: mongoose.Schema.Types.ObjectId, default: null },

    plan: {
      name: { type: String, required: true, trim: true },
      tier: { type: String, default: 'other', trim: true },
      tagline: { type: String, default: '', trim: true },
      durationMonths: { type: Number, required: true, min: 1 },
      price: { type: Number, required: true, min: 0 },
      mrp: { type: Number, default: null },
      advanceAmount: { type: Number, default: 0 },
      balanceMode: { type: String, enum: ['per_visit', 'at_end'], default: 'per_visit' },
    },
    services: { type: [entitlementSchema], default: [] },

    status: { type: String, enum: AMC_SUBSCRIPTION_STATUSES, default: 'pending_payment', index: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null, index: true },

    contact: {
      name: { type: String, default: '', trim: true },
      phone: { type: String, default: '', trim: true },
    },
    /** Where the visits happen. */
    site: {
      address: { type: String, default: '', trim: true },
      landmark: { type: String, default: '', trim: true },
      area: { type: String, default: '', trim: true },
      city: { type: String, default: '', trim: true },
      state: { type: String, default: '', trim: true },
      pincode: { type: String, default: '', trim: true },
      location: {
        type: { type: String, enum: ['Point'], default: undefined },
        coordinates: { type: [Number], default: undefined },
      },
    },

    payment: {
      status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
      amount: { type: Number, required: true, min: 0 },
      gateway: { type: String, default: '' },
      gatewayOrderId: { type: String, default: '' },
      gatewayPaymentId: { type: String, default: '' },
      paidAt: { type: Date, default: null },
      paymentRecordId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },

    /** What is still to be paid after the advance: one row per visit, or one for the end. */
    dues: {
      type: [{
        kind: { type: String, enum: ['visit', 'end'], required: true },
        visitId: { type: mongoose.Schema.Types.ObjectId, default: null },
        subcategoryId: { type: mongoose.Schema.Types.ObjectId, default: null },
        label: { type: String, default: '' },
        amount: { type: Number, required: true, min: 0 },
        status: { type: String, enum: ['due', 'paid', 'cancelled'], default: 'due' },
        gatewayOrderId: { type: String, default: '' },
        gatewayPaymentId: { type: String, default: '' },
        paidAt: { type: Date, default: null },
      }],
      default: [],
    },

    /** Jobs offered to contractors, and what each one did with it. */
    offers: {
      type: [{
        contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile', required: true },
        subcategoryIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
        /** 'all' = every service together, to someone who does them all; 'single' = one service;
         *  'office' = the office picked this contractor, who still accepts or rejects. */
        stage: { type: String, enum: ['all', 'single', 'office'], required: true },
        status: { type: String, enum: ['pending', 'accepted', 'rejected', 'expired', 'closed'], default: 'pending' },
        sentAt: { type: Date, default: Date.now },
        expiresAt: { type: Date, required: true },
        respondedAt: { type: Date, default: null },
      }],
      default: [],
    },

    /** Money returned to the customer's wallet for a service no contractor could take. */
    refunds: {
      type: [{
        subcategoryId: { type: mongoose.Schema.Types.ObjectId, required: true },
        serviceName: { type: String, default: '' },
        amount: { type: Number, required: true, min: 0 },
        advancePart: { type: Number, default: 0 },
        reason: { type: String, default: '', maxlength: 300 },
        by: { type: performerSchema, default: null },
        at: { type: Date, default: Date.now },
        walletTransactionId: { type: String, default: '' },
        _id: false,
      }],
      default: [],
    },

    /**
     * Every time the office records a visit as used (or undoes one). The counters on
     * `services` are the truth; this is the trail that explains them.
     */
    visitLog: {
      type: [{
        subcategoryId: { type: mongoose.Schema.Types.ObjectId, required: true },
        serviceName: { type: String, default: '' },
        action: { type: String, enum: ['used', 'undone'], required: true },
        note: { type: String, default: '', trim: true, maxlength: 300 },
        by: { type: performerSchema, default: null },
        at: { type: Date, default: Date.now },
        _id: false,
      }],
      default: [],
    },
  },
  { collection: 'amc_subscriptions', timestamps: true },
);

amcSubscriptionSchema.index({ customerId: 1, createdAt: -1 });
amcSubscriptionSchema.index({ status: 1, endsAt: 1 });
amcSubscriptionSchema.index({ 'offers.contractorId': 1, 'offers.status': 1 });
amcSubscriptionSchema.index({ 'services.assignment': 1 });
// One Razorpay payment can activate one subscription, ever. Partial so the many
// unpaid ones (empty id) do not collide with each other.
amcSubscriptionSchema.index(
  { 'payment.gatewayPaymentId': 1 },
  { unique: true, partialFilterExpression: { 'payment.gatewayPaymentId': { $type: 'string', $gt: '' } } },
);

export const AmcSubscription = mongoose.models.AmcSubscription
  || mongoose.model('AmcSubscription', amcSubscriptionSchema, 'amc_subscriptions');
