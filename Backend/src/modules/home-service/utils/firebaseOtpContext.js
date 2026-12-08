const { AsyncLocalStorage } = require('async_hooks');

/*
 * Phone OTP through Firebase for Home Service logins.
 *
 * When FIREBASE_OTP_ENABLED=true (with FIREBASE_OTP_PROJECT_ID), the app sends the SMS with Firebase and, after
 * the person types the code, posts the Firebase ID token as `firebaseToken` alongside
 * the usual fields. This middleware checks that token once per request (with the
 * shared SMSPRO verifier, core/otp/firebasePhoneOtp.js) and keeps the result for the
 * rest of the request, so verifyOTP() in redisOtp.util can answer from it without every
 * controller having to pass the token through.
 */
const store = new AsyncLocalStorage();

// Same switch as config.firebaseOtpEnabled in config/env.js.
const isFirebaseOtpOn = () =>
  process.env.FIREBASE_OTP_ENABLED === 'true' && Boolean(process.env.FIREBASE_OTP_PROJECT_ID);

const last10 = (value) => String(value || '').replace(/\D/g, '').slice(-10);

const firebaseOtpMiddleware = async (req, res, next) => {
  const token = req.body?.firebaseToken;
  if (!isFirebaseOtpOn() || !token) return next();

  let context;
  try {
    const { verifyFirebasePhoneToken } = await import('../../../core/otp/firebasePhoneOtp.js');
    const result = await verifyFirebasePhoneToken(req.body?.phone, token);
    context = result.valid
      ? { verifiedPhone: last10(req.body?.phone) }
      : { error: result.reason };
  } catch (error) {
    context = { error: 'OTP verification failed. Request a new OTP.' };
  }
  return store.run(context, next);
};

/** The 10-digit number Firebase verified for this request, or null. */
const getFirebaseVerifiedPhone = () => store.getStore()?.verifiedPhone || null;
const getFirebaseOtpError = () => store.getStore()?.error || null;

module.exports = {
  isFirebaseOtpOn,
  firebaseOtpMiddleware,
  getFirebaseVerifiedPhone,
  getFirebaseOtpError,
};
