import mongoose from 'mongoose';

/**
 * Admin-tunable limits and switches. The limits are also the hook for a future
 * paid plan: a subscription would just raise them per user.
 */
const securitySettingsSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'default', unique: true },
    limits: {
      maxAssetsPerUser: { type: Number, default: 20, min: 1, max: 500 },
      maxDriversPerOwner: { type: Number, default: 5, min: 0, max: 50 },
      maxAlertsPerTagPerHour: { type: Number, default: 6, min: 1, max: 100 },
      maxSmsPerOwnerPerDay: { type: Number, default: 10, min: 0, max: 200 },
    },
    channels: {
      sms: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: true },
    },
    /**
     * Number masking. On: the scan page never shows the owner's number; the
     * Call button rings the scanner and bridges them to the owner through the
     * telephony provider (security.config → masking). Off: the real number.
     */
    masking: {
      enabled: { type: Boolean, default: false },
    },
    publicPage: {
      brandName: { type: String, default: 'SMSPRO QR Security', maxlength: 60 },
      supportText: {
        type: String,
        default: "The owner's phone number stays private. They are notified instantly.",
        maxlength: 200,
      },
    },
  },
  { timestamps: true },
);

export const SecuritySettings = mongoose.model('SecuritySettings', securitySettingsSchema, 'security_settings');
