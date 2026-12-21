import { logger } from '../../../utils/logger.js';
import { maskingConfig, isMaskingConfigured } from '../security.config.js';

/**
 * Connects the person who scanned (`from`) to the owner (`to`) without either
 * seeing the other's number. Exotel calls `from` first; when they pick up it
 * dials `to`. Both numbers are 10-digit Indian mobiles.
 *
 * @returns {Promise<{ ok: boolean, providerId?: string, reason?: string }>}
 */
export const bridgeCall = async ({ from, to }) => {
  if (!isMaskingConfigured()) return { ok: false, reason: 'not_configured' };
  const { sid, apiKey, apiToken, callerId, subdomain } = maskingConfig;
  const body = new URLSearchParams({
    From: `0${from}`,
    To: `0${to}`,
    CallerId: callerId,
    CallType: 'trans',
    TimeLimit: '600',
    TimeOut: '40',
  });
  try {
    const res = await fetch(`https://${subdomain}/v1/Accounts/${encodeURIComponent(sid)}/Calls/connect.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:${apiToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      logger.warn(`[security] masked call failed: ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
      return { ok: false, reason: `provider_${res.status}` };
    }
    return { ok: true, providerId: data?.Call?.Sid || '' };
  } catch (error) {
    logger.warn(`[security] masked call error: ${error.message}`);
    return { ok: false, reason: 'provider_unreachable' };
  }
};
