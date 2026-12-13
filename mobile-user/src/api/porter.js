// Customer Porter API. Mirrors Frontend/src/modules/porter/user/services/api.js (porterUserApi).
import api from "./client";

const unwrap = (res) => res?.data ?? res;

export const porterApi = {
  getPublicVehicles: async () => {
    const d = unwrap(await api.get("/porter/vehicles/public"));
    return d.vehicles || d.vehicleTypes || [];
  },
  getAvailableVehicles: async (body) => {
    const d = unwrap(await api.post("/porter/vehicles/available", body));
    return { searchRadiusKm: d.searchRadiusKm, vehicles: d.vehicles || [] };
  },
  getGoodsCatalog: async () => {
    const d = unwrap(await api.get("/porter/goods-types"));
    return { goodsTypes: d.goodsTypes || [], restrictedItems: d.restrictedItems || [] };
  },
  quote: async (body) => unwrap(await api.post("/porter/quote", body)),
  createTrip: async (body) => {
    const d = unwrap(await api.post("/porter/trips", body));
    return d.trip || d;
  },
  listTrips: async (params = {}) => {
    const d = unwrap(await api.get("/porter/trips", { params }));
    return { records: d.records || [], page: d.page || 1, pages: d.pages || 1, total: d.total || 0, hasNext: Boolean(d.hasNext) };
  },
  getTrip: async (id) => unwrap(await api.get(`/porter/trips/${id}`)).trip,
  cancelTrip: async (id, body = {}) => {
    const d = unwrap(await api.post(`/porter/trips/${id}/cancel`, body));
    return d.trip || d;
  },
  payWithWallet: async (id) => {
    const d = unwrap(await api.post(`/porter/trips/${id}/pay/wallet`));
    return d.trip || d;
  },
  createRazorpayOrder: async (id) => unwrap(await api.post(`/porter/trips/${id}/pay/razorpay/order`)),
  verifyRazorpayPayment: async (id, body) => {
    const d = unwrap(await api.post(`/porter/trips/${id}/pay/razorpay/verify`, body));
    return d.trip || d;
  },
  requestSearch: async (id) => unwrap(await api.post(`/porter/trips/${id}/search`)),
  payExtraLoadingWithWallet: async (id) => {
    const d = unwrap(await api.post(`/porter/trips/${id}/pay/extra/wallet`));
    return d.trip || d;
  },
  getPaymentStatus: async (id) => unwrap(await api.get(`/porter/trips/${id}/payment-status`)).trip,
};

// ---- Trip model helpers (web utils/tripShipment.js) ----

export const ACTIVE_STATUSES = new Set(["quoted", "searching", "assigned", "en_route_pickup", "at_pickup", "loading", "in_transit", "at_drop", "awaiting_payment"]);
export const CANCELLED_STATUSES = new Set(["cancelled_by_user", "cancelled_by_driver", "cancelled_by_system"]);
export const ASSIGNED_STATUSES = new Set(["assigned", "en_route_pickup", "at_pickup", "loading", "in_transit", "at_drop", "awaiting_payment", "completed"]);
export const OTP_VISIBLE_STATUSES = new Set(["assigned", "en_route_pickup", "at_pickup"]);
export const DROP_OTP_STATUSES = new Set(["at_drop", "awaiting_payment"]);

export const isTripActive = (s) => ACTIVE_STATUSES.has(s);
export const isTripCancelled = (s) => CANCELLED_STATUSES.has(s);
export const isTripDelivered = (s) => s === "completed";
export const tripBucket = (s) => (isTripDelivered(s) ? "delivered" : isTripCancelled(s) ? "cancelled" : isTripActive(s) ? "active" : "all");

export function formatTripStatusLabel(status) {
  if (!status) return "Unknown";
  if (status === "completed") return "Delivered";
  if (status === "loading") return "Parcel loading";
  if (status === "awaiting_payment") return "Extra charge pending";
  if (String(status).startsWith("cancelled")) return "Cancelled";
  return String(status).replace(/_/g, " ");
}

export const TRACKING_TIMELINE = [
  { id: "en_route_pickup", label: "Partner en route to pickup", match: ["assigned", "en_route_pickup"] },
  { id: "at_pickup", label: "Partner at pickup", match: ["at_pickup"] },
  { id: "loading", label: "Parcel is being loaded", match: ["loading"] },
  { id: "in_transit", label: "Parcel in transit", match: ["in_transit"] },
  { id: "at_drop", label: "Arriving at drop", match: ["at_drop", "awaiting_payment"] },
  { id: "completed", label: "Delivered successfully", match: ["completed"] },
];

export function trackingStageIndex(status) {
  if (!status) return 0;
  if (String(status).startsWith("cancelled")) return -1;
  const idx = TRACKING_TIMELINE.findIndex((s) => s.match.includes(status));
  return idx >= 0 ? idx : 0;
}

export function partnerFromTrip(trip) {
  const d = trip?.driver;
  if (!d?.id && !trip?.dispatch?.deliveryPartnerId) return null;
  return {
    id: d?.id || trip.dispatch.deliveryPartnerId,
    name: d?.name || "Delivery partner",
    phone: d?.phone || "",
    rating: Number(d?.rating || 4.8),
    vehicle: d?.vehicleType || d?.vehicleModel || trip?.vehicle?.name || "Vehicle",
    vehicleNumber: d?.vehicleNumber || "—",
    photo: d?.photo || "",
    lastLat: d?.lastLat ?? trip?.lastDriverLocation?.lat ?? null,
    lastLng: d?.lastLng ?? trip?.lastDriverLocation?.lng ?? null,
  };
}

export const CANCEL_REASONS = [
  "Changed delivery address",
  "Wrong parcel details entered",
  "Found another delivery option",
  "Delivery partner taking too long",
  "Scheduled pickup by mistake",
  "Other reason",
];

export const PAYMENT_METHODS = [
  { id: "cash", label: "Cash", subtitle: "Pay partner at pickup" },
  { id: "wallet", label: "SMSPRO Wallet", subtitle: "Pay from wallet balance" },
  { id: "upi", label: "UPI / Card", subtitle: "Google Pay, PhonePe, Paytm" },
];
