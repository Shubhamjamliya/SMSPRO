import mongoose from 'mongoose';

/**
 * The QR itself. An asset has exactly one `active` or `paused` tag at a time;
 * rotating revokes the old code so a lost or copied sticker goes inert at once.
 *
 * Admin-printed QRs (`batchId` set) start `unassigned`, with no asset or owner.
 * A user claims one by scanning it and linking an item, vehicle or family member
 * (straight to `active`), or by asking for it as their personal QR, which keeps
 * it `reserved` until an admin decides the SecurityRegistration. A claimed
 * batch QR is never unlinked; the owner can only edit the details behind it.
 */
const securityTagSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', default: null, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null, index: true },
    status: { type: String, enum: ['unassigned', 'reserved', 'active', 'paused', 'revoked'], default: 'active', index: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityQrBatch', default: null, index: true },
    // The personal-QR request holding a `reserved` tag.
    registrationId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityRegistration', default: null },
    claimedAt: { type: Date, default: null },
    // A school/office ID card: the QR belongs to an org member, not to an asset.
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrg', default: null, index: true },
    orgMemberId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrgMember', default: null },
    /**
     * Admin approval. A new QR stays 'pending' (no QR shown to the owner, scans
     * look inactive) until an admin approves it. No schema default on purpose:
     * tags issued before approval existed have no value and count as approved,
     * and a default would flip them to pending the first time one is saved.
     */
    review: {
      status: { type: String, enum: ['pending', 'approved', 'rejected'] },
      note: { type: String, default: undefined },
      at: { type: Date, default: undefined },
      by: { type: mongoose.Schema.Types.ObjectId, default: undefined },
    },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', default: null },
    revokedReason: { type: String, default: '' },
    printedAt: { type: Date, default: null },
    lastScannedAt: { type: Date, default: null },
    scanCount: { type: Number, default: 0 },
    alertCount: { type: Number, default: 0 },
    spamCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

securityTagSchema.index({ 'review.status': 1, createdAt: -1 });

/** Missing review = issued before approval existed = approved. */
export const isTagApproved = (tag) => !tag?.review?.status || tag.review.status === 'approved';

export const SecurityTag = mongoose.model('SecurityTag', securityTagSchema, 'security_tags');
