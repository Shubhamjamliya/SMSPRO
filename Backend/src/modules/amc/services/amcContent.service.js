import { getSettings } from '../../construction/services/settings.service.js';

/**
 * The wording on the customer's AMC screens — the banner, the trust badges, the
 * "how it works" steps and the footer note.
 *
 * Everything else the customer reads comes from the catalogue. This is the copy
 * AROUND it, which has no natural home on a category or a plan, so it lives in
 * the AMC settings instead of being frozen into the app.
 *
 * Stored sparsely: only what the office actually changed is written, and the rest
 * falls back to the defaults below. That way improving a default here reaches every
 * platform that has not overridden it, instead of being shadowed by a copy of the
 * old text sitting in a settings row.
 */
export const DEFAULT_AMC_CONTENT = {
  homeSubtitle: 'Yearly cover for your home, office and devices',
  bannerImage: '',
  bannerLink: '',
  bannerEyebrow: 'Annual cover',
  bannerTitle: 'One plan. A whole year of worry-free service.',
  bannerSubtitle:
    'Scheduled visits, verified technicians and priority support — at a price fixed up front.',
  badges: ['Verified technicians', 'Fixed pricing', 'Scheduled visits'],
  stepsTitle: 'How it works',
  steps: [
    { icon: 'clipboardlist', title: 'Pick a service', text: 'Choose what you want covered — RO, AC, laptop.' },
    { icon: 'wallet', title: 'Choose a plan', text: 'Silver, Gold or Diamond. Each includes a set number of visits.' },
    { icon: 'usercheck', title: 'We assign a technician', text: 'A verified technician is put on your cover.' },
    { icon: 'calendarcheck', title: 'Visits are scheduled', text: 'Spread across your plan, with a reminder before each one.' },
  ],
  serviceFooterNote:
    'Every plan is served by a verified technician. Visits are scheduled across your plan period '
    + 'and you are reminded before each one.',
};

const text = (value, fallback) => {
  const trimmed = String(value ?? '').trim();
  return trimmed || fallback;
};

/**
 * Merge whatever the office saved over the defaults.
 *
 * A saved EMPTY list is honoured as "show none" rather than falling back, because
 * clearing the badges is a real thing an office may want; an ABSENT list falls back.
 * The two are distinguished by `Array.isArray`, so the difference survives a round trip.
 */
export const resolveContent = (amcSettings = {}) => {
  const saved = amcSettings?.content || {};
  return {
    homeSubtitle: text(saved.homeSubtitle, DEFAULT_AMC_CONTENT.homeSubtitle),
    bannerImage: String(saved.bannerImage || '').trim(),
    bannerLink: String(saved.bannerLink || '').trim(),
    bannerEyebrow: text(saved.bannerEyebrow, DEFAULT_AMC_CONTENT.bannerEyebrow),
    bannerTitle: text(saved.bannerTitle, DEFAULT_AMC_CONTENT.bannerTitle),
    bannerSubtitle: text(saved.bannerSubtitle, DEFAULT_AMC_CONTENT.bannerSubtitle),
    badges: Array.isArray(saved.badges)
      ? saved.badges.map((b) => String(b || '').trim()).filter(Boolean)
      : DEFAULT_AMC_CONTENT.badges,
    stepsTitle: text(saved.stepsTitle, DEFAULT_AMC_CONTENT.stepsTitle),
    steps: Array.isArray(saved.steps)
      ? saved.steps
        .map((s) => ({
          icon: text(s?.icon, 'wrench'),
          title: String(s?.title || '').trim(),
          text: String(s?.text || '').trim(),
        }))
        .filter((s) => s.title)
      : DEFAULT_AMC_CONTENT.steps,
    serviceFooterNote: text(saved.serviceFooterNote, DEFAULT_AMC_CONTENT.serviceFooterNote),
  };
};

/** What the customer app reads. */
export const getCustomerContent = async () => resolveContent((await getSettings()).amc || {});
