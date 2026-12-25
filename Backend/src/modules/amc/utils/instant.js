import { getSettings } from '../../construction/services/settings.service.js';

/** The instant-booking rules as stored, with defaults. */
export const instantOf = (amc = {}) => ({
  windowHours: Number.isFinite(Number(amc.instantWindowHours)) ? Number(amc.instantWindowHours) : 4,
  charge: Number(amc.instantCharge) || 0,
  contractorShare: Number(amc.instantContractorShare) || 0,
  slotMinutes: Number(amc.slotMinutes) || 60,
  openTime: amc.slotOpenTime || '09:00',
  closeTime: amc.slotCloseTime || '20:00',
});

export const getInstantConfig = async () => instantOf((await getSettings()).amc || {});

const HOUR = 60 * 60 * 1000;
/** Slots are whole hours of Indian time, wherever the server runs. */
const IST_OFFSET = 5.5 * HOUR;

/** Minutes after midnight for 'HH:MM'. */
export const minutesOf = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + m;
};

/** Does a slot starting `at` begin and finish inside the hours the office is open? */
export const withinOpenHours = (at, { openTime, closeTime, slotMinutes }) => {
  const start = Math.floor(((at.getTime() + IST_OFFSET) % (24 * HOUR)) / 60000);
  return start >= minutesOf(openTime) && start + slotMinutes <= minutesOf(closeTime);
};

/**
 * The first slot that can be booked: the start of this hour plus the instant window (at 12:20
 * with a 4 hour window, 4 PM). With no window, any future time.
 */
export const earliestSlot = (windowHours, now = Date.now()) => new Date(
  windowHours > 0
    ? Math.floor((now + IST_OFFSET) / HOUR) * HOUR - IST_OFFSET + windowHours * HOUR
    : now,
);
