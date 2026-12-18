// Order helpers shared by the orders screens. Ported from Orders.jsx, OrderTracking.jsx
// and utils/orderSocketPatch.js.
import dayjs from "dayjs";
import { Linking } from "react-native";
import { toast } from "../ui";

// Web responses were `res.data.data.order` (or a bare order in data); here the body is `res`.
export function extractOrder(res) {
  if (res?.success && res?.data?.order) return res.data.order;
  if (res?.success && res?.data && (res.data._id || res.data.orderId || res.data.id)) return res.data;
  if (res?.success && res?.order) return res.order;
  if (res?.order && typeof res.order === "object") return res.order;
  if (res?.success && res?.result && typeof res.result === "object") return res.result;
  return null;
}

export function extractOrderList(res) {
  if (res?.success && res?.data?.orders) return res.data.orders || [];
  if (res?.orders) return res.orders || [];
  if (Array.isArray(res?.data?.data)) return res.data.data || [];
  if (Array.isArray(res?.data)) return res.data || [];
  return [];
}

export const money = (value) => Number(value || 0).toFixed(2);

// tel: links. The web strips everything except digits and "+".
export function dialPhone(rawPhone, missingMessage) {
  const clean = String(rawPhone || "").replace(/[^\d+]/g, "");
  if (!clean || clean.length < 5) {
    toast.error(missingMessage);
    return;
  }
  Linking.openURL(`tel:${clean}`).catch(() => {});
}

// ---------------- Orders list (Orders.jsx) ----------------

export function getListOrderStatus(order) {
  const status = order.status;
  if (status === "delivered" || status === "completed") return "delivered";
  if (status === "out_for_delivery" || status === "outForDelivery") return "outForDelivery";
  if (status === "ready" || status === "preparing") return "preparing";
  if (status === "scheduled") return "scheduled";
  if (String(status).toLowerCase().includes("cancel")) return "cancelled";
  return status || "confirmed";
}

const RESTAURANT_CANCEL_RE =
  /rejected by restaurant|restaurant rejected|restaurant cancelled|restaurant is too busy|item not available|outside delivery area|kitchen closing|technical issue|order not accepted within time limit|restaurant did not respond/i;

