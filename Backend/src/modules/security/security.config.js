import crypto from 'crypto';
import { config } from '../../config/env.js';

/**
 * QR Security settings that come from the environment rather than the admin
 * panel: secrets, provider credentials, and the public URL printed on stickers.
 *
 * Everything optional degrades gracefully. With no SMS or WhatsApp credentials
 * the alert still reaches the owner by push, inbox and socket; the channel is
 * simply recorded as `skipped`.
 */

const trimSlash = (value) => String(value || '').trim().replace(/\/+$/, '');

/**
 * The site printed QRs point at, cleaned of common env mistakes so a sticker
 * never carries a broken link: a port typed after a slash
 * ("https://site.com/:5173" — this put "/:5173/s/CODE" on real stickers),
 * stray slashes, or a missing scheme. Keeps a real sub-path such as "/app".
 */
const cleanBaseUrl = (value) => {
  let raw = trimSlash(value);
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const url = new URL(raw);
    const path = url.pathname
      .split('/')
      .filter((seg) => seg && !/^:\d*$/.test(seg))
      .join('/');
    return `${url.origin}${path ? `/${path}` : ''}`;
  } catch {
    return raw;
  }
};

export const securityConfig = {
  /**
   * The base of every printed QR. Keep it SHORT — a shorter URL makes a less
   * dense QR, which scans more reliably from a dirty windscreen. Changing it
   * after stickers are printed breaks those stickers, so set it once per env.
   */
  scanBaseUrl:
    cleanBaseUrl(process.env.SECURITY_SCAN_BASE_URL) ||
    cleanBaseUrl(process.env.FRONTEND_URL) ||
    'http://localhost:5173',

  /** Key that encrypts each driver pass secret at rest (AES-256-GCM). */
  passKey: crypto
    .createHash('sha256')
    .update(String(process.env.SECURITY_PASS_KEY || config.jwtAccessSecret || 'security-dev-pass-key'))
    .digest(),

  /** Salt for hashing scanner IPs and user agents. Hashes are for abuse detection only. */
  hashSalt: String(process.env.SECURITY_HASH_SALT || config.jwtAccessSecret || 'security-dev-salt'),

  sms: {
    // A separate DLT template from the OTP one: TRAI rejects any text that does
    // not match the registered template exactly.
    templateId: process.env.SECURITY_SMS_DLT_TEMPLATE_ID || '',
    apiKey: config.smsApiKey,
    senderId: config.smsSenderId,
    username: config.smsIndiaHubUsername,
    // SOS text has its own DLT template. Suggested registration:
    // "SOS from {#var#}: they need help. Location: {#var#} - SMSPRO"
    sosTemplateId: process.env.SECURITY_SOS_SMS_DLT_TEMPLATE_ID || '',
  },

  whatsapp: {
    // Meta WhatsApp Cloud API. A BSP (Gupshup, Interakt…) can be swapped in
    // behind sendWhatsApp() without touching callers.
    token: process.env.WHATSAPP_CLOUD_TOKEN || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    alertTemplate: process.env.WHATSAPP_SECURITY_ALERT_TEMPLATE || '',
    // Body params: {{1}} person's name, {{2}} Google Maps link.
    sosTemplate: process.env.WHATSAPP_SECURITY_SOS_TEMPLATE || '',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
  },
};

export const isSmsConfigured = () =>
  Boolean(securityConfig.sms.templateId && securityConfig.sms.apiKey && securityConfig.sms.senderId);

export const isWhatsAppConfigured = () =>
  Boolean(securityConfig.whatsapp.token && securityConfig.whatsapp.phoneNumberId && securityConfig.whatsapp.alertTemplate);

/**
 * Number masking (admin toggle: Settings → Number masking). Exotel's
 * "connect two numbers" call: it rings the person who scanned first, then
 * bridges them to the owner. Both see only the ExoPhone, never each other.
 */
export const maskingConfig = {
  sid: process.env.EXOTEL_SID || '',
  apiKey: process.env.EXOTEL_API_KEY || '',
  apiToken: process.env.EXOTEL_API_TOKEN || '',
  callerId: process.env.EXOTEL_CALLER_ID || '', // the ExoPhone both sides see
  subdomain: process.env.EXOTEL_SUBDOMAIN || 'api.exotel.com', // api.in.exotel.com for the Mumbai cluster
};

export const isMaskingConfigured = () =>
  Boolean(maskingConfig.sid && maskingConfig.apiKey && maskingConfig.apiToken && maskingConfig.callerId);
