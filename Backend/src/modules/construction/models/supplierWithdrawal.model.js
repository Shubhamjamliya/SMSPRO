import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * SupplierWithdrawal — a supplier asking for wallet money, which the office pays to their bank by hand.
 *
 *   requested -> approved -> paid        rejected from either of the first two
 *
 * There is no stored wallet balance: it is the wallet credits on the supplier's orders less these rows
 * (supplierWallet.service.js), so the two cannot drift apart.
 */
export const OPEN_WITHDRAWAL_STATUSES = ['requested', 'approved'];

const supplierWithdrawalSchema = new mongoose.Schema(
  {
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialSupplier', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['requested', 'approved', 'paid', 'rejected'], default: 'requested', index: true },
    /** The bank details the office had checked when it approved. A later change sends it back. */
    approvedBankKey: { type: String, default: '' },
    /** Where the money went, as it was when the office said it paid. */
    paidTo: {
      accountName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifsc: { type: String, default: '' },
      upi: { type: String, default: '' },
    },
    reference: { type: String, default: '', trim: true, maxlength: 120 },
    rejectionReason: { type: String, default: '', trim: true, maxlength: 300 },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: actionPerformerSchema, default: null },
    paidAt: { type: Date, default: null },
    paidBy: { type: actionPerformerSchema, default: null },
    rejectedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'construction_supplier_withdrawals', timestamps: true },
);

/** One unfinished request per supplier, so a double tap cannot take the same money twice. */
supplierWithdrawalSchema.index(
  { supplierId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: OPEN_WITHDRAWAL_STATUSES } }, name: 'one_open_withdrawal' },
);

export const SupplierWithdrawal = mongoose.models.SupplierWithdrawal
  || mongoose.model('SupplierWithdrawal', supplierWithdrawalSchema, 'construction_supplier_withdrawals');
