import admin from 'firebase-admin';
import { config } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

/*
 * Phone OTP is delivered and checked by Firebase Authentication (a separate Firebase
 * project from the one used for push and realtime: FIREBASE_OTP_PROJECT_ID), switched
 * on with FIREBASE_OTP_ENABLED=true.
 *
 * The app sends the code with Firebase on the client. After the person types it,
 * Firebase hands the client an ID token for that phone number, and the client sends
 * that token here instead of the code. This file checks the token: signed by Google
 * for our OTP project, signed in by phone, recent, and for the same number that is
 * logging in.
 *
 * Verifying an ID token only needs the project id (Google's public keys are fetched
 * by the SDK), so no service account is required for this project.
 */

const APP_NAME = 'otp';
// A token is only accepted shortly after the SMS sign-in it came from.
const MAX_AUTH_AGE_SECONDS = 10 * 60;

export const isFirebaseOtpEnabled = () => config.firebaseOtpEnabled;

const getOtpApp = () => {
    const existing = admin.apps.find((app) => app?.name === APP_NAME);
    if (existing) return existing;
    return admin.initializeApp({ projectId: config.firebaseOtpProjectId }, APP_NAME);
};

const last10 = (value) => String(value || '').replace(/\D/g, '').slice(-10);

/**
 * @param {string} phone  the number the person is logging in with (any format)
 * @param {string} idToken  Firebase ID token from the client
 * @returns {Promise<{ valid: boolean, reason?: string }>}
 */
export const verifyFirebasePhoneToken = async (phone, idToken) => {
    if (!idToken || typeof idToken !== 'string') {
        return { valid: false, reason: 'Verify the OTP sent to your phone first' };
    }

    let decoded;
    try {
        decoded = await admin.auth(getOtpApp()).verifyIdToken(idToken);
    } catch (error) {
        logger.warn(`[OTP] Firebase token rejected: ${error.code || error.message}`);
        return { valid: false, reason: 'OTP verification failed or expired. Request a new OTP.' };
    }

    if (decoded.firebase?.sign_in_provider !== 'phone' || !decoded.phone_number) {
        return { valid: false, reason: 'OTP verification failed. Request a new OTP.' };
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!decoded.auth_time || nowSeconds - decoded.auth_time > MAX_AUTH_AGE_SECONDS) {
        return { valid: false, reason: 'OTP expired. Request a new OTP.' };
    }

    const wanted = last10(phone);
    if (!wanted || last10(decoded.phone_number) !== wanted) {
        logger.warn('[OTP] Firebase token phone does not match the login phone');
        return { valid: false, reason: 'OTP was verified for a different phone number' };
    }

    return { valid: true };
};