export function transformListOrder(order) {
  const createdAt = order.createdAt ? new Date(order.createdAt) : new Date();
  const backendStatus = order.orderStatus || order.status;
  const isCancelled =
    backendStatus === "cancelled" ||
    backendStatus === "cancelled_by_user" ||
    backendStatus === "cancelled_by_restaurant" ||
    backendStatus === "cancelled_by_admin";
  const cancellationReason = order.cancellationReason || "";
  const isRestaurantCancelled =
    isCancelled && (order.cancelledBy === "restaurant" || RESTAURANT_CANCEL_RE.test(cancellationReason));
  const isUserCancelled = isCancelled && order.cancelledBy === "user";
  const restaurantRating = order.ratings?.restaurant?.rating || null;
  const deliveryPartnerRating = order.ratings?.deliveryPartner?.rating || null;

  return {
    id: order._id?.toString() || order.orderId || `ORD-${order._id}`,
    mongoId: order._id,
    orderId: order.orderId || order._id?.toString(),
    status: isRestaurantCancelled ? "restaurant_cancelled" : getListOrderStatus({ ...order, status: backendStatus }),
    originalStatus: backendStatus,
    createdAt: createdAt.toISOString(),
    address: order.address || order.deliveryAddress || {},
    items: (order.items || []).map((item) => ({
      itemId: item.itemId || item._id || item.id,
      name: item.name || item.foodName || "Item",
      variantName: item.variantName || "",
      quantity: item.quantity || 1,
      price: item.price || 0,
      originalPrice: item.originalPrice ?? item.price ?? 0,
      image: item.image || null,
      description: item.description || null,
      isVeg: item.isVeg !== undefined ? item.isVeg : item.category === "veg" || item.type === "veg",
      _id: item._id || item.id,
      id: item.id || item._id,
    })),
    total: order.pricing?.total || order.total || 0,
    subtotal: order.pricing?.subtotal || 0,
    deliveryFee: order.pricing?.deliveryFee || 0,
    tax: order.pricing?.tax || 0,
    pricing: order.pricing || {},
    payment: order.payment || {},
    paymentMethod: order.payment?.method || order.paymentMethod,
    restaurant: order.restaurantId?.restaurantName || order.restaurantId?.name || order.restaurantName || "Restaurant",
    restaurantId: order.restaurantId?._id || order.restaurantId,
    restaurantSlug: order.restaurantId?.slug || null,
    restaurantImage: order.restaurantId?.profileImage?.url || order.restaurantId?.profileImage || null,
    restaurantLocation:
      order.restaurantId?.location?.area ||
      order.restaurantId?.location?.city ||
      order.address?.city ||
      order.deliveryAddress?.city ||
      "",
    restaurantRating,
    deliveryPartnerRating,
    ratings: order.ratings || {},
    rating: restaurantRating || null,
    review: order.review || null,
    tracking: order.tracking || {},
    cancellationReason,
    isRestaurantCancelled,
    isUserCancelled,
    scheduledAt: order.scheduledAt || null,
    cancelledBy: order.cancelledBy,
    eta: order.eta || { min: order.estimatedDeliveryTime || 30, max: order.estimatedDeliveryTime || 30 },
    estimatedDeliveryTime: order.estimatedDeliveryTime || 30,
    preparationTime: order.preparationTime || 0,
    deliveredAt: order.deliveredAt || null,
    deliveryPartnerId: order.deliveryPartnerId?._id || order.deliveryPartnerId || null,
    deliveryPartnerName: order.deliveryPartnerId?.name || order.deliveryPartnerName || null,
    deliveryPartnerPhone: order.deliveryPartnerId?.phone || order.deliveryPartnerPhone || null,
    note: order.note || null,
  };
}

// "17 Oct, 5:14PM"
export const formatListDate = (value) => dayjs(value).format("DD MMM, h:mmA");

// "17 Oct, 05:14 PM" (the web's scheduled label)
export const formatScheduledAt = (value) => (value ? dayjs(value).format("D MMM, hh:mm A") : "");

// Grocery orders share the orders API but live in the Quick module.
export function isQuickOrder(order) {
  const type = order?.orderType || order?.module || "food";
  return type === "quick" || /^QC/i.test(String(order?.orderId || order?.id || order?._id || ""));
}

// ---------------- Tracking (OrderTracking.jsx) ----------------

export function getRestaurantCoordsFromOrder(apiOrder, fallback = null) {
  const loc = apiOrder?.restaurantId?.location;
  if (Array.isArray(loc?.coordinates) && loc.coordinates.length >= 2) return loc.coordinates;
  if (loc?.latitude && loc?.longitude) return [loc.longitude, loc.latitude];
  const rLoc = apiOrder?.restaurant?.location;
  if (Array.isArray(rLoc?.coordinates) && rLoc.coordinates.length >= 2) return rLoc.coordinates;
  return fallback || null;
}

function getRestaurantAddressFromOrder(apiOrder, previousOrder, explicit) {
  const direct = [
    explicit,
    apiOrder?.restaurantAddress,
    apiOrder?.seller?.address,
    apiOrder?.seller?.location?.formattedAddress,
    apiOrder?.seller?.location?.address,
  ].map((v) => (typeof v === "string" ? v.trim() : "")).find(Boolean);
  if (direct) return direct;
  const location = apiOrder?.restaurantId?.location || apiOrder?.restaurant?.location || {};
  if (location?.formattedAddress && String(location.formattedAddress).trim()) return String(location.formattedAddress).trim();
  if (location?.address && String(location.address).trim()) return String(location.address).trim();
  if (location?.addressLine1 && String(location.addressLine1).trim()) return String(location.addressLine1).trim();
  const parts = [location?.street, location?.area, location?.city, location?.state, location?.zipCode]
    .map((v) => (v == null ? "" : String(v).trim()))
    .filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return previousOrder?.restaurantAddress || apiOrder?.restaurantAddress || apiOrder?.restaurant?.address || "Restaurant location";
}

