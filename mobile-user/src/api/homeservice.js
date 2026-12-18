// Customer Home Services API. Mirrors Frontend/src/modules/homeService/services
// (catalogService, cartService, bookingService, paymentService); backend is mounted at
// /api/v1/home-service. Responses keep the Doormeets {success, data|...} shape; the shared
// client already returns the response body.
import { api } from "./client";
import { postMultipart, toUploadFile } from "./upload";

const BASE = "/home-service";

const pin = ({ latitude, longitude, lat, lng } = {}) => {
  const a = Number(lat ?? latitude);
  const b = Number(lng ?? longitude);
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : {};
};

// Prices and home content are set per service zone, and those endpoints only take a zone id
// (the web keeps it in storage). Remembered for the last coordinates.
let zone = { key: "", id: null };
async function zoneParams(location) {
  const point = pin(location);
  if (point.lat == null) return {};
  const key = `${point.lat},${point.lng}`;
  if (zone.key !== key) {
    try {
      const res = await api.get(`${BASE}/public/zones/resolve`, { params: point });
      zone = { key, id: res?.zone?.id || res?.zone?._id || null };
    } catch {
      return point;
    }
  }
  return zone.id ? { ...point, zoneId: zone.id } : point;
}

const razorpayBody = (p) => ({
  razorpay_order_id: p.razorpayOrderId,
  razorpay_payment_id: p.razorpayPaymentId,
  razorpay_signature: p.razorpaySignature,
});

const hs = {
  getZoneId: async (location) => (await zoneParams(location)).zoneId,
  // Catalog (public)
  getCategories: (location) => api.get(`${BASE}/public/categories`, { params: pin(location) }),
  getHomeContent: async (location) => api.get(`${BASE}/public/home-content`, { params: await zoneParams(location) }),
  getSubCategories: (categoryId) => api.get(`${BASE}/public/subcategories`, { params: { categoryId } }),
  getServices: async (params = {}, location) => api.get(`${BASE}/public/services`, { params: { ...params, ...(await zoneParams(location)) } }),
  getServiceDetails: async (idOrSlug, location) =>
    api.get(`${BASE}/public/services/${encodeURIComponent(idOrSlug)}/dynamic-details`, { params: await zoneParams(location) }),
  getBanners: async (location) => api.get(`${BASE}/public/banners/active`, { params: await zoneParams(location) }),
  getConsultantPage: async (categoryId, location) => api.get(`${BASE}/public/consultant-page`, { params: { categoryId, ...(await zoneParams(location)) } }),
  /** "I'm Interested" on a coming-soon category; needs a signed-in customer. */
  registerInterest: async (categoryId, location) => api.post(`${BASE}/public/categories/${categoryId}/interested`, await zoneParams(location)),
  getBrandBySlug: (slug, location) => api.get(`${BASE}/public/brands/slug/${slug}`, { params: pin(location) }),
  getRatings: (params = {}) => api.get(`${BASE}/users/bookings/ratings`, { params }),
  getConfig: () => api.get(`${BASE}/public/config`),
  // Name, e-mail, photo, settings and the Home Services address book (its own list, apart from the food one).
  getProfile: () => api.get(`${BASE}/users/profile`),
  updateProfile: (body) => api.put(`${BASE}/users/profile`, body),
  /** Closes the Home Services account only; the SMSPRO account is closed from the profile page. */
  deleteProfile: () => api.delete(`${BASE}/users/profile`),
  getReferralDetails: () => api.get(`${BASE}/users/profile/referral/details`),

  // Checkout data: {settings, user: {loyaltyPoints, wallet: {balance, penalty}}}
  getCheckoutData: () => api.get(`${BASE}/users/checkout-data`),
  getActivePromos: (coords) => api.get(`${BASE}/public/promos`, { params: pin(coords) }),
  applyPromo: (body) => api.post(`${BASE}/public/promos/apply`, body),
  redeemVoucher: (body) => api.post(`${BASE}/public/vouchers/redeem`, body),

  // Cart
  getCart: () => api.get(`${BASE}/users/cart`),
  addToCart: (item) => api.post(`${BASE}/users/cart`, item),
  updateCartItem: (itemId, serviceCount) => api.put(`${BASE}/users/cart/${itemId}`, { serviceCount }),
  removeCartItem: (itemId) => api.delete(`${BASE}/users/cart/${itemId}`),
  removeCartService: (serviceId) => api.delete(`${BASE}/users/cart/service/${serviceId}`),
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
  addReview: (id, body) => api.post(`${BASE}/users/bookings/${id}/review`, body),

  // Products a consultant proposed after the visit: {action: "confirm" | "decline", paymentMethod}
  orderConsultantProducts: (id, body) => api.post(`${BASE}/users/bookings/${id}/order-recommended-products`, body),
  verifyConsultantPayment: (id, p) => api.post(`${BASE}/users/bookings/${id}/order-recommended-products/verify`, razorpayBody(p)),

  /** Photo for a custom field; resolves to its address. */
  uploadFile: async (asset) => (await postMultipart(`${BASE}/image/upload`, { file: toUploadFile(asset) }))?.imageUrl,

  // Notifications
  getNotifications: (params = {}) => api.get(`${BASE}/notifications/user`, { params }),
  markNotificationRead: (id) => api.put(`${BASE}/notifications/${id}/read`),
  markAllNotificationsRead: () => api.put(`${BASE}/notifications/read-all`),
  clearNotifications: () => api.delete(`${BASE}/notifications/delete-all`),

  // Payments. create-order returns the amount in rupees; the Razorpay SDK wants paise.
  createPaymentOrder: async (bookingId, bookingGroupId = null, paymentMethod = "online") => {
    const res = await api.post(
      `${BASE}/payments/create-order`,
      bookingGroupId ? { bookingGroupId, paymentMethod } : { bookingId, paymentMethod },
    );
    const d = res?.data || {};
    return {
      key: d.key,
      orderId: d.orderId,
      amount: Math.round(Number(d.amount || 0) * 100),
      currency: d.currency || "INR",
    };
  },
  verifyPayment: (p) => api.post(`${BASE}/payments/verify`, razorpayBody(p)),
  confirmPayAtHome: (bookingId, bookingGroupId = null) =>
    api.post(`${BASE}/payments/pay-at-home`, bookingGroupId ? { bookingGroupId } : { bookingId }),
};

export const itemId = (item) => item?._id || item?.id;

// Cart line from a catalog service (web cartUtils.buildCartItemData).
export function buildCartItem(service, category, brand) {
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
  const image = service?.icon || service?.image || service?.iconUrl || "";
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
    sectionId: brand?.id || brand?._id || service?.brandId || null,
    sectionTitle: brand?.title || brand?.businessName || service?.brand?.title || "",
    sectionIcon: brand?.iconUrl || brand?.icon || service?.brand?.icon || "",
    price,
    originalPrice,
    unitPrice: price,
    serviceCount: 1,
    rating: service?.rating || null,
    reviews: service?.reviews || service?.reviewCount || null,
    vendorId: service?.vendorId || brand?.vendorId || null,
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
