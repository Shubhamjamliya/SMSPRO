import mongoose from 'mongoose';

/**
 * Everything that happens to a member at the organisation, one row each:
 * gate in/out, pickup (approved or refused), bus board/alight, and emergencies
 * raised from the public scan page of their ID card.
 */
export const ORG_EVENT_TYPES = ['in', 'out', 'pickup', 'pickup_denied', 'bus_board', 'bus_alight', 'emergency'];

const securityOrgEventSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrg', required: true, index: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrgMember', required: true, index: true },
    type: { type: String, enum: ORG_EVENT_TYPES, required: true },
    day: { type: String, required: true }, // YYYY-MM-DD in India time, for daily reports
    at: { type: Date, default: Date.now },
    byUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null }, // staff / driver
    busId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrgBus', default: null },
    pickedBy: { name: String, phone: String, relation: String },
    note: { type: String, default: '' },
    // Emergencies from the scan page.
    location: { lat: Number, lng: Number, accuracy: Number, at: Date },
    trail: { type: [{ lat: Number, lng: Number, accuracy: Number, at: Date, _id: false }], default: undefined },
    ipHash: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
  },
  { versionKey: false },
);

securityOrgEventSchema.index({ orgId: 1, day: 1, type: 1 });
securityOrgEventSchema.index({ memberId: 1, at: -1 });

export const SecurityOrgEvent = mongoose.model('SecurityOrgEvent', securityOrgEventSchema, 'security_org_events');
