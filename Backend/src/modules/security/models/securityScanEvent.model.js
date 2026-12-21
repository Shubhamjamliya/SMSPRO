import mongoose from 'mongoose';

/**
 * Someone opened a tag's public page. Kept for safety monitoring: the admin
 * sees who scanned what, when, from which device and where.
 *
 * Exact location comes only from the scanner's browser, with their permission;
 * `locationStatus` records whether they shared it. Blank (unassigned) QRs are
 * logged too, with no asset or owner.
 */
const SCAN_RETENTION_DAYS = 180;

const securityScanEventSchema = new mongoose.Schema(
  {
    tagId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', default: null, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null },
    tagState: { type: String, default: 'active' }, // tag status at scan time
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrg', default: null },
    orgMemberId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrgMember', default: null },
    ipHash: { type: String, default: '' },
    uaHash: { type: String, default: '' },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    device: { type: String, default: '' }, // "Android · Chrome"
    // Set when the scanner was signed in on this browser.
    scannerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null },
    locationStatus: { type: String, enum: ['pending', 'shared', 'denied', 'unavailable'], default: 'pending' },
    location: {
      lat: { type: Number, default: undefined },
      lng: { type: Number, default: undefined },
      accuracy: { type: Number, default: undefined },
      address: { type: String, default: undefined },
      at: { type: Date, default: undefined },
    },
    ownerNotifiedAt: { type: Date, default: null },
    // Many devices or far-apart places in a short time (see public.service → checkSuspicious).
    suspicious: { type: Boolean, default: false, index: true },
    suspiciousReason: { type: String, default: '' },
    // Masked call: the number the scanner gave to be connected to the owner.
    callRequests: {
      type: [{ phone: String, status: String, providerId: String, at: Date, _id: false }],
      default: undefined,
    },
    resultedInAlert: { type: Boolean, default: false },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

securityScanEventSchema.index({ at: 1 }, { expireAfterSeconds: SCAN_RETENTION_DAYS * 24 * 60 * 60 });
securityScanEventSchema.index({ assetId: 1, at: -1 });

export const SecurityScanEvent = mongoose.model('SecurityScanEvent', securityScanEventSchema, 'security_scan_events');