function getCustomerCoordsFromApiOrder(apiOrder, previousOrder) {
  const addr = apiOrder?.address || apiOrder?.deliveryAddress || {};
  const fromLoc = addr?.location?.coordinates;
  if (Array.isArray(fromLoc) && fromLoc.length >= 2) return fromLoc;
  const flat = addr?.coordinates;
  if (Array.isArray(flat) && flat.length >= 2) return flat;
  const objectCoord = addr?.location || addr;
  const objLat = Number(objectCoord?.lat ?? objectCoord?.latitude);
  const objLng = Number(objectCoord?.lng ?? objectCoord?.longitude);
  if (Number.isFinite(objLat) && Number.isFinite(objLng)) return [objLng, objLat];
  const prev = previousOrder?.address?.coordinates || previousOrder?.address?.location?.coordinates;
  if (Array.isArray(prev) && prev.length >= 2) return prev;
  return null;
}

const clean = (value) => String(value || "").trim();

function pickupPointAddress(point) {
  const address = [point?.address, point?.formattedAddress, point?.location?.address, point?.location?.formattedAddress].map(clean).find(Boolean);
  if (address) return address;
  const [lng, lat] = (point?.location?.coordinates || []).map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : "";
}

// Where the order is collected: one entry per restaurant or store.
export function buildPickupSources(apiOrder, previousOrder = null, restaurantAddress = "") {
  const name = clean(apiOrder?.restaurantName || apiOrder?.seller?.shopName || apiOrder?.storeName || previousOrder?.restaurant);
  const phone = clean(
    apiOrder?.restaurantPhone || apiOrder?.seller?.phone || apiOrder?.restaurantId?.phone || apiOrder?.restaurant?.phone || previousOrder?.restaurantPhone,
  );
  const sources = (Array.isArray(apiOrder?.pickupPoints) ? apiOrder.pickupPoints : [])
    .map((point, index) => {
      const quick = point?.pickupType === "quick";
      return {
        id: point?.legId || `${quick ? "quick" : "food"}:${point?.sourceId || index}`,
        pickupType: quick ? "quick" : "food",
        label: quick ? "Store" : "Restaurant",
        name: clean(point?.sourceName) || (quick ? "Seller Store" : name || "Restaurant"),
        address: pickupPointAddress(point) || (quick ? "" : restaurantAddress) || "Address not available",
        phone: quick ? clean(point?.phone || point?.contactPhone) : phone,
      };
    });
  if (sources.length) return sources;
  if (previousOrder?.pickupSources?.length) return previousOrder.pickupSources;
  const quick = ["quick", "mixed"].includes(apiOrder?.orderType) || /^QC/i.test(String(apiOrder?.orderId || ""));
  const label = quick ? "Store" : "Restaurant";
  return [{
    id: "primary", pickupType: quick ? "quick" : "food", label,
    name: name || label, address: restaurantAddress || `${label} location`, phone,
  }];
}

function toPartner(ref, fallbackName) {
  if (!ref) return null;
  if (typeof ref === "string") return { id: ref, name: fallbackName, phone: "", avatar: "", rating: null, totalRatings: 0 };
  return {
    id: ref._id || ref.id || "",
    name: clean(ref.name || ref.fullName || ref.displayName) || fallbackName,
    phone: clean(ref.phone || ref.phoneNumber),
    avatar: clean(ref.avatar || ref.profilePicture || ref.profileImage),
    rating: Number.isFinite(Number(ref.rating)) ? Number(ref.rating) : null,
    totalRatings: Number(ref.totalRatings || 0),
  };
}

