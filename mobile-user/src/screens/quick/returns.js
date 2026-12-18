// Return windows and labels (web shared/utils/returnWindow.js and returnStatus.js). The server
// decides what can be returned; only the clock is worked out again here.
export const ACTIVE = ["return_requested", "return_approved", "return_pickup_assigned", "return_in_transit", "returned"];
export const FINISHED = ["return_rejected", "return_cancelled", "refund_completed"];
export const STATUS_TEXT = {
  return_requested: "Return Requested", return_approved: "Approved", return_rejected: "Rejected", return_pickup_assigned: "Pickup Assigned",
  return_in_transit: "Rider Coming", returned: "Reached Seller", refund_completed: "Refund Completed", return_cancelled: "Cancelled",
};
const REFUND_TEXT = { none: "Not started", pending: "Pending", processing: "Processing", completed: "Completed", failed: "Failed" };
export const refundText = (status) => REFUND_TEXT[String(status || "none").toLowerCase()] || status;

const secondsTo = (iso, now) => (iso ? Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000)) || 0 : null);

export function countdown(seconds) {
  if (seconds <= 0) return "Expired";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const unit = (n, name) => `${n} ${name}${n === 1 ? "" : "s"}`;
  const parts = [days && unit(days, "Day"), hours && unit(hours, "Hour"), !days && !hours && minutes && unit(minutes, "Minute")].filter(Boolean);
  return parts.join(" ") || "Less than 1 minute";
}

export function liveEligibility(eligibility, now) {
  if (!eligibility) return null;
  const items = (eligibility.items || []).map((item) => {
    const left = secondsTo(item.returnEligibleUntil, now);
    const expired = left === 0;
    return {
      ...item,
      remainingSeconds: left ?? Math.max(0, Number(item.remainingSeconds) || 0),
      returnEligible: Boolean(item.returnEligible) && !expired,
      ineligibleReason: item.ineligibleReason || (expired ? "RETURN_WINDOW_EXPIRED" : ""),
    };
  });
  const left = secondsTo(eligibility.returnExpiryAt, now) ?? Math.max(0, Number(eligibility.remainingSeconds) || 0);
  const open = items.filter((i) => i.returnEligible);
  const any = items.length ? open.length > 0 : !eligibility.returnWindowExpired && left > 0;
  return {
    ...eligibility,
    items,
    open,
    remainingSeconds: open.length ? Math.min(...open.map((i) => i.remainingSeconds)) : items.length ? 0 : left,
    expired: !any,
    canReturn: eligibility.returnsEnabled !== false && eligibility.canReturn !== false && any,
  };
}

const text = (value) => String(value ?? "").trim();
const variantOf = (i) => text(i.variantName || i.notes);
// Two sizes of one product are separate lines, so the variant is part of the key.
function lineKeyOf(i) {
  const base = text(i.itemId || i.productId);
  const variant = text(i.variantId || i.variantKey || i.variantSku || variantOf(i));
  const derived = base && variant ? `${base}::${variant}` : base;
  const saved = text(i.lineKey);
  return saved && !(saved === base && variant) ? saved : derived || text(i.name);
}
const keysOf = (i) => [text(i.lineKey), lineKeyOf(i), text(i.itemId || i.productId || i.name)].filter(Boolean);
const labelOf = (i) => `${text(i.name)}|${variantOf(i)}`;

/** Order lines joined with the server's return state of each. */
export function returnRows(orderItems, eligibility) {
  const rules = eligibility?.items || [];
  const lines = (orderItems || []).filter((i) => !i.type || String(i.type).toLowerCase() === "quick");
  const match = (item, list) => list.find((r) => keysOf(r).some((k) => keysOf(item).includes(k))) || list.find((r) => labelOf(r) === labelOf(item));
  const join = (item, rule) => ({
    ...item,
    ...rule,
    lineKey: rule?.lineKey || lineKeyOf(item),
    name: item.name || rule?.name || "Item",
    variantName: variantOf(item) || rule?.variantName || "",
    quantity: Number(item.quantity ?? rule?.quantity ?? 0),
    price: Number(item.price ?? rule?.price ?? 0),
    remainingReturnableQuantity: Number(rule?.remainingReturnableQuantity ?? item.remainingReturnableQuantity ?? item.quantity ?? 0),
  });
  const rows = lines.map((item) => join(item, match(item, rules)));
  if (rows.length && (rows.some((r) => r.returnEligible) || !rules.some((r) => r.returnEligible))) return rows;
  return rules.map((rule) => join(match(rule, lines) || {}, { ...rule, lineKey: lineKeyOf(rule) }));
}

export function itemStateText(item) {
  const byStatus = { requested: "Return requested", approved: "Return approved", returned: "Picked up", refunded: "Refunded", rejected: "Return rejected" };
  const byReason = {
    RETURN_WINDOW_EXPIRED: "Return window expired", ALREADY_RETURNED: "Already returned", ITEM_NOT_RETURNABLE: "Not returnable",
    RETURNS_DISABLED: "Returns unavailable", ORDER_NOT_DELIVERED: "Not delivered yet", DELIVERY_TIMESTAMP_MISSING: "Delivery time unavailable",
  };
  return byStatus[item.itemReturnStatus] || byReason[item.ineligibleReason] || "Not returnable";
}

/** Refund steps follow the refund status, whatever the timeline from the server says. */
export function timelineOf(ret) {
  const steps = ret.timelineSteps || [];
  const refund = String(ret.refundStatus || "none").toLowerCase();
  if (refund === "completed" || ret.returnStatus === "refund_completed") return steps.map((s) => ({ ...s, status: "completed" }));
  if (!["pending", "processing", "failed"].includes(refund)) return steps;
  const fixed = { quality_check: "completed", refund_processing: refund === "failed" ? "rejected" : "active", refund_completed: "pending" };
  return steps.map((s) => (fixed[s.id] ? { ...s, status: fixed[s.id] } : s));
}
