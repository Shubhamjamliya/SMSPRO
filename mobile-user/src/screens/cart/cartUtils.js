// Pure helpers ported from Frontend/src/modules/Food/pages/user/cart/Cart.jsx and the parts of
// utils/restaurantAvailability.js the schedule picker needs.

export const RUPEE = "₹";

// Shown until GET /food/fee-settings/public and the pricing call answer (web Cart.jsx defaults).
export const DEFAULT_FEE_SETTINGS = { baseDeliveryFee: 25, platformFee: 5, gstRate: 5 };
export const MAX_ADDON_QUANTITY = 10;

const looksLikeLatLng = (s) => {
  if (!s) return false;
  return /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(String(s).trim());
};

export function formatFullAddress(address) {
  if (!address) return "";
  if (address.formattedAddress && address.formattedAddress !== "Select location") {
    if (!looksLikeLatLng(address.formattedAddress)) return address.formattedAddress;
  }
  const parts = [];
  if (address.street) parts.push(address.street);
  if (address.additionalDetails) parts.push(address.additionalDetails);
  if (address.city) parts.push(address.city);
  if (address.state) parts.push(address.state);
  if (address.zipCode) parts.push(address.zipCode);
  if (parts.length > 0) return parts.join(", ");
  if (address.address && address.address !== "Select location") return address.address;
  return "";
}

export const getAddressId = (address) => address?.id || address?._id || null;

export function normalizeLabel(label) {
  if (!label) return "";
  const value = String(label).trim().toLowerCase();
  if (value === "work" || value === "office") return "office";
  if (value === "home") return "home";
  if (value === "other") return "other";
  return value;
}

export function displayAddressLabel(label) {
  const normalized = normalizeLabel(label);
  if (normalized === "office") return "Work";
  if (normalized === "home") return "Home";
  if (normalized === "other") return "Other";
  return label || "Saved address";
}

export const sanitizeRecipientPhone = (value) => String(value || "").replace(/[^\d+]/g, "").slice(0, 14);

// Local YYYY-MM-DD (the web's toLocaleDateString("en-CA") / timezone-shifted ISO date).
export function localDateString(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().split("T")[0];
}

// What the order endpoint expects as address (Cart.jsx normalizeOrderAddress).
export function toOrderAddress(address, { recipientName = "", recipientPhone = "" } = {}) {
  if (!address) return null;
  const text = (v) => String(v || "").trim();
  const city = text(address.city) || text(address.area);
  return {
    ...address,
    label: address.label || "Home",
    street: text(address.street) || text(address.address) || text(address.formattedAddress),
    city,
    state: text(address.state) || city,
    zipCode: address.zipCode || address.postalCode || "",
    phone: recipientPhone || address.phone || "",
    name: recipientName || address.name || "",
    fullName: recipientName || address.fullName || address.name || "",
  };
}

// The slowest dish decides ("20-25 mins" counts as 25); else the restaurant's own estimate.
export function getMaxDeliveryTime(cart, restaurantData) {
  let slowest = null;
  let slowestMinutes = -1;
  cart.forEach((item) => {
    if (!item.preparationTime) return;
    const numbers = String(item.preparationTime).match(/\d+/g);
    const minutes = numbers ? Math.max(...numbers.map(Number)) : 15;
    if (minutes > slowestMinutes) {
      slowestMinutes = minutes;
      slowest = item.preparationTime;
    }
  });
  return slowest || restaurantData?.estimatedDeliveryTime || "15-20 mins";
}

// Delivery speed tiers (web utils/deliverySpeedOptions.js).
export function toSpeedOptions(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((o) => {
      const code = String(o?.code || "").trim().toLowerCase();
      if (!code) return null;
      const min = Number(o.etaMinutesMin ?? 0);
      return {
        code,
        label: String(o.label || code).trim(),
        etaMinutesMin: min,
        etaMinutesMax: Number(o.etaMinutesMax ?? min),
        extraFee: Number(o.extraFee ?? o.fee ?? 0),
        isDefault: Boolean(o.isDefault),
      };
    })
    .filter(Boolean);
}

// ---- restaurantAvailability.js (opening/closing time resolution only) ----
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const normalizeDay = (value) => {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  const match = DAY_NAMES.find((day) => day.toLowerCase() === trimmed);
  if (match) return match;
  return DAY_NAMES.find((day) => day.toLowerCase().startsWith(trimmed.slice(0, 3))) || null;
};

