import mongoose from 'mongoose';

export const VIDEO_CALL_STATUSES = ['ringing', 'accepted', 'declined', 'missed', 'cancelled', 'ended'];

/**
 * One live video call between a customer and the contractor who is visiting their site.
 *
 * `ringing`  the customer pressed call; the contractor has `ringExpiresAt` to answer
 * `accepted` both are in the Agora channel
 * `declined` / `missed`  the contractor did not take it — both count toward the two-strikes rule
 *            (see videoCall.service.js)
 * `cancelled` the customer hung up while it was still ringing — not counted against anyone
 * `ended`    a call that was answered and then finished
 */
const videoCallSchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'PackageRequest', required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContractorProfile', required: true, index: true },
    channel: { type: String, required: true },
    status: { type: String, enum: VIDEO_CALL_STATUSES, default: 'ringing', index: true },
    ringExpiresAt: { type: Date, required: true },
    answeredAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'construction_video_calls' },
);

export const ConstructionVideoCall = mongoose.models.ConstructionVideoCall
  || mongoose.model('ConstructionVideoCall', videoCallSchema);
