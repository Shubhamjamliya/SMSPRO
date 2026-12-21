// Groceries (Quick Commerce) customer API. Mirrors Frontend/src/modules/quickCommerce/user/services
// (customerApi); backend is mounted at /api/v1/quick-commerce. The shared client already returns
// the response body. Cart and orders are server-side and need a signed-in user here, so the
// web's guest session id (x-quick-session) is not used.
import { api } from "./client";

const BASE = "/quick-commerce";

const pin = (loc = {}) => {
  const lat = Number(loc.latitude ?? loc.lat);
  const lng = Number(loc.longitude ?? loc.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {};
};

export const variantKeyOf = (v) => String(v?._id || v?.id || v?.sku || v?.name || "");

// Price shown for a product (or one of its variants): sale price when it undercuts the list price.
export function priceOf(p) {
  const price = Number(p?.price || 0);
  const sale = Number(p?.salePrice || 0);
  const mrp = Number(p?.originalPrice || p?.mrp || 0);
  const now = sale > 0 && (price <= 0 || sale < price) ? sale : price;
  const was = Math.max(mrp, price);
  return { price: now, mrp: was > now ? was : null };
}

const quick = {
  getBootstrap: (loc) => api.get(`${BASE}/bootstrap`, { params: pin(loc) }),
  getCategories: (params = {}) => api.get(`${BASE}/categories`, { params }),
  getBanners: (params = {}) => api.get(`${BASE}/banners`, { params }),
  getProducts: (params = {}, loc) => api.get(`${BASE}/products`, { params: { ...params, ...pin(loc) } }),
  getStores: (params = {}, loc) => api.get(`${BASE}/stores`, { params: { ...params, ...pin(loc) } }),
  getStore: (id) => api.get(`${BASE}/stores/${id}`),
  getProduct: (id) => api.get(`${BASE}/products/${id}`),

  getCart: (loc, couponCode) => api.get(`${BASE}/cart`, { params: { ...pin(loc), ...(couponCode ? { couponCode } : {}) } }),
  addToCart: (body) => api.post(`${BASE}/cart/add`, body),
  updateCart: (body) => api.put(`${BASE}/cart/update`, body),
  removeFromCart: (productId, params = {}) => api.delete(`${BASE}/cart/remove/${productId}`, { params }),
  clearCart: () => api.delete(`${BASE}/cart/clear`),

  getCoupons: (params = {}) => api.get(`${BASE}/coupons`, { params }),

  placeOrder: (body) => api.post(`${BASE}/orders`, body),
  verifyPayment: (key, body) => api.post(`${BASE}/orders/${key}/verify-payment`, body),
  getOrders: () => api.get(`${BASE}/orders`),
  getOrder: (id) => api.get(`${BASE}/orders/${id}`),
  cancelOrder: (id, body = {}) => api.post(`${BASE}/orders/${id}/cancel`, body),
  createReturn: (id, body) => api.post(`${BASE}/orders/${id}/returns`, body),
  getReturnStatus: (id) => api.get(`${BASE}/orders/${id}/returns`),
  getReturnPickupOtp: (id, params = {}) => api.get(`${BASE}/orders/${id}/returns/pickup-otp`, { params }),
  cancelReturn: (id, body) => api.post(`${BASE}/orders/${id}/returns/cancel`, body),
  rateOrder: (id, body) => api.patch(`${BASE}/orders/${id}/ratings`, body),

  getWishlist: (params = {}) => api.get(`${BASE}/wishlist`, { params }),
  removeFromWishlist: (productId, variantId) =>
    api.delete(`${BASE}/wishlist/remove/${productId}`, { params: variantId ? { variantId } : {} }),
  toggleWishlist: (body) => api.post(`${BASE}/wishlist/toggle`, body),

  getWalletBalance: () => api.get(`${BASE}/wallet/balance`),
};

export default quick;
