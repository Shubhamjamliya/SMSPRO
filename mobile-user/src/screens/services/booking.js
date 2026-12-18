// What the Home Services booking screens need to know about a booking (web MyBookings and
// BookingDetails): its stage, its people, its bill and what may still be done with it.
import { idOf } from "../../components/services/ui";

export const statusOf = (b) => String(b?.status || "").toLowerCase();
const within = (list) => (b) => list.includes(statusOf(b));
export const isClosed = within(["completed", "cancelled", "rejected", "no_vendors"]);
export const isCancelled = within(["cancelled", "rejected", "no_vendors"]);
export const isMoving = within(["journey_started", "visited", "in_progress"]);
export const isWorkOver = within(["work_done", "completed"]);

const STARTED = ["journey_started", "visited", "in_progress", "work_done", "completed"];
/** 0 booked, 1 assigned, 2 started, 3 done. */
export const stageOf = (b) => {
  const s = statusOf(b);
  if (isWorkOver(b)) return 3;
  if (STARTED.includes(s)) return 2;
  return ["accepted", "confirmed", "assigned"].includes(s) ? 1 : 0;
};

export const refOf = (b) => b?.bookingNumber || b?.shortReference || idOf(b).slice(-8).toUpperCase();
export const partnerOf = (b) => [b?.workerId, b?.assignedTo, b?.vendorId].find((p) => p && typeof p === "object") || null;
export const photoOf = (b) =>
  [b?.workerId, b?.assignedTo, b?.vendorId].map((p) => p?.profileImage || p?.profilePhoto).find(Boolean) || null;
export const ratingOf = (b) => Number([b?.workerId, b?.assignedTo, b?.vendorId].map((p) => p?.rating).find(Boolean)) || 0;
export const starsOf = (b) => Number(b?.rating?.rating || b?.rating) || 0;
export const firstPhone = (text) => String(text || "").split(/[,/;]/)[0].replace(/[^\d+]/g, "");
export const codeOf = (b) => (b?.adminNoOtp ? "" : String(b?.arrivalOTP || b?.visitOtp || ""));
export const payCodeOf = (b) => (b?.adminNoOtp ? "" : String(b?.customerConfirmationOTP || b?.paymentOtp || ""));

export const addressText = (a) => {
  if (!a) return "N/A";
  if (typeof a === "string") return a;
  const place = [a.addressLine1, a.addressLine2, a.city, a.state].filter(Boolean).join(", ");
  return [place, a.pincode].filter(Boolean).join(" - ");
};

const dateOf = (value) => {
  const d = new Date(value);
  return value && !Number.isNaN(d.getTime()) ? d : null;
};
export const shortDate = (value) => dateOf(value)?.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) || "N/A";
export const longDate = (value, year = true) =>
  dateOf(value)?.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }).replace(/^(\w+) /, "$1, ") || "N/A";

/** The minutes booked on a by-the-minute service, or null. */
export const bookedMinutes = (items) => {
  const n = (items || []).map((i) => Number(String(i?.card?.duration ?? "").match(/\d+/)?.[0])).find((m) => m > 0);
  return n || null;
};
export const minutesText = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} hr` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
};

// ---------- Cancelling and moving ----------

/** The server takes a cancellation for three minutes after booking. */
const CANCEL_MS = 3 * 60 * 1000;
export const cancelLeft = (b, now) => (b?.createdAt ? Math.max(0, Math.ceil((CANCEL_MS - (now - new Date(b.createdAt).getTime())) / 1000)) : 0);
/** "reschedule", "pending" (waiting for the partner's answer) or null. */
export const rescheduleState = (b) => {
  if (b?.bookingType !== "scheduled" || b.hasBeenRescheduled) return null;
  return b.rescheduleRequest?.status === "pending" ? "pending" : "reschedule";
};

// ---------- Money ----------

const num = (v) => parseFloat(v) || 0;
const sum = (list, fn) => list.reduce((n, x) => n + fn(x), 0);
const lineTotal = (x) => num(x.price) * (num(x.quantity) || 1);
export const PAID = ["success", "paid", "completed", "collected_by_vendor"];
export const isPaid = (b) => PAID.includes(String(b?.paymentStatus || "").toLowerCase());

/** The booking's bill as the customer sees it. GST is inside the service total and never split out. */
export function billOf(b) {
  const bill = b.bill;
  const lines = bill?.services || [];
  const extras = lines.filter((s) => !s.isOriginal);
  const parts = [...(bill?.parts || []), ...(bill?.customItems || [])];
  const base = bill ? num(bill.originalServiceBase) : num(b.basePrice);
  const gst = bill ? num(bill.originalGST) : num(b.tax);
  // An extra's price is already for its whole quantity, without GST.
  const service = base + gst + sum(extras, (s) => num(s.price) + num(s.gstAmount));
  const promo = num(b.promoDiscountAmount);
  const voucher = num(b.voucherDiscountAmount);
  const points = num(b.loyaltyDiscountAmount);
  const wallet = num(b.walletAmountApplied);
  const total = bill ? Math.max(0, num(bill.grandTotal) - promo - voucher - points) : num(b.finalAmount || b.totalAmount) + wallet;
  return {
    bill,
    name: lines.find((s) => s.isOriginal)?.name || b.serviceName || "Service",
    extras,
    parts,
    base,
    service,
    partsTotal: sum(parts, lineTotal),
    transport: num(bill?.transportCharges),
    visiting: num(bill?.visitingCharges) || num(b.visitingCharges),
    instantFee: num(b.instantMarkupCharged),
    minCharge: b.minCartApplied ? num(b.minCartServiceCharge) : 0,
    promo,
    promoPercent: promo > 0 && service > 0 ? Math.round((promo / service) * 1000) / 10 : 0,
    voucher,
    points,
    wallet,
    total,
    rest: Math.max(0, total - wallet),
    onPlan: b.paymentMethod === "plan_benefit",
  };
}
export const extraTotal = (s) => num(s.total) || lineTotal(s);
export { lineTotal };

/** Extra work was billed after the first payment and is still owed. */
export const addonDue = (b) => {
  const due = num(b?.finalAmount) - num(b?.totalAmount);
  return due > 0 && !isClosed(b) && (b.bill?.services || []).some((s) => !s.isOriginal) ? due : 0;
};
export const isAtHome = (b) => ["pay_at_home", "cash"].includes(b?.paymentMethod);
