import mongoose from 'mongoose';

/**
 * An office visitor. Reception registers them; they get a pass with a QR
 * (`token`) that is valid until `validUntil` or check-out, whichever is first.
 * Security at any door scans it to see whether it is still valid.
 */
const securityVisitorSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrg', required: true, index: true },
    passNo: { type: String, required: true, unique: true },
    token: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true },
    company: { type: String, trim: true, default: '' },
    purpose: { type: String, trim: true, default: '' },
    hostMemberId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrgMember', default: null },
    hostName: { type: String, trim: true, default: '' },
    photoUrl: { type: String, default: '' },
    validUntil: { type: Date, required: true },
    checkedInAt: { type: Date, default: Date.now },
    checkedOutAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null },
  },
  { timestamps: true },
);

securityVisitorSchema.index({ orgId: 1, checkedInAt: -1 });

export const SecurityVisitor = mongoose.model('SecurityVisitor', securityVisitorSchema, 'security_visitors');
