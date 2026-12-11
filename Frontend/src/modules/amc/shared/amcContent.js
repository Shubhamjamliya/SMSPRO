/**
 * Fallback copy for the customer's AMC screens.
 *
 * The server already resolves saved text over its own defaults, so this is only
 * reached when the content request itself fails (offline, a 500). Keeping it here
 * means a failed settings read degrades to readable copy instead of an empty banner.
 *
 * The authoritative defaults live in Backend `amc/services/amcContent.service.js`.
 */
export const AMC_CONTENT_FALLBACK = {
  homeSubtitle: "Yearly cover for your home, office and devices",
  bannerImage: "",
  bannerLink: "",
  bannerEyebrow: "Annual cover",
  bannerTitle: "One plan. A whole year of worry-free service.",
  bannerSubtitle:
    "Scheduled visits, verified technicians and priority support — at a price fixed up front.",
  badges: ["Verified technicians", "Fixed pricing", "Scheduled visits"],
  stepsTitle: "How it works",
  steps: [
    { icon: "clipboardlist", title: "Pick a service", text: "Choose what you want covered — RO, AC, laptop." },
    { icon: "wallet", title: "Choose a plan", text: "Silver, Gold or Diamond. Each includes a set number of visits." },
    { icon: "usercheck", title: "We assign a technician", text: "A verified technician is put on your cover." },
    { icon: "calendarcheck", title: "Visits are scheduled", text: "Spread across your plan, with a reminder before each one." },
  ],
  serviceFooterNote:
    "Every plan is served by a verified technician. Visits are scheduled across your plan period "
    + "and you are reminded before each one.",
};
