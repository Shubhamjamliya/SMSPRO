import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

const CASH_PAYMENT_STATUSES = [
  'pending_admin_approval',
  // AMC: the customer hands the cash to the contractor, who confirms it with the customer's OTP.
  'pending_otp',
  // Legacy: raised before the office took over cash confirmation. Admin can still act on them.
  'pending_contractor_approval',
  'approved',
  'rejected',
  'cancelled',
];

const cashPaymentRequestSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConstructionProject',
      required: true,
      index: true,
    },
    stageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProjectStage',
      default: null,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodUser',
      required: true,
      index: true,
    },
    contractorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ContractorProfile',
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 1,
    },

    commissionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commissionPercent: {
      type: Number,
      default: 0,
      min: 0,
    },

    walletTransactionReference: {
      type: String,
      trim: true,
      default: '',
    },

    /** 'office' = the office confirms it (Construction); 'contractor_otp' = the contractor, with the customer's OTP (AMC). */
    mode: { type: String, enum: ['office', 'contractor_otp'], default: 'office' },
    /** The code the customer reads out. Never returned except to the customer who owns the request. */
    otp: {
      code: { type: String, select: false, default: undefined },
      expiresAt: { type: Date, default: null },
      attempts: { type: Number, default: 0, min: 0 },
    },
    /** Who actually received the cash, once confirmed: the contractor, or (office mode) the office. */
    collectedBy: { type: String, enum: ['contractor', 'office', ''], default: '' },

    status: {
      type: String,
      enum: CASH_PAYMENT_STATUSES,
      default: 'pending_admin_approval',
      index: true,
    },

    /** Cash is handed to the office; an admin confirms it was received. */
    adminApprovedAt: { type: Date, default: null },
    adminApprovedBy: { type: actionPerformerSchema, default: null },
    /** Receipt / reference the admin noted when confirming (optional). */
    receiptReference: { type: String, trim: true, default: '', maxlength: 120 },

    contractorApprovedAt: {
      type: Date,
      default: null,
    },
    contractorApprovedBy: {
      type: actionPerformerSchema,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },

    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
  },
  {
    collection: 'construction_cash_payments',
    timestamps: true,
  },
);

cashPaymentRequestSchema.index({ projectId: 1, status: 1, createdAt: -1 });
cashPaymentRequestSchema.index({ contractorId: 1, status: 1, createdAt: -1 });

export const CashPaymentRequest =
  mongoose.models.CashPaymentRequest ||
  mongoose.model('CashPaymentRequest', cashPaymentRequestSchema, 'construction_cash_payments');

export const CASH_PAYMENT_STATUS_VALUES = CASH_PAYMENT_STATUSES;
