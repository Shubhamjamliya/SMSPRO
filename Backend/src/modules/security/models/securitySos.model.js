import mongoose from 'mongoose';

/**
 * SOS: the user held both volume buttons (or pressed "Send SOS" in the app).
 * Every active family link, in either direction, gets the alert and can follow
 * the live location until the user taps "I'm safe".
 *
 * One active SOS per user: a second trigger while one is open returns the open
 * one, so a shaky hand or a network retry never sends the family two alarms.
 */
export const SOS_TRAIL_MAX = 720; // ~2 h at one point every 10 s

const pointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracyM: { type: Number, default: null },
    at: { type: Date, required: true },
  },
  { _id: false },
);

const securitySosSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    status: { type: String, enum: ['active', 'resolved'], default: 'active', index: true },
    trigger: { type: String, enum: ['volume_keys', 'button'], default: 'button' },
    recipientIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser' }],
    lastLocation: { type: pointSchema, default: null },
    trail: { type: [pointSchema], default: [] },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

securitySosSchema.index({ recipientIds: 1, status: 1 });
securitySosSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' }, name: 'one_active_sos_per_user' },
);

export const SecuritySos = mongoose.model('SecuritySos', securitySosSchema, 'security_sos');

/**
 * The phone's background service can't use the user's JWT (it expires and is
 * refreshed only by the JS app), so arming SOS issues a long-lived device key.
 * Only its hash is stored; disarming or logging out revokes it.
 */
const securitySosKeySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, unique: true },
    keyHash: { type: String, required: true, unique: true },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const SecuritySosKey = mongoose.model('SecuritySosKey', securitySosKeySchema, 'security_sos_keys');