// One rider normally; a mixed order can have one per pickup.
function buildDeliveryPartners(apiOrder, previousOrder) {
  const seen = new Set();
  const perLeg = (Array.isArray(apiOrder?.dispatchPlan?.legs) ? apiOrder.dispatchPlan.legs : [])
    .map((leg, index) => {
      const quick = leg?.pickupType === "quick";
      const partner = toPartner(leg?.deliveryPartnerId, quick ? "Store Rider" : "Restaurant Rider");
      const legId = String(leg?.legId || partner?.id || index);
      if (!partner || seen.has(legId)) return null;
      seen.add(legId);
      const place = quick ? "store" : "restaurant";
      return {
        ...partner, legId, sourceName: clean(leg?.sourceName),
        label: quick ? "Store pickup" : "Restaurant pickup",
        statusText: `Handling the ${place} pickup for your express order`,
      };
    })
    .filter(Boolean);
  if (perLeg.length) return perLeg;
  const single = toPartner(apiOrder?.deliveryPartnerId || apiOrder?.dispatch?.deliveryPartnerId || apiOrder?.rider, "Delivery Partner");
  if (single) return [{ ...single, label: "Delivery partner", sourceName: "", statusText: "Your delivery partner is arriving" }];
  return previousOrder?.deliveryPartners || [];
}

const QUICK_WORKFLOW = {
  CREATED: "created", PENDING: "created", CONFIRMED: "confirmed", ACCEPTED: "confirmed", PACKING: "preparing",
  PREPARING: "preparing", PROCESSING: "preparing", READY: "ready_for_pickup", READY_FOR_PICKUP: "ready_for_pickup",
  OUT_FOR_DELIVERY: "out_for_delivery", PICKED_UP: "out_for_delivery", DELIVERED: "delivered", COMPLETED: "delivered",
};

// A grocery order in the shape of a food order, so one tracking page serves both.
export function normalizeQuickOrder(raw) {
  if (!raw || typeof raw !== "object") return raw;
  const ref = raw.seller || raw.store || raw.storeId || raw.sellerId;
  const seller = ref && typeof ref === "object" ? ref : {};
  const workflow = clean(raw.workflowStatus).toUpperCase();
  const fromWorkflow = workflow.includes("CANCEL") ? "cancelled" : QUICK_WORKFLOW[workflow] || workflow.toLowerCase();
  const point = (loc) => {
    if (Array.isArray(loc?.coordinates)) return loc.coordinates;
    const lng = Number(loc?.lng);
    const lat = Number(loc?.lat);
    return loc?.lng != null && Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
  };
  const name = clean(raw.storeName || raw.sellerName || seller.shopName || seller.name || seller.storeName) || "Store";
  const sellerAddress = clean(seller.location?.formattedAddress || seller.location?.address || seller.address || raw.restaurantAddress);
  const sellerPhone = seller.phone || seller.phoneNumber || "";
  const sellerPoint = point(seller.location);
  const address = raw.address || raw.deliveryAddress || {};
  const addressPoint = point(address.location);
  return {
    ...raw,
    orderType: "quick",
    restaurantName: raw.restaurantName || name,
    restaurantPhone: raw.restaurantPhone || sellerPhone,
    restaurantId: raw.restaurantId || (ref && typeof ref === "object" ? ref : null),
    restaurantAddress: raw.restaurantAddress || sellerAddress,
    status: raw.status || raw.orderStatus || fromWorkflow || "created",
    orderStatus: raw.orderStatus || fromWorkflow || raw.status || "created",
    address: {
      ...address,
      street: address.street || address.address || "",
      formattedAddress: address.formattedAddress || address.address ||
        [address.street, address.city, address.state, address.zipCode].filter(Boolean).join(", "),
      location: addressPoint ? { ...address.location, coordinates: addressPoint } : address.location,
    },
    pickupPoints: raw.pickupPoints?.length
      ? raw.pickupPoints
      : [{
          pickupType: "quick", sourceId: seller._id || seller.id || "store", sourceName: name, phone: sellerPhone, address: sellerAddress,
          location: sellerPoint ? { coordinates: sellerPoint } : undefined,
        }],
    deliveryPartnerId: raw.deliveryPartnerId || raw.deliveryPartner || raw.deliveryBoy || raw.rider || null,
    paymentMethod: raw.paymentMethod || raw.payment?.method || "",
  };
}

