import mongoose from 'mongoose';

/**
 * A run of blank QRs an admin generated to print or share. The tags themselves
 * live in SecurityTag with `batchId` pointing here.
 */
const securityQrBatchSchema = new mongoose.Schema(
  {
    batchNo: { type: String, required: true, unique: true },
    count: { type: Number, required: true, min: 1 },
    note: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, default: null },
    createdByName: { type: String, default: '' },
    downloads: { type: Number, default: 0 },
  },
  { timestamps: true },
);

securityQrBatchSchema.index({ createdAt: -1 });

export const SecurityQrBatch = mongoose.model('SecurityQrBatch', securityQrBatchSchema, 'security_qr_batches');
