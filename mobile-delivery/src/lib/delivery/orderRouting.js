// Copied verbatim from Frontend/src/modules/DeliveryV2/utils/orderRouting.js (pure JS, shared rules).
const formatCoordinateAddress = (location) => {
  if (!location) return "";
  const lat = Number(location.lat);
  const lng = Number(location.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
};

const isPlaceholderAddressPart = (value) => {
  const normalized = String(value || "").trim().toUpperCase();
  return !normalized || normalized === "NA" || normalized === "N/A";
};

export const formatDeliveryAddressText = (address = {}, fallback = "") => {
  if (!address || typeof address !== "object") {
    return String(fallback || "").trim();
  }

  const explicit = String(
    address.formattedAddress ||
      address.completeAddress ||
      address.customerAddress ||
      fallback ||
      "",
  ).trim();

  const parts = [
    address.street || address.address || address.addressLine1,
    address.additionalDetails || address.landmark,
    address.city,
    address.state,
    address.zipCode || address.pincode,
  ]
    .map((part) => String(part || "").trim())
    .filter((part) => !isPlaceholderAddressPart(part));

  const merged = [...new Set(parts)].join(", ");
  if (merged) return merged;

  if (explicit && !isPlaceholderAddressPart(explicit)) {
    return explicit
      .split(",")
      .map((part) => part.trim())
      .filter((part) => !isPlaceholderAddressPart(part))
      .join(", ");
  }

  return "";
};

export const normalizeLocationPoint = (value) => {
  if (!value || typeof value !== "object") return null;

  if (Array.isArray(value.coordinates) && value.coordinates.length >= 2) {
    const lng = Number(value.coordinates[0]);
    const lat = Number(value.coordinates[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }

  if (value.location && typeof value.location === "object") {
    const nested = normalizeLocationPoint(value.location);
    if (nested) return nested;
  }

  const lat = Number(value.lat ?? value.latitude);
  const lng = Number(value.lng ?? value.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return null;
};

export const normalizePickupPoints = (order) => {
  const isReturn = isReturnPickupTrip(order);
  const raw = Array.isArray(order?.pickupPoints) ? order.pickupPoints : [];
  const explicitOrderType = String(
    order?.orderType || order?.serviceType || order?.type || "",
  )
    .trim()
    .toLowerCase();
  const normalized = raw
    .map((point, index) => {
      const location = normalizeLocationPoint(point?.location);
      if (!location && !isReturn) return null;
      const pickupType = point?.pickupType === "quick" ? "quick" : "food";
      const sourceName = String(
        point?.sourceName ||
          point?.name ||
          (isReturn
            ? order?.customerName || order?.userName || "Customer"
            : pickupType === "quick"
              ? "Seller store"
              : "Restaurant"),
      ).trim();
      const address = String(
        point?.address ||
          point?.formattedAddress ||
          point?.location?.address ||
          point?.location?.formattedAddress ||
          "",
      ).trim();
      return {
        id: point?.legId || `${pickupType || "pickup"}:${point?.sourceId || index}`,
        pickupType,
        sourceId: String(point?.sourceId || ""),
        sourceName,
        address: address || order?.customerAddress || "",
        phone: String(
          point?.phone ||
            point?.contactPhone ||
            order?.customerPhone ||
            order?.userPhone ||
            "",
        ).trim(),
        location,
      };
    })
    .filter(Boolean);

  if (normalized.length > 0) return normalized;

  const dispatchLegLocation = normalizeLocationPoint(
    order?.dispatchLeg?.location ||
      order?.pickupLocation ||
      order?.restaurantLocation ||
      order?.restaurantId,
  );
  const dispatchLegId = String(order?.dispatchLeg?.legId || "").trim();
  if (dispatchLegLocation && dispatchLegId) {
    const pickupType = order?.dispatchLeg?.pickupType === "quick" ? "quick" : "food";
    const sourceName = String(
      order?.dispatchLeg?.sourceName ||
        (pickupType === "quick"
          ? order?.storeName || order?.sellerName || "Seller store"
          : order?.restaurantName || order?.restaurantId?.restaurantName || "Restaurant"),
    ).trim();
    const address = String(
      order?.dispatchLeg?.address ||
        order?.pickupAddress ||
        (pickupType === "quick"
          ? order?.storeAddress || order?.sellerAddress
          : order?.restaurantAddress || order?.restaurantLocation?.address) ||
        "",
    ).trim();

    return [
      {
        id: dispatchLegId,
        pickupType,
        sourceId: String(order?.dispatchLeg?.sourceId || ""),
        sourceName,
        address: address || "",
        phone: String(
          order?.dispatchLeg?.phone ||
            (pickupType === "quick"
              ? order?.storePhone || order?.sellerPhone
              : order?.restaurantPhone || order?.restaurantId?.phone) ||
            "",
        ).trim(),
        location: dispatchLegLocation,
      },
    ];
  }

  const restaurantLocation = normalizeLocationPoint(
    order?.restaurantLocation ||
      order?.restaurantId ||
      order?.storeLocation ||
      order?.sellerLocation ||
      order?.pickup,
  );
  if (!restaurantLocation) return [];
  const moduleKey = String(order?.module || order?.jobType || "")
    .trim()
    .toLowerCase();
  const isTaxiOrPorter =
    explicitOrderType === "taxi" ||
    explicitOrderType === "ride" ||
    explicitOrderType === "porter" ||
    explicitOrderType === "parcel" ||
    moduleKey === "taxi" ||
    moduleKey === "porter" ||
    moduleKey === "ride" ||
    moduleKey === "parcel" ||
    Boolean(order?.rideId) ||
    Boolean(order?.tripId);
  const fallbackPickupType = isTaxiOrPorter
    ? "taxi"
    : explicitOrderType === "quick"
      ? "quick"
      : "food";
  const fallbackSourceName = String(
    fallbackPickupType === "taxi"
      ? order?.pickup?.name || order?.pickup?.label || "Pickup"
      : fallbackPickupType === "quick"
      ? order?.storeName ||
          order?.sellerName ||
          order?.seller?.shopName ||
          order?.seller?.name ||
          "Seller store"
      : order?.restaurantName || order?.restaurantId?.restaurantName || order?.restaurantId?.name || "Restaurant",
  ).trim();
  const fallbackAddress = String(
    fallbackPickupType === "taxi"
      ? order?.pickup?.address || order?.restaurantLocation?.address || ""
      : fallbackPickupType === "quick"
      ? order?.storeAddress ||
          order?.sellerAddress ||
          order?.seller?.location?.address ||
          order?.seller?.location?.formattedAddress ||
          ""
      : order?.restaurantAddress || order?.restaurantLocation?.address || ""
  ).trim();
  const fallbackPhone = String(
    fallbackPickupType === "taxi"
      ? order?.pickup?.phone || order?.customerPhone || ""
      : fallbackPickupType === "quick"
      ? order?.storePhone || order?.sellerPhone || order?.seller?.phone || ""
      : order?.restaurantPhone || order?.restaurantId?.phone || ""
  ).trim();

  return [
    {
      id: `${fallbackPickupType}:primary`,
      pickupType: fallbackPickupType === "taxi" ? "food" : fallbackPickupType,
      sourceId: String(
        fallbackPickupType === "quick"
          ? order?.storeId || order?.sellerId || order?.seller?._id || ""
          : order?.restaurantId?._id || order?.restaurantId || order?.rideId || "",
      ),
      sourceName: fallbackSourceName,
      address: fallbackAddress || "",
      phone: fallbackPhone,
      location: restaurantLocation,
    },
  ];
};

export const getPrimaryPickupLocation = (order) => {
  const pickupPoints = normalizePickupPoints(order);
  return pickupPoints[0]?.location || null;
};

export const isReturnPickupTrip = (order) =>
  String(order?.tripType || "").trim() === "return_pickup" ||
  String(order?.documentType || "").trim() === "seller_return";

export const getReturnPickupStopLabels = () => ({
  pickupLabel: "Pickup From Customer",
  dropLabel: "Drop To Seller",
});

export const enrichReturnDeliveryOrder = (order = {}) => {
  if (!isReturnPickupTrip(order)) return order;

  const dropPoint = order?.dropPoint || null;
  return {
    ...order,
    module: order.module || "quick-commerce",
    sourceType: order.sourceType || "quick-commerce",
    tripType: order.tripType || "return_pickup",
    documentType: order.documentType || "seller_return",
    returnId: order.returnId || order.orderMongoId || order._id || order.id,
    customerName: order.customerName || order.userName || order.pickupPoints?.[0]?.sourceName || "Customer",
    customerPhone: order.customerPhone || order.userPhone || order.pickupPoints?.[0]?.phone || "",
    storeName: order.storeName || dropPoint?.sourceName || order.restaurantName || order.sellerName || "Seller",
    storePhone: order.storePhone || dropPoint?.phone || order.sellerPhone || order.restaurantPhone || "",
    storeAddress: order.storeAddress || dropPoint?.address || order.restaurantAddress || "",
    sellerName: order.sellerName || dropPoint?.sourceName || order.storeName || order.restaurantName || "Seller",
    sellerPhone: order.sellerPhone || dropPoint?.phone || order.storePhone || order.restaurantPhone || "",
    riderEarning:
      order.riderEarning ||
      order.earnings ||
      order.tripEarning ||
      order.walletEarning ||
      0,
    earnings:
      order.earnings ||
      order.riderEarning ||
      order.tripEarning ||
      order.walletEarning ||
      0,
    dropPoint,
  };
};

export const getReturnDropLocation = (order) => {
  const drop = order?.dropPoint;
  if (drop) {
    const location = normalizeLocationPoint(drop?.location);
    if (location) return location;
  }
  return normalizeLocationPoint(
    order?.restaurantLocation ||
      order?.restaurantId ||
      order?.storeLocation ||
      order?.sellerLocation,
  );
};

export const getDeliveryDocumentId = (order) => {
  if (isReturnPickupTrip(order)) {
    return String(order?.returnId || order?.orderMongoId || order?._id || order?.id || "");
  }
  return String(order?.orderId || order?.orderMongoId || order?._id || order?.id || "");
};

export const isMixedOrder = (order) => {
  const explicitType = String(
    order?.orderType || order?.serviceType || order?.type || "",
  )
    .trim()
    .toLowerCase();

  if (explicitType === "mixed") return true;

  const pickupPoints = normalizePickupPoints(order);
  if (pickupPoints.length <= 1) return false;

  const pickupTypes = new Set(
    pickupPoints.map((point) => String(point?.pickupType || "food").toLowerCase()),
  );

  return pickupTypes.size > 1;
};