export function transformOrderForTracking(apiOrder, previousOrder = null, explicitRestaurantCoords = null, explicitRestaurantAddress = null) {
  const restaurantCoords =
    explicitRestaurantCoords || getRestaurantCoordsFromOrder(apiOrder, previousOrder?.restaurantLocation?.coordinates);
  const restaurantAddress = getRestaurantAddressFromOrder(apiOrder, previousOrder, explicitRestaurantAddress);
  const addr = apiOrder?.address || apiOrder?.deliveryAddress || {};
  const customerCoordsResolved = getCustomerCoordsFromApiOrder(apiOrder, previousOrder);
  const deliveryPartners = buildDeliveryPartners(apiOrder, previousOrder);

  // API responses strip the drop OTP; keep the one received over the socket.
  const deliveryVerification = (() => {
    const prevDV = previousOrder?.deliveryVerification || null;
    const apiDV = apiOrder?.deliveryVerification || null;
    const handoverOtp = apiOrder?.handoverOtp || null;
    if (!prevDV && !apiDV && !handoverOtp) return null;
    const prevDropOtp = prevDV?.dropOtp || null;
    const apiDropOtp = apiDV?.dropOtp || null;
    const merged = { ...(prevDV || {}), ...(apiDV || {}) };
    const finalCode = handoverOtp || prevDropOtp?.code || apiDropOtp?.code;
    if (finalCode || prevDropOtp?.required || apiDropOtp?.required) {
      merged.dropOtp = { ...(prevDropOtp || {}), ...(apiDropOtp || {}), code: finalCode };
    }
    return merged;
  })();

  return {
    id: apiOrder?.orderId || apiOrder?._id,
    mongoId: apiOrder?._id || null,
    orderId: apiOrder?.orderId || apiOrder?._id,
    restaurant:
      apiOrder?.restaurantName ||
      apiOrder?.seller?.shopName ||
      apiOrder?.storeName ||
      apiOrder?.restaurantId?.restaurantName ||
      apiOrder?.restaurantId?.name ||
      apiOrder?.restaurant?.restaurantName ||
      apiOrder?.restaurant?.name ||
      previousOrder?.restaurant ||
      "Restaurant",
    orderType: apiOrder?.orderType || previousOrder?.orderType || "food",
    seller: apiOrder?.seller || previousOrder?.seller || null,
    pickupSources: buildPickupSources(apiOrder, previousOrder, restaurantAddress),
    note: apiOrder?.note ?? previousOrder?.note ?? "",
    preparationTime: apiOrder?.preparationTime ?? previousOrder?.preparationTime ?? null,
    deliveredAt: apiOrder?.deliveryState?.deliveredAt || apiOrder?.deliveredAt || previousOrder?.deliveredAt || null,
    returnEligibility: apiOrder?.returnEligibility || previousOrder?.returnEligibility || null,
    userEmail: apiOrder?.userEmail || apiOrder?.customer?.email || apiOrder?.userId?.email || previousOrder?.userEmail || "",
    restaurantPhone:
      apiOrder?.restaurantPhone ||
      apiOrder?.seller?.phone ||
      apiOrder?.restaurantId?.phone ||
      apiOrder?.restaurantId?.ownerPhone ||
      apiOrder?.restaurant?.phone ||
      apiOrder?.restaurant?.ownerPhone ||
      previousOrder?.restaurantPhone ||
      "",
    restaurantAddress,
    restaurantId: apiOrder?.restaurantId || previousOrder?.restaurantId || null,
    userId: apiOrder?.userId || previousOrder?.userId || null,
    userName: apiOrder?.userName || apiOrder?.customer?.name || apiOrder?.userId?.name || apiOrder?.userId?.fullName || addr?.name || previousOrder?.userName || "",
    userPhone: apiOrder?.userPhone || apiOrder?.customer?.phone || apiOrder?.userId?.phone || addr?.phone || previousOrder?.userPhone || "",
    address: {
      street: addr?.street || previousOrder?.address?.street || "",
      city: addr?.city || previousOrder?.address?.city || "",
      state: addr?.state || previousOrder?.address?.state || "",
      zipCode: addr?.zipCode || previousOrder?.address?.zipCode || "",
      additionalDetails: addr?.additionalDetails || previousOrder?.address?.additionalDetails || "",
      formattedAddress:
        addr?.formattedAddress ||
        (addr?.street && addr?.city
          ? `${addr.street}${addr.additionalDetails ? `, ${addr.additionalDetails}` : ""}, ${addr.city}${addr.state ? `, ${addr.state}` : ""}${addr.zipCode ? ` ${addr.zipCode}` : ""}`
          : previousOrder?.address?.formattedAddress || addr?.city || ""),
      coordinates: customerCoordsResolved || addr?.location?.coordinates || previousOrder?.address?.coordinates || null,
    },
    restaurantLocation: { coordinates: restaurantCoords },
    items:
      apiOrder?.items?.map((item) => ({
        ...item,
        name: item.name,
        variantName: item.variantName || "",
        quantity: item.quantity,
        price: item.price,
        originalPrice: item.originalPrice ?? item.price,
      })) ||
      previousOrder?.items ||
      [],
    total: apiOrder?.pricing?.total || previousOrder?.total || 0,
    status: apiOrder?.orderStatus || apiOrder?.status || previousOrder?.status || "pending",
    deliveryPartners,
    deliveryPartner: deliveryPartners[0] || previousOrder?.deliveryPartner || null,
    deliveryPartnerId:
      apiOrder?.deliveryPartnerId?._id ||
      apiOrder?.deliveryPartnerId ||
      apiOrder?.dispatch?.deliveryPartnerId?._id ||
      apiOrder?.dispatch?.deliveryPartnerId ||
      apiOrder?.assignmentInfo?.deliveryPartnerId ||
      null,
    dispatch: apiOrder?.dispatch || previousOrder?.dispatch || null,
    assignmentInfo: apiOrder?.assignmentInfo || previousOrder?.assignmentInfo || null,
    tracking: apiOrder?.tracking || previousOrder?.tracking || {},
    deliveryState: apiOrder?.deliveryState || previousOrder?.deliveryState || null,
    scheduledAt: apiOrder?.scheduledAt || previousOrder?.scheduledAt || null,
    createdAt: apiOrder?.createdAt || previousOrder?.createdAt || null,
    totalAmount: apiOrder?.pricing?.total || apiOrder?.totalAmount || previousOrder?.totalAmount || 0,
    deliveryFee: apiOrder?.pricing?.deliveryFee || apiOrder?.deliveryFee || previousOrder?.deliveryFee || 0,
    gst: apiOrder?.pricing?.tax || apiOrder?.pricing?.gst || apiOrder?.gst || apiOrder?.tax || previousOrder?.gst || 0,
    packagingFee: apiOrder?.pricing?.packagingFee || apiOrder?.packagingFee || 0,
    platformFee: apiOrder?.pricing?.platformFee || apiOrder?.platformFee || 0,
    discount: apiOrder?.pricing?.discount || apiOrder?.discount || 0,
    subtotal: apiOrder?.pricing?.subtotal || apiOrder?.subtotal || 0,
    paymentMethod: apiOrder?.paymentMethod || apiOrder?.payment?.method || previousOrder?.paymentMethod || null,
    payment: apiOrder?.payment || previousOrder?.payment || null,
    deliveryVerification,
    cancellationReason: apiOrder?.cancellationReason || apiOrder?.cancelMessage || apiOrder?.payment?.refund?.reason || previousOrder?.cancellationReason || null,
    ratings: apiOrder?.ratings?.seller
      ? { ...apiOrder.ratings, restaurant: apiOrder.ratings.seller }
      : apiOrder?.ratings || previousOrder?.ratings || {},
    restaurantRating: apiOrder?.ratings?.restaurant?.rating || apiOrder?.restaurantRating || previousOrder?.restaurantRating || null,
    deliveryPartnerRating:
      apiOrder?.ratings?.deliveryPartner?.rating || apiOrder?.deliveryPartnerRating || previousOrder?.deliveryPartnerRating || null,
  };
}

