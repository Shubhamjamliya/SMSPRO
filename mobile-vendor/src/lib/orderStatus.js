// Port of Frontend/src/shared/utils/orderStatus.js#getLegacyStatusFromOrder: one status bucket
// per order (pending / confirmed / packed / out_for_delivery / delivered / cancelled) from the
// v2 workflow status, rider progress or the legacy status field.
const LEGACY = new Set(["pending", "confirmed", "packed", "ready_for_pickup", "out_for_delivery", "delivered", "cancelled"]);

const fromWorkflow = (w) => {
  switch (w) {
    case "OUT_FOR_DELIVERY":
      return "out_for_delivery";
    case "DELIVERED":
      return "delivered";
    case "CANCELLED":
      return "cancelled";
    case "SELLER_ACCEPTED":
    case "DELIVERY_SEARCH":
    case "DELIVERY_ASSIGNED":
    case "PICKUP_READY":
      return "confirmed";
    default:
      return "pending";
  }
};

export function orderBucket(order) {
  if (!order) return "pending";
  const lc = (v) => String(v || "").toLowerCase();
  if (order.deliveredAt || lc(order.orderStatus) === "delivered" || lc(order.status) === "delivered") return "delivered";
  if ([order.orderStatus, order.status, order.workflowStatus].some((v) => lc(v).includes("cancel"))) return "cancelled";
  if (Number(order.workflowVersion) >= 2 && order.workflowStatus) return fromWorkflow(String(order.workflowStatus).toUpperCase());
  const step = Number(order.deliveryRiderStep) || 0;
  if (step >= 3 || order.outForDeliveryAt || order.pickupConfirmedAt) return "out_for_delivery";
  if (step >= 1 || order.assignedAt || order.pickupReadyAt) return "confirmed";
  const s = lc(order.status || order.orderStatus || "pending");
  return LEGACY.has(s) ? s : "pending";
}
