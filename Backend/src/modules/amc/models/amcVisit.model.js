import mongoose from 'mongoose';

export const AMC_VISIT_STATUSES = ['scheduled', 'completed', 'cancelled'];

const performerSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['CONTRACTOR', 'ADMIN', 'SYSTEM'], default: 'SYSTEM' },
    id: { type: String, default: '' },
    name: { type: String, default: '', trim: true, maxlength: 120 },
  },
  { _id: false },
);

/**
 * AmcVisit — one scheduled maintenance visit of a running AMC contract.
 *
 * A contract with "4 visits" gets four of these when the contractor confirms it, spread evenly
 * over the term. Every party sees the same rows: the customer when to expect someone, the
 * contractor where to go, the office what is coming and what is overdue.
 *
 * Site and plan details are copied here so lists never need to join back to the booking.
 */
const amcVisitSchema = new mongoose.Schema(
  {
    packageRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'PackageRequest', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionProject', default: null, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile', required: true, index: true },

    planName: { type: String, default: '', trim: true },
    serviceTypeName: { type: String, default: '', trim: true },
    site: {
      address: { type: String, default: '', trim: true },
      area: { type: String, default: '', trim: true },
      city: { type: String, default: '', trim: true },
    },

    /** 1-based position in the contract, and how many there are in total. */
    sequence: { type: Number, required: true, min: 1 },
    totalVisits: { type: Number, required: true, min: 1 },

    dueDate: { type: Date, required: true, index: true },
    status: { type: String, enum: AMC_VISIT_STATUSES, default: 'scheduled', index: true },

    /**
     * The customer reads this out when the contractor arrives; the contractor types it in to START the
     * visit. Only ever shown to the customer. `startedAt` is set once it matches.
     */
    otp: {
      code: { type: String, select: false, default: undefined },
      attempts: { type: Number, default: 0, min: 0 },
    },
    startedAt: { type: Date, default: null },
    /** How far along the visit is, 0–100. A visit counts as done (and pays) at 100. */
    progress: { type: Number, default: 0, min: 0, max: 100 },

    completedAt: { type: Date, default: null },
    completedBy: { type: performerSchema, default: null },
    contractorNote: { type: String, default: '', trim: true, maxlength: 1000 },
    photos: { type: [String], default: [] },

    rescheduleHistory: {
      type: [{
        from: { type: Date, required: true },
        to: { type: Date, required: true },
        reason: { type: String, default: '', trim: true, maxlength: 300 },
        by: { type: performerSchema, default: null },
        at: { type: Date, default: Date.now },
        _id: false,
      }],
      default: [],
    },

    /** Set once the "visit is tomorrow" reminder has gone, so it is sent only once per date. */
    reminderSentFor: { type: Date, default: null },
  },
  { collection: 'amc_visits', timestamps: true },
);

amcVisitSchema.index({ packageRequestId: 1, sequence: 1 }, { unique: true });
amcVisitSchema.index({ status: 1, dueDate: 1 });

export const AmcVisit = mongoose.models.AmcVisit
  || mongoose.model('AmcVisit', amcVisitSchema, 'amc_visits');