export function isFoodOrderCancelledStatus(statusRaw) {
  const s = String(statusRaw || "").toLowerCase();
  return s === "cancelled" || s.includes("cancelled");
}

export function mapBackendOrderStatusToUi(raw) {
  const s = String(raw || "").toLowerCase();
  if (!s || s === "pending" || s === "created") return "placed";
  if (s === "scheduled") return "scheduled";
  if (s === "confirmed" || s === "accepted") return "confirmed";
  if (s === "preparing" || s === "processed") return "preparing";
  if (s === "ready" || s === "ready_for_pickup" || s === "reached_pickup" || s === "order_confirmed") return "ready";
  if (s === "picked_up" || s === "out_for_delivery" || s === "en_route_to_delivery") return "on_way";
  if (s === "reached_drop" || s === "at_drop" || s === "at_delivery") return "at_drop";
  if (s === "delivered" || s === "completed") return "delivered";
  if (s.includes("cancelled") || s === "cancelled") return "cancelled";
  return "placed";
}

export function mapOrderToTrackingUiStatus(orderLike) {
  if (!orderLike) return "placed";
  const statusRaw = orderLike.status || orderLike.orderStatus;
  const phase = orderLike.deliveryState?.currentPhase;
  if (isFoodOrderCancelledStatus(statusRaw)) return "cancelled";
  if (statusRaw === "delivered" || statusRaw === "completed") return "delivered";
  const isRiderAccepted =
    orderLike.dispatch?.status === "accepted" ||
    orderLike.assignmentInfo?.status === "accepted" ||
    orderLike.deliveryPartner?.status === "accepted";
  if (phase === "reached_drop" || phase === "at_drop" || statusRaw === "at_drop") return "at_drop";
  if (phase === "en_route_to_delivery" || statusRaw === "picked_up" || statusRaw === "out_for_delivery") return "on_way";
  if (phase === "at_pickup" && orderLike.deliveryPartnerId && isRiderAccepted) return "at_pickup";
  if (phase === "en_route_to_pickup" && orderLike.deliveryPartnerId && isRiderAccepted) return "assigned";
  return mapBackendOrderStatusToUi(statusRaw);
}