function getTodayTiming(restaurant, dayName) {
  const nested = restaurant?.outletTimings?.timings;
  if (Array.isArray(nested)) {
    const exact = nested.find((entry) => normalizeDay(entry?.day) === dayName);
    if (exact) return exact;
  }
  if (Array.isArray(restaurant?.outletTimings)) {
    const exact = restaurant.outletTimings.find((entry) => normalizeDay(entry?.day) === dayName);
    if (exact) return exact;
  }
  const obj = restaurant?.outletTimings;
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    const direct = obj[dayName];
    if (direct && typeof direct === "object") return direct;
  }
  return null;
}

// Same early returns as getRestaurantAvailabilityStatus: only an open restaurant reports its times.
function getOpeningWindow(restaurant, now) {
  if (!restaurant) return {};
  if (restaurant.isActive === false || restaurant.isAcceptingOrders === false) return {};
  const dayName = DAY_NAMES[now.getDay()];
  const todayTiming = getTodayTiming(restaurant, dayName);
  const openDays = Array.isArray(restaurant.openDays) ? restaurant.openDays : [];
  if (!todayTiming && openDays.length > 0) {
    const normalized = new Set(openDays.map((d) => normalizeDay(d)).filter(Boolean));
    if (normalized.size > 0 && !normalized.has(dayName)) return {};
  }
  if (todayTiming?.isOpen === false) return {};
  return {
    openingTime: todayTiming?.openingTime || restaurant?.deliveryTimings?.openingTime || restaurant?.openingTime || null,
    closingTime: todayTiming?.closingTime || restaurant?.deliveryTimings?.closingTime || restaurant?.closingTime || null,
  };
}

// Hourly slots between opening and closing for the chosen date (Cart.jsx availableTimeSlots).
export function buildTimeSlots(restaurant, scheduledDate) {
  if (!scheduledDate || !restaurant) return [];
  try {
    const status = getOpeningWindow(restaurant, new Date(scheduledDate));
    let openingHour = 9;
    let closingHour = 22;
    if (status.openingTime) openingHour = parseInt(status.openingTime.split(":")[0], 10);
    if (status.closingTime) closingHour = parseInt(status.closingTime.split(":")[0], 10);
    if (closingHour < openingHour) closingHour += 24;
    const slots = [];
    const now = new Date();
    const isToday = scheduledDate === localDateString(now);
    const currentHour = now.getHours();
    for (let h = openingHour; h <= closingHour; h += 1) {
      const actualHour = h % 24;
      if (isToday && h <= currentHour) continue;
      const period = actualHour >= 12 ? "PM" : "AM";
      const display12 = actualHour % 12 || 12;
      slots.push({ value: `${String(actualHour).padStart(2, "0")}:00`, label: `${display12}:00 ${period}` });
    }
    return slots;
  } catch {
    return [];
  }
}

// Coupon as the cart shows it, from the public offers endpoint (Cart.jsx fetchCouponsForCartItems).
export function toCartCoupon(c) {
  const isPct = c.discountType === "percentage";
  const value = Number(c.discountValue ?? c.discountPercentage ?? c.originalPrice ?? 0) || 0;
  const pct = isPct ? Number(c.discountPercentage) || value : 0;
  const flat = isPct ? 0 : Math.max(0, Number(c.originalPrice || value || 0) - Number(c.discountedPrice || 0));
  return {
    code: c.couponCode,
    discount: isPct ? value : flat,
    discountDisplay: isPct ? `${pct}% OFF` : `${RUPEE}${flat} OFF`,
    description: isPct ? `${pct}% OFF with '${c.couponCode}'` : `Save ${RUPEE}${flat} with '${c.couponCode}'`,
    minOrder: c.minOrderValue || c.minOrder || 0,
    customerGroup: c.customerGroup || "all",
    freeDelivery: Boolean(c.freeDelivery),
    startDate: c.startDate || null,
    endDate: c.endDate || null,
    terms: c.terms || c.termsAndConditions || "",
    restaurantEligible: c.restaurantEligible,
    restaurantNotEligible: c.restaurantNotEligible,
    categoryRestricted: c.categoryRestricted,
    categoryEligible: c.categoryEligible,
    alreadyUsed: c.alreadyUsed || c.isUsed,
    eligible: c.eligible,
    ineligibilityReason: c.ineligibilityReason || c.reason || "",
  };
}
