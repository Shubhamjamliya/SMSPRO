import mongoose from 'mongoose';

/**
 * A request for a personal QR. Every personal QR needs an admin's approval.
 *
 *  - source 'scan': someone scanned a blank printed QR and asked for it as their
 *    own, often before they had an account. The tag is held `reserved` meanwhile.
 *  - source 'app':  a signed-in user asked from the app; on approval a fresh QR
 *    is issued for them.
 *
 * The phone is OTP-verified (scan) or the account's own (app). When it has no
 * account yet, approval waits for them: the QR is linked the first time someone
 * signs in with that number and opens QR Security.
 */
export const REGISTRATION_STATUSES = ['pending', 'approved', 'rejected'];

const securityRegistrationSchema = new mongoose.Schema(
  {
    regNo: { type: String, required: true, unique: true },
    source: { type: String, enum: ['scan', 'app'], required: true },
    tagId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', default: null },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, index: true }, // last 10 digits
    address: { type: String, required: true, trim: true },
    // Where the address was pinned on the map (scan page). Null when typed without the map.
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    // A trusted person's number (last 10 digits). Their SOS also goes here. Required on the scan page.
    trustedPhone: { type: String, default: '' },
    // Owner Recovery Login (anti-theft radar), saved for the owner on approval.
    email: { type: String, trim: true, lowercase: true, default: '' },
    passwordHash: { type: String, default: '', select: false },
    status: { type: String, enum: REGISTRATION_STATUSES, default: 'pending', index: true },
    reviewNote: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', default: null },
    // Who submitted it, for the admin's review.
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true },
);

securityRegistrationSchema.index({ status: 1, createdAt: -1 });

export const SecurityRegistration = mongoose.model('SecurityRegistration', securityRegistrationSchema, 'security_registrations');
