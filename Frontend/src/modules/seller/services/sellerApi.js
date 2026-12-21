import axiosInstance from "@core/api/axios";
import { isFirebaseOtpEnabled, sendPhoneOtp, confirmPhoneOtp } from "@/core/firebase/phoneOtp";

const normalizeResponse = (response) => {
  const payload =
    response?.data?.result ??
    response?.data?.results ??
    response?.data?.data ??
    null;

  return {
    ...response,
    data: {
      ...response.data,
      result: payload,
      results: payload,
    },
  };
};

const call = (request) => request.then(normalizeResponse);

export const sellerApi = {
  // Phone OTP through Firebase (core/firebase/phoneOtp.js): the backend checks the
  // account first, Firebase sends the SMS, and verify posts the Firebase ID token.
  requestOtp: async (phone) => {
    const response = await call(axiosInstance.post("/seller/auth/request-otp", { phone }));
    if (isFirebaseOtpEnabled()) await sendPhoneOtp(phone);
    return response;
  },

  verifyOtp: async (phone, otp) => {
    const proof = isFirebaseOtpEnabled()
      ? { firebaseToken: await confirmPhoneOtp(phone, otp) }
      : { otp };
    return call(axiosInstance.post("/seller/auth/verify-otp", { phone, ...proof }));
  },

  getProducts: (params = {}) =>
    call(axiosInstance.get("/seller/products", { params })),

  getProductById: (productId) =>
    call(axiosInstance.get(`/seller/products/${String(productId)}`)),

  createProduct: (formData) =>
    call(
      axiosInstance.post("/seller/products", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    ),

  bulkUploadProducts: (formData) =>
    call(
      axiosInstance.post("/seller/products/bulk", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    ),

  updateProduct: (productId, formData) =>
    call(
      axiosInstance.put(`/seller/products/${String(productId)}`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    ),

  deleteProduct: (productId) =>
    call(axiosInstance.delete(`/seller/products/${String(productId)}`)),

  getCategoryTree: () => call(axiosInstance.get("/seller/categories/tree")),

  getStats: (range = "daily") =>
    call(axiosInstance.get("/seller/stats", { params: { range } })),

  getOrders: (params = {}) =>
    call(axiosInstance.get("/seller/orders", { params })),

  updateOrderStatus: (orderId, data = {}) =>
    call(
      axiosInstance.put(`/seller/orders/${String(orderId)}/status`, data),
    ),

  resendOrderDispatch: (orderId) =>
    call(axiosInstance.post(`/seller/orders/${String(orderId)}/resend-dispatch`)),

  getEarnings: () => call(axiosInstance.get("/seller/earnings")),

  getProfile: () => call(axiosInstance.get("/seller/profile")),

  getSellerZones: () => call(axiosInstance.get("/seller/zones")),

  getQuickZonesPublic: (params = {}) =>
    call(axiosInstance.get("/quick-commerce/zones/public", { params })),

  updateProfile: (data = {}) =>
    call(
      axiosInstance.put("/seller/profile", data, data instanceof FormData
        ? { headers: { "Content-Type": "multipart/form-data" } }
        : undefined),
    ),

  adjustStock: (data = {}) =>
    call(axiosInstance.post("/seller/stock-adjustments", data)),

  getStockHistory: () => call(axiosInstance.get("/seller/stock-history")),

  getNotifications: () => call(axiosInstance.get("/seller/notifications")),

  markNotificationRead: (id) =>
    call(axiosInstance.put(`/seller/notifications/${String(id)}/read`)),

  markAllNotificationsRead: () =>
    call(axiosInstance.put("/seller/notifications/mark-all-read")),

  requestWithdrawal: (data = {}) =>
    call(axiosInstance.post("/seller/withdrawals", data)),

  getReturns: () => call(axiosInstance.get("/seller/returns")),

  approveReturn: (orderId, data = {}) =>
    call(
      axiosInstance.put(`/seller/returns/${String(orderId)}/approve`, data),
    ),

  rejectReturn: (orderId, data = {}) =>
    call(
      axiosInstance.put(`/seller/returns/${String(orderId)}/reject`, data),
    ),

  requestReturnPickup: (orderId) =>
    call(
      axiosInstance.post(`/seller/returns/${String(orderId)}/request-pickup`),
    ),

  getCoupons: () => call(axiosInstance.get("/seller/coupons")),
  createCoupon: (data = {}) => call(axiosInstance.post("/seller/coupons", data)),
  updateCoupon: (couponId, data = {}) => call(axiosInstance.put(`/seller/coupons/${String(couponId)}`, data)),
  deleteCoupon: (couponId) => call(axiosInstance.delete(`/seller/coupons/${String(couponId)}`)),
  deleteAccount: () => call(axiosInstance.delete("/seller/profile")),
};

export default sellerApi;
