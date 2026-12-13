// Customer Home Services API. Mirrors Frontend/src/modules/homeService/services
// (catalogService, cartService, bookingService, paymentService); backend is mounted at
// /api/v1/home-service. Responses keep the Doormeets {success, data|...} shape; the shared
// client already returns the response body.
import { api } from "./client";

const BASE = "/home-service";

const pin = ({ latitude, longitude, lat, lng } = {}) => {
  const a = Number(lat ?? latitude);
  const b = Number(lng ?? longitude);
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : {};
};

const hs = {
  // Catalog (public)
  getCategories: (location) => api.get(`${BASE}/public/categories`, { params: pin(location) }),
  getHomeContent: (location) => api.get(`${BASE}/public/home-content`, { params: pin(location) }),
  getSubCategories: (categoryId) => api.get(`${BASE}/public/subcategories`, { params: { categoryId } }),
  getServices: (params = {}, location) => api.get(`${BASE}/public/services`, { params: { ...params, ...pin(location) } }),
  getServiceDetails: (idOrSlug, zoneId) =>
    api.get(`${BASE}/public/services/${idOrSlug}/dynamic-details`, { params: zoneId ? { zoneId } : {} }),
  getBrandBySlug: (slug, location) => api.get(`${BASE}/public/brands/slug/${slug}`, { params: pin(location) }),
  getRatings: (params = {}) => api.get(`${BASE}/users/bookings/ratings`, { params }),
  getReferralDetails: () => api.get(`${BASE}/users/profile/referral/details`),
  getBanners: () => api.get(`${BASE}/public/banners`),
  getSettings: () => api.get(`${BASE}/public/settings`),

  // Checkout data: {settings, user: {loyaltyPoints, wallet: {balance, penalty}}}
  getCheckoutData: () => api.get(`${BASE}/users/checkout-data`),
  getActivePromos: (coords) => api.get(`${BASE}/public/promos`, { params: pin(coords) }),
  applyPromo: (body) => api.post(`${BASE}/public/promos/apply`, body),

  // Cart
  getCart: () => api.get(`${BASE}/users/cart`),
  addToCart: (item) => api.post(`${BASE}/users/cart`, item),
  updateCartItem: (itemId, serviceCount) => api.put(`${BASE}/users/cart/${itemId}`, { serviceCount }),
  removeCartItem: (itemId) => api.delete(`${BASE}/users/cart/${itemId}`),
  clearCart: () => api.delete(`${BASE}/users/cart`),

  // Bookings
  getSlotAvailability: (body) => api.post(`${BASE}/users/bookings/slot-availability`, body),
  createBooking: (body) => api.post(`${BASE}/users/bookings`, body),
  createBookingGroup: (body) => api.post(`${BASE}/users/bookings/group`, body),
  getBookings: (params = {}) => api.get(`${BASE}/users/bookings`, { params }),
  getBooking: (id) => api.get(`${BASE}/users/bookings/${id}`),
  cancelBooking: (id, cancellationReason, cancelGroup = false) =>
    api.post(`${BASE}/users/bookings/${id}/cancel`, { cancellationReason, cancelGroup }),
  rescheduleBooking: (id, body) => api.put(`${BASE}/users/bookings/${id}/reschedule`, body),
  getBids: (bookingId) => api.get(`${BASE}/bids/${bookingId}`),
  acceptBid: (bidId) => api.post(`${BASE}/bids/accept/${bidId}`),
  rejectBid: (bidId) => api.post(`${BASE}/bids/reject/${bidId}`),
  addReview: (id, body) => api.post(`${BASE}/users/bookings/${id}/review`, body),

  // Payments. create-order returns the amount in rupees; the Razorpay SDK wants paise.
  createPaymentOrder: async (bookingId, bookingGroupId = null) => {
    const res = await api.post(
      `${BASE}/payments/create-order`,
      bookingGroupId ? { bookingGroupId, paymentMethod: "online" } : { bookingId, paymentMethod: "online" },
    );
    const d = res?.data || {};
    return {
      key: d.key,
      orderId: d.orderId,
      amount: Math.round(Number(d.amount || 0) * 100),
      currency: d.currency || "INR",
    };
  },
  verifyPayment: (p) =>
    api.post(`${BASE}/payments/verify`, {
      razorpay_order_id: p.razorpayOrderId,
      razorpay_payment_id: p.razorpayPaymentId,
      razorpay_signature: p.razorpaySignature,
    }),
  confirmPayAtHome: (bookingId, bookingGroupId = null) =>
    api.post(`${BASE}/payments/pay-at-home`, bookingGroupId ? { bookingGroupId } : { bookingId }),
};

export const itemId = (item) => item?._id || item?.id;

// Cart line from a catalog service (web cartUtils.buildCartItemData).
export function buildCartItem(service, category) {
  const base = Number(service?.basePrice || service?.price || 0);
  const discount = Number(service?.discountPrice);
  let price = base;
  let originalPrice = null;
  if (discount > 0 && discount < base) {
    price = discount;
    originalPrice = base;
  } else if (!(base > 0) && discount > 0) {
    price = discount;
  }
  const image = service?.icon || service?.image || "";
  const categoryTitle = category?.title || service?.category || service?.categoryTitle || "Service";
  return {
    serviceId: service?.id || service?._id,
    categoryId: category?.id || category?._id || service?.categoryId || null,
    title: service?.title || "",
    description: service?.description || "",
    icon: image,
    category: categoryTitle,
    categoryTitle,
    categoryIcon: category?.icon || "",
    sectionId: service?.brandId || null,
    sectionTitle: service?.brand?.title || "",
    sectionIcon: service?.brand?.icon || "",
    price,
    originalPrice,
    unitPrice: price,
    serviceCount: 1,
    rating: service?.rating || null,
    reviews: service?.reviews || service?.reviewCount || null,
    vendorId: service?.vendorId || null,
    isPriceDisclosed: service?.isPriceDisclosed !== false,
    serviceType: service?.serviceType || "package_base",
    isConsultation: service?.serviceType === "image_base" || service?.isConsultation === true,
    workflow: service?.workflow || null,
    card: {
      title: service?.title || "",
      subtitle: service?.description || "",
      price,
      originalPrice,
      duration: service?.duration || "",
      description: service?.description || "",
      imageUrl: image,
      features: service?.features || [],
    },
  };
}

// Cart line for one variant of a service (web PremiumServiceDetailPage.updateVariantQuantity):
// titled "<service> - <variant>", priced at the variant's extraPrice.
export function buildVariantCartItem(service, category, variant) {
  const line = buildCartItem(service, category);
  const price = Number(variant.extraPrice) || 0;
  const title = `${service.title} - ${variant.title}`;
  return {
    ...line,
    title,
    price,
    unitPrice: price,
    originalPrice: price,
    card: { ...line.card, title, price, originalPrice: price },
    selectedVariants: [
      {
        variantId: variant._id || variant.id,
        title: variant.title || "",
        quantity: 1,
        iconUrl: variant.iconUrl || variant.icon || null,
      },
    ],
  };
}

export default hs;
