import mongoose from 'mongoose';
import { pickedAddonSchema } from './amcAddon.model.js';

export const MEMBERSHIP_VISIT_STATUSES = ['pending', 'scheduled', 'in_progress', 'completed', 'cancelled'];

/**
 * One visit of one service on a bought membership. All of them are created when the advance is
 * paid, without a date; the office sets the dates. The assigned contractor starts a visit with
 * the customer's OTP and a "before" photo, and completes it with an "after" photo.
 */
const amcMembershipVisitSchema = new mongoose.Schema(
  {
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcSubscription', required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, required: true },
    serviceName: { type: String, default: '' },
    planName: { type: String, default: '' },
    sequence: { type: Number, required: true, min: 1 },
    totalForService: { type: Number, required: true, min: 1 },
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile', default: null, index: true },

    date: { type: Date, default: null, index: true },
    status: { type: String, enum: MEMBERSHIP_VISIT_STATUSES, default: 'pending', index: true },

    /** Shown only to the customer; the contractor types it in to start. */
    otp: {
      code: { type: String, select: false, default: undefined },
      attempts: { type: Number, default: 0, min: 0 },
    },
    beforePhotos: { type: [String], default: [] },
    afterPhotos: { type: [String], default: [] },
    note: { type: String, default: '', trim: true, maxlength: 1000 },
    /** Inspection visits: what the contractor says is needed. */
    addons: { type: [pickedAddonSchema], default: [] },
    /** The contractor needs something that is not in the add-on list, so the office prices it. */
    needsOffice: { type: Boolean, default: false },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    completedByRole: { type: String, enum: ['', 'CONTRACTOR', 'ADMIN'], default: '' },

    payout: {
      amount: { type: Number, default: 0 },
      status: { type: String, enum: ['none', 'paying', 'paid', 'failed'], default: 'none' },
      transactionId: { type: String, default: '' },
    },
  },
  { collection: 'amc_membership_visits', timestamps: true },
);

amcMembershipVisitSchema.index({ subscriptionId: 1, subcategoryId: 1, sequence: 1 }, { unique: true });
amcMembershipVisitSchema.index({ contractorId: 1, status: 1, date: 1 });

export const AmcMembershipVisit = mongoose.models.AmcMembershipVisit
  || mongoose.model('AmcMembershipVisit', amcMembershipVisitSchema, 'amc_membership_visits');
