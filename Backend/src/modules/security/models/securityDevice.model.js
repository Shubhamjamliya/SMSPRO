import mongoose from 'mongoose';

/**
 * A phone with the SMSPRO app, for the anti-theft radar. The app reports its
 * battery and location here (when opened, and silently when the owner taps
 * "Ping location" on the radar). The radar shows the last report when the
 * phone is off or offline.
 */
const pointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracyM: { type: Number, default: null },
    source: { type: String, enum: ['gps', 'network', 'unknown'], default: 'unknown' },
    at: { type: Date, required: true },
  },
  { _id: false },
);

const securityDeviceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    deviceId: { type: String, required: true, trim: true }, // the app's install id
    platform: { type: String, enum: ['android', 'ios', 'web', 'unknown'], default: 'unknown' },
    model: { type: String, trim: true, default: '' },
    battery: { type: Number, default: null }, // 0–100
    charging: { type: Boolean, default: null },
    network: { type: String, trim: true, default: '' }, // "wifi", "cellular", …
    lastLocation: { type: pointSchema, default: null },
    lastSyncAt: { type: Date, default: null },
    lastPingAt: { type: Date, default: null },
  },
  { timestamps: true },
);

securityDeviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true });

export const SecurityDevice = mongoose.model('SecurityDevice', securityDeviceSchema, 'security_devices');

/** The radar's movement trail. Deleted after 30 days. */
export const DEVICE_TRAIL_RETENTION_DAYS = 30;

const securityDeviceTrailSchema = new mongoose.Schema(
  {
    deviceRef: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityDevice', required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracyM: { type: Number, default: null },
    source: { type: String, default: 'unknown' },
    at: { type: Date, required: true },
  },
  { versionKey: false },
);

securityDeviceTrailSchema.index({ deviceRef: 1, at: -1 });
securityDeviceTrailSchema.index({ at: 1 }, { expireAfterSeconds: DEVICE_TRAIL_RETENTION_DAYS * 24 * 60 * 60 });

export const SecurityDeviceTrail = mongoose.model('SecurityDeviceTrail', securityDeviceTrailSchema, 'security_device_trail');
