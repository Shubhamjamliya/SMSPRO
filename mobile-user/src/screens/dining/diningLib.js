// Shared helpers for the dining (table booking) screens.
import { router } from "expo-router";

// Web passes objects between dining pages through location.state. Native route params
// must be strings, so the state object is kept here under a per-screen key.
const navState = new Map();

export function setNavState(key, state) {
  if (state === undefined || state === null) navState.delete(key);
  else navState.set(key, state);
}

export function getNavState(key) {
  return navState.get(key) || null;
}

// web navigate(path, { state }); `href` is an expo-router href, `key` the state slot.
export function navigateWithState(href, key, state, { replace = false } = {}) {
  setNavState(key, state);
  if (replace) router.replace(href);
  else router.push(href);
}

export const NAV_KEYS = {
  details: (slug) => `dining:details:${slug}`,
  book: (slug) => `dining:book:${slug}`,
  confirmation: "dining:book-confirmation",
  success: "dining:book-success",
};

// sessionStorage "food_dining_booking_draft_v1": lives for the app session.
let bookingDraft = null;

export function saveBookingDraft(draft) {
  bookingDraft = draft ? JSON.parse(JSON.stringify(draft)) : null;
}

export function readBookingDraft() {
  return bookingDraft;
}

export function clearBookingDraft() {
  bookingDraft = null;
}

export const slugifyValue = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// Restaurants that switched table booking or orders off are hidden, as on the web.
export const isBookable = (r) => r?.diningSettings?.isEnabled !== false && r?.isAcceptingOrders !== false;

const pad2 = (n) => String(n).padStart(2, "0");

// toLocaleTimeString("en-IN", {hour: "numeric", minute: "2-digit", hour12: true}) -> "12:30 pm".
export const formatTimeValue = (value) => {
  if (!value) return null;
  if (/[ap]m/i.test(value)) return String(value).toUpperCase();
  const match = String(value).padStart(5, "0").match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
  if (!match) return value;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return value;
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${h12}:${pad2(minutes)} ${hours < 12 ? "am" : "pm"}`;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// toLocaleDateString("en-GB" | "en-IN", {day: "2-digit", month: "short"}) -> "05 Mar".
export const formatDayMonth = (date) => `${pad2(date.getDate())} ${MONTHS[date.getMonth()]}`;

// {day: "2-digit", month: "short", year: "numeric"} -> "05 Mar 2026".
export const formatDayMonthYear = (date) => `${formatDayMonth(date)} ${date.getFullYear()}`;

export const getWeekdayName = (date) => WEEKDAYS[date.getDay()];

// The address line shown on the confirmation, success and bookings screens.
export const formatBookingLocation = (location) =>
  typeof location === "string"
    ? location
    : location?.formattedAddress ||
      location?.address ||
      `${location?.city || ""}${location?.area ? ", " + location.area : ""}`;
