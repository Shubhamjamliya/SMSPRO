// Help text for the taxi support pages (web modules/taxi/user/utils/mock/support.js), minus the
// entries for things taxi cannot do (booking for someone else, scheduling, live chat agents).
// The web sends every guide to the first topic; here each opens the page that fits it.
export const TOPICS = [
  { slug: "driver-didnt-arrive", title: "Driver Didn't Arrive", summary: "Your driver is late or never showed up at the pickup point." },
  { slug: "safety-concern", title: "Safety Concern", summary: "Report unsafe driving, behaviour, or vehicle issues." },
  { slug: "lost-item", title: "I Lost an Item", summary: "Something was left behind in a recent taxi ride." },
  { slug: "payment-failed", title: "Payment Failed", summary: "Wallet, UPI, or card charge did not go through." },
  { slug: "ride-cancellation", title: "Ride Cancellation", summary: "Questions about cancel fees or driver cancellations." },
  { slug: "wrong-pickup", title: "Wrong Pickup Location", summary: "Driver went to a different pin than you selected." },
  { slug: "wrong-drop", title: "Wrong Drop Location", summary: "You were dropped at the wrong destination." },
  { slug: "refund-request", title: "Refund Request", summary: "Request a refund for a cancelled or incorrect trip." },
  { slug: "promo-issue", title: "Promo Code Issue", summary: "Coupon not applying or discount missing." },
  { slug: "account-problem", title: "Account Problem", summary: "Login, profile, or account access issues." },
];

export const FAQS = [
  { category: "Rides", question: "How do I cancel a ride?", answer: "Open Active Ride → Cancel. Cancellation fees may apply after the driver has started toward you." },
  { category: "Payments", question: "Why was I charged twice?", answer: "Pending UPI holds sometimes reverse automatically. If both succeed, raise a Payment Failed topic with screenshots." },
  { category: "Payments", question: "Where do refunds go?", answer: "Wallet refunds credit instantly after approval. Card/UPI refunds take 3–5 bank working days." },
  { category: "Safety", question: "What happens when I tap SOS?", answer: "You can call police/ambulance, share your location with people you trust, and alert our safety desk." },
  { category: "Account", question: "How do I update my phone number?", answer: "Profile → Edit Profile → Phone. OTP verification is required to save the new number." },
];

export const GUIDES = [
  {
    title: "Booking & rides",
    articles: [
      { title: "How to book a taxi", readMins: 2, to: "/taxi/support/faqs" },
      { title: "Changing pickup after booking", readMins: 2, to: "/taxi/support/topics/wrong-pickup" },
    ],
  },
  {
    title: "Payments & wallet",
    articles: [
      { title: "Adding money to wallet", readMins: 2, to: "/wallet?from=taxi" },
      { title: "Understanding fare breakup", readMins: 4, to: "/taxi/support/faqs" },
      { title: "Applying promo codes", readMins: 2, to: "/taxi/support/topics/promo-issue" },
    ],
  },
  {
    title: "Safety",
    articles: [
      { title: "Using Emergency SOS", readMins: 3, to: "/taxi/support/sos" },
      { title: "Sharing trip status", readMins: 2, to: "/taxi/support/sos" },
      { title: "Verified driver checklist", readMins: 3, to: "/taxi/support/topics/safety-concern" },
    ],
  },
];

export const TOPIC_FAQS = [
  { question: "How long does support take to reply?", answer: "Support requests are answered within 24 hours." },
  { question: "Will I get a refund automatically?", answer: "Eligible refunds are reviewed case-by-case. Approved amounts usually return to Wallet within 24–48 hours (or to the original payment method in 3–5 days)." },
  { question: "Can I reopen a closed ticket?", answer: "Open Support → My Tickets to see it, or send a new request that mentions the previous ticket." },
];
