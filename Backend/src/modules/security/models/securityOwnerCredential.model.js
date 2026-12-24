import mongoose from 'mongoose';

/**
 * Owner Recovery Login for the anti-theft radar. Set when the user registers
 * their personal QR, used from someone else's phone after their own phone is
 * stolen: they scan their own QR and sign in with email + password.
 * There is no OTP on purpose — the SIM and the email app may be in the stolen phone.
 *
 * Brute force: 5 wrong passwords in a row lock the login for 15 minutes.
 * `lostMode`: the owner marked their phone lost on the radar.
 */
export const RECOVERY_MAX_ATTEMPTS = 5;
export const RECOVERY_LOCK_MS = 15 * 60 * 1000;

const securityOwnerCredentialSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, unique: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    lostMode: {
      on: { type: Boolean, default: false },
      since: { type: Date, default: null },
    },
  },
  { timestamps: true },
);

export const SecurityOwnerCredential = mongoose.model(
  'SecurityOwnerCredential',
  securityOwnerCredentialSchema,
  'security_owner_credentials',
);
