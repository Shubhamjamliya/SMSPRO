// Taxi rider API. Mirrors Frontend/src/modules/taxi/services/api.js (taxiUserApi); backend is
// mounted at /api/v1/taxi. The shared client returns the body, so each call unwraps `data`.
import { api } from "./client";

const data = (res) => res?.data ?? res;

const taxi = {
  getVehicleTypes: async () => data(await api.get("/taxi/vehicle-types/public"))?.vehicleTypes || [],
  quote: async (body) => {
    const d = data(await api.post("/taxi/quote", body));
    return d?.quote || d;
  },
  listAvailableCoupons: async (params) => data(await api.get("/taxi/coupons/available", { params }))?.coupons || [],
  previewCoupon: async (body) => {
    const d = data(await api.post("/taxi/coupons/preview", body));
    return d?.preview || d;
  },
  createRide: async (body) => {
    const d = data(await api.post("/taxi/rides", body));
    return d?.ride || d;
  },
  listRides: async (params = {}) => data(await api.get("/taxi/rides", { params }))?.records || [],
  getRide: async (id) => data(await api.get(`/taxi/rides/${id}`))?.ride,
  getActiveRide: async () => data(await api.get("/taxi/rides/active"))?.ride || null,
  cancelRide: async (id, body = {}) => {
    const d = data(await api.post(`/taxi/rides/${id}/cancel`, body));
    return d?.ride || d;
  },
  // The ride, refreshed against the payment gateway; polled while a fare is due.
  getPaymentStatus: async (id) => {
    const d = data(await api.get(`/taxi/rides/${id}/payment-status`));
    return d?.ride || d;
  },
  payWithWallet: async (id) => {
    const d = data(await api.post(`/taxi/rides/${id}/pay/wallet`));
    return d?.ride || d;
  },
  // Razorpay amount comes back ready for the SDK (the web passes it straight through).
  createRazorpayOrder: async (id) => {
    const d = data(await api.post(`/taxi/rides/${id}/pay/razorpay/order`));
    const r = d?.razorpay || d;
    return { key: r?.keyId || r?.key, orderId: r?.orderId || r?.order_id, amount: r?.amount, currency: r?.currency || "INR", notes: { type: "taxi_ride", rideId: String(id) } };
  },
  verifyRazorpay: async (id, p) => {
    const d = data(
      await api.post(`/taxi/rides/${id}/pay/razorpay/verify`, {
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
        razorpaySignature: p.razorpaySignature,
      }),
    );
    return d?.ride || d;
  },
};

export const ACTIVE_STATUSES = ["requested", "searching", "assigned", "arriving", "arrived", "in_progress", "awaiting_payment"];
export const isActiveRide = (ride) => ACTIVE_STATUSES.includes(String(ride?.status || "").toLowerCase());

export const rideTotal = (ride) => Number(ride?.fare?.total ?? ride?.fareBreakdown?.total ?? ride?.fareEstimateTotal ?? 0);

export default taxi;