export function normalizeLookupId(value) {
  if (value == null) return "";
  const raw = String(value).trim();
  if (!raw || raw === "undefined" || raw === "null") return "";
  return raw;
}

// utils/orderSocketPatch.js lives with the shell components.
export { patchOrderFromSocketPayload, socketPayloadNeedsRefetch } from "../shell/orderSocketPatch";

const paymentOf = (order) => ({
  method: clean(order?.payment?.method || order?.paymentMethod).toLowerCase(),
  status: clean(order?.payment?.status || order?.paymentStatus).toLowerCase(),
  razorpay: order?.payment?.razorpay || {},
});
const ONLINE_METHODS = ["razorpay", "razorpay_qr", "online", "upi", "card"];

// Whether cancelling must ask where the refund goes (wallet or original method).
export function canChooseRefund(order, justPaid = false) {
  const { method, status, razorpay } = paymentOf(order);
  if (!order || ["wallet", "cash", "cod"].includes(method)) return false;
  if (order.orderType === "quick") return justPaid || Boolean(razorpay.paymentId || razorpay.orderId) || ONLINE_METHODS.includes(method);
  if (!["razorpay", "razorpay_qr", "online"].includes(method)) return false;
  return ["paid", "refunded"].includes(status) || (Boolean(razorpay.paymentId) && !["failed", "cancelled"].includes(status));
}

// An online order that was saved but not paid yet: the customer can retry.
export function isAwaitingPayment(order) {
  const { method, status } = paymentOf(order);
  const orderStatus = clean(order?.status).toLowerCase();
  if (!order || method !== "razorpay" || orderStatus.includes("cancel") || orderStatus === "delivered") return false;
  return ["created", "failed", "cancelled", ""].includes(status);
}
