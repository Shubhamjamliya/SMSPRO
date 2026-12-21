// Seller (Quick Commerce shop) API. Mirrors Frontend/src/modules/seller/services/sellerApi.js;
// backend is mounted at /api/v1/seller. The shared client returns the body; most seller
// endpoints answer {success, result}, auth and status updates answer {success, data}.
import { api } from "./client";

const result = (res) => res?.result ?? res?.results ?? res?.data ?? null;
const multipart = { headers: { "Content-Type": "multipart/form-data" } };

const seller = {
  requestOtp: (phone) => api.post("/seller/auth/request-otp", { phone }, { skipAuthRefresh: true }),
  verifyOtp: async (phone, otp) => (await api.post("/seller/auth/verify-otp", { phone, otp }, { skipAuthRefresh: true }))?.data || {},

  getProfile: async () => result(await api.get("/seller/profile")),
  updateProfile: async (body) => result(await api.put("/seller/profile", body, body instanceof FormData ? multipart : undefined)),
  deleteAccount: () => api.delete("/seller/profile"),
  getZones: async () => result(await api.get("/seller/zones")),

  getStats: async (range = "daily") => result(await api.get("/seller/stats", { params: { range } })),

  getCategoryTree: async () => result(await api.get("/seller/categories/tree")) || [],
  getProducts: async (params = {}) => result(await api.get("/seller/products", { params })) || { items: [] },
  getProduct: async (id) => result(await api.get(`/seller/products/${id}`)),
  createProduct: async (form) => result(await api.post("/seller/products", form, multipart)),
  updateProduct: async (id, form) => result(await api.put(`/seller/products/${id}`, form, multipart)),
  deleteProduct: (id) => api.delete(`/seller/products/${id}`),

  adjustStock: (body) => api.post("/seller/stock-adjustments", body),
  getStockHistory: async () => result(await api.get("/seller/stock-history")) || [],

  getOrders: async (params = {}) => result(await api.get("/seller/orders", { params })) || { items: [] },
  updateOrderStatus: (orderId, body) => api.put(`/seller/orders/${orderId}/status`, body),
  resendDispatch: async (orderId) => result(await api.post(`/seller/orders/${orderId}/resend-dispatch`)),

  getReturns: async () => result(await api.get("/seller/returns")) || [],
  approveReturn: (orderId, body = {}) => api.put(`/seller/returns/${orderId}/approve`, body),
  rejectReturn: (orderId, body = {}) => api.put(`/seller/returns/${orderId}/reject`, body),
  requestReturnPickup: (orderId) => api.post(`/seller/returns/${orderId}/request-pickup`),

  getEarnings: async () => result(await api.get("/seller/earnings")) || {},
  requestWithdrawal: (body) => api.post("/seller/withdrawals", body),

  getNotifications: async () => result(await api.get("/seller/notifications")) || [],
  markNotificationRead: (id) => api.put(`/seller/notifications/${id}/read`),
  markAllNotificationsRead: () => api.put("/seller/notifications/mark-all-read"),

  getCoupons: async () => result(await api.get("/seller/coupons")) || [],
  createCoupon: (body) => api.post("/seller/coupons", body),
  updateCoupon: (id, body) => api.put(`/seller/coupons/${id}`, body),
  deleteCoupon: (id) => api.delete(`/seller/coupons/${id}`),
};

export default seller;
