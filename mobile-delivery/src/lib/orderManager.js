// Port of Frontend/src/modules/DeliveryV2/hooks/useOrderManager.js: trip lifecycle actions for
// food / quick-commerce orders, seller return pickups, taxi rides and porter parcel trips.
// API helpers here resolve to the response `data` (errors throw), so success checks are implicit.
import {
  acceptOrder as acceptOrderRequest,
  completeDelivery as completeDeliveryRequest,
  confirmPickup,
  reachedDrop,
  reachedPickup,
  verifyDropOtp,
} from "../api/delivery";
import { porterPartnerApi, taxiPartnerApi } from "../api/partners";
import { toast } from "../components/kit";
import { useDeliveryStore } from "../store/deliveryStore";
import { getFeedEarnings } from "./delivery/feedRequestFormatters";
import {
  enrichReturnDeliveryOrder,
  getDeliveryDocumentId,
  getPrimaryPickupLocation,
  getReturnDropLocation,
  isReturnPickupTrip,
  normalizeLocationPoint,
  normalizePickupPoints,
} from "./delivery/orderRouting";
import { buildPorterActiveOrder, getPorterTripId, isPorterActiveOrder, mapPorterTripStatusToTripStatus } from "./delivery/porterTripFlow";
import { buildTaxiActiveOrder, getTaxiRideId, isTaxiActiveOrder, mapTaxiRideStatusToTripStatus } from "./delivery/taxiRideFlow";
import { normalizeDriverModuleKey } from "./driverModules";

const msg = (err, fallback) => err?.data?.message || err?.message || fallback;
const state = () => useDeliveryStore.getState();

function applyTaxiRide(ride, rideId) {
  const { activeOrder, setActiveOrder } = state();
  setActiveOrder(buildTaxiActiveOrder(ride, rideId, activeOrder));
}
function applyPorterTrip(trip, tripId) {
  const { activeOrder, setActiveOrder } = state();
  setActiveOrder(buildPorterActiveOrder(trip, tripId, activeOrder));
}

const driverShareOf = (ride) =>
  Math.max(0, Number(ride?.fare?.driverShare ?? ride?.fareBreakdown?.driverShare ?? Math.max(0, Number(ride?.fare?.total ?? 0) - Number(ride?.fare?.platformFee ?? 0))));

// GeoJSON [lng, lat] or {latitude, longitude} / {lat, lng} on a ref or its flat keys.
const getLoc = (ref, keysLat, keysLng) => {
  if (!ref) return null;
  if (ref.location) {
    if (Array.isArray(ref.location.coordinates) && ref.location.coordinates.length >= 2) {
      return { lat: ref.location.coordinates[1], lng: ref.location.coordinates[0] };
    }
    return { lat: ref.location.latitude || ref.location.lat, lng: ref.location.longitude || ref.location.lng };
  }
  for (const k of keysLat) if (ref[k] != null) return { lat: ref[k], lng: ref[keysLng[keysLat.indexOf(k)]] };
  return null;
};

function finishWithEarnings(finalOrder) {
  const { activeOrder, setActiveOrder } = state();
  if (!finalOrder) return;
  const merged = { ...activeOrder, ...finalOrder };
  const earning = getFeedEarnings(merged);
  setActiveOrder({ ...merged, earnings: earning, riderEarning: Number(merged.riderEarning) > 0 ? Number(merged.riderEarning) : earning });
}

const requireTaxi = () => {
  const rideId = getTaxiRideId(state().activeOrder);
  if (!rideId) {
    toast.error("Invalid ride");
    throw new Error("Invalid ride");
  }
  return rideId;
};
const requirePorter = () => {
  const tripId = getPorterTripId(state().activeOrder);
  if (!tripId) {
    toast.error("Invalid trip");
    throw new Error("Invalid trip");
  }
  return tripId;
};

export const orderManager = {
  acceptOrder: async (order) => {
    const { setActiveOrder, updateTripStatus } = state();
    const moduleKey =
      normalizeDriverModuleKey(order?.module) ||
      (order?.jobType === "ride" || order?.rideId ? "taxi" : order?.jobType === "parcel" || order?.tripId ? "porter" : "food");

    if (moduleKey === "taxi") {
      const rideId = order?.rideId || order?.orderMongoId || order?.id || order?._id;
      if (!rideId) return toast.error("Invalid ride data");
      try {
        const ride = await taxiPartnerApi.acceptRide(rideId);
        applyTaxiRide(ride, rideId);
        updateTripStatus(mapTaxiRideStatusToTripStatus(ride?.status) || "PICKING_UP");
        toast.success("Ride accepted");
        return ride;
      } catch (err) {
        toast.error(msg(err, "Failed to accept ride"));
        return undefined;
      }
    }

    if (moduleKey === "porter") {
      const tripId = order?.tripId || order?.orderMongoId || order?.id || order?._id;
      if (!tripId) return toast.error("Invalid trip data");
      try {
        const trip = await porterPartnerApi.acceptTrip(tripId);
        applyPorterTrip(trip, tripId);
        updateTripStatus(mapPorterTripStatusToTripStatus(trip?.status) || "PICKING_UP");
        toast.success("Parcel trip accepted");
        return trip;
      } catch (err) {
        toast.error(msg(err, "Failed to accept trip"));
        return undefined;
      }
    }

    const orderId = getDeliveryDocumentId(order);
    if (!orderId) return toast.error("Invalid order data");
    const body = isReturnPickupTrip(order) ? { documentType: "seller_return" } : order?.dispatchLeg?.legId ? { legId: order.dispatchLeg.legId } : {};
    try {
      const result = await acceptOrderRequest(orderId, body);
      const full = result?.order || order;
      const resLoc =
        getLoc(full.restaurantId, ["latitude", "lat"], ["longitude", "lng"]) ||
        getLoc(full, ["restaurant_lat", "restaurantLat", "latitude"], ["restaurant_lng", "restaurantLng", "longitude"]);
      const cusLoc =
        getLoc(full.deliveryAddress, ["latitude", "lat"], ["longitude", "lng"]) ||
        getLoc(full, ["customer_lat", "customerLat", "latitude"], ["customer_lng", "customerLng", "longitude"]);
      const isReturn = isReturnPickupTrip(full);
      setActiveOrder(
        enrichReturnDeliveryOrder({
          ...full,
          orderId: isReturn ? orderId : full.orderId || orderId,
          returnId: full.returnId || (isReturn ? orderId : undefined),
          documentType: full.documentType || (isReturn ? "seller_return" : undefined),
          tripType: full.tripType || (isReturn ? "return_pickup" : undefined),
          pickupPoints: normalizePickupPoints(full),
          restaurantLocation: getPrimaryPickupLocation(full) || normalizeLocationPoint(resLoc) || resLoc,
          customerLocation: cusLoc,
          sellerDropLocation: isReturn ? getReturnDropLocation(full) : cusLoc,
        }),
      );
      updateTripStatus("PICKING_UP");
      return result;
    } catch (err) {
      const text = String(err?.data?.message || "").toLowerCase();
      if (err?.status === 403 && (text.includes("already claimed") || text.includes("someone else") || text.includes("not available for this rider"))) {
        toast.error("Order was accepted by someone else");
      } else {
        toast.error(msg(err, "Network error. Please try again."));
      }
      throw err;
    }
  },

  taxiArrivePickup: async () => {
    const rideId = requireTaxi();
    try {
      const ride = await taxiPartnerApi.markArrived(rideId);
      applyTaxiRide(ride, rideId);
      state().updateTripStatus("REACHED_PICKUP");
      toast.success("Arrived at pickup");
      return ride;
    } catch (err) {
      toast.error(msg(err, "Failed to mark arrived"));
      throw err;
    }
  },

  taxiStartTrip: async (otp) => {
    const rideId = requireTaxi();
    try {
      const ride = await taxiPartnerApi.startRide(rideId, String(otp || "").trim());
      applyTaxiRide(ride, rideId);
      state().updateTripStatus("PICKED_UP");
      toast.success("Trip started");
      return ride;
    } catch (err) {
      toast.error(msg(err, "Invalid OTP. Ask the rider."));
      throw err;
    }
  },

  taxiCompleteTrip: async () => {
    const rideId = requireTaxi();
    const { activeOrder, tripStatus, updateTripStatus } = state();
    try {
      if (String(activeOrder?.status || "").toLowerCase() === "in_progress" || tripStatus === "PICKED_UP") {
        const ride = await taxiPartnerApi.reachDrop(rideId, { distanceKm: activeOrder?.distanceKm, durationMin: activeOrder?.durationMin });
        applyTaxiRide(ride, rideId);
        updateTripStatus("AWAITING_PAYMENT");
        toast("Collect payment to finish");
        return ride;
      }
      const ride = await taxiPartnerApi.completeRide(rideId);
      const share = driverShareOf(ride);
      applyTaxiRide({ ...ride, earnings: share, riderEarning: share }, rideId);
      updateTripStatus("COMPLETED");
      toast.success("Ride completed");
      return ride;
    } catch (err) {
      toast.error(msg(err, "Failed to complete ride"));
      throw err;
    }
  },

  taxiReachDrop: async () => {
    const rideId = requireTaxi();
    const { activeOrder, updateTripStatus } = state();
    try {
      const ride = await taxiPartnerApi.reachDrop(rideId, { distanceKm: activeOrder?.distanceKm, durationMin: activeOrder?.durationMin });
      applyTaxiRide(ride, rideId);
      updateTripStatus("AWAITING_PAYMENT");
      toast("Awaiting payment");
      return ride;
    } catch (err) {
      toast.error(msg(err, "Failed to mark drop reached"));
      throw err;
    }
  },

  taxiCreateCollectQr: async () => {
    const rideId = getTaxiRideId(state().activeOrder);
    if (!rideId) throw new Error("Invalid ride");
    const data = await taxiPartnerApi.createCollectQr(rideId);
    if (data?.ride) {
      applyTaxiRide(data.ride, rideId);
      state().updateTripStatus("AWAITING_PAYMENT");
    }
    return data;
  },

  taxiCollectCash: async () => {
    const rideId = getTaxiRideId(state().activeOrder);
    if (!rideId) throw new Error("Invalid ride");
    const ride = await taxiPartnerApi.collectCash(rideId);
    const share = driverShareOf(ride);
    applyTaxiRide({ ...ride, earnings: share, riderEarning: share }, rideId);
    state().updateTripStatus("COMPLETED");
    toast.success("Cash collected · ride completed");
    return ride;
  },

  taxiRefreshPayment: async () => {
    const rideId = getTaxiRideId(state().activeOrder);
    if (!rideId) return null;
    const ride = await taxiPartnerApi.getPaymentStatus(rideId);
    applyTaxiRide(ride, rideId);
    const s = String(ride?.status || "").toLowerCase();
    if (s === "completed") state().updateTripStatus("COMPLETED");
    else if (s === "awaiting_payment") state().updateTripStatus("AWAITING_PAYMENT");
    return ride;
  },

  /** "Reached pickup" (restaurant / store / taxi pickup / porter pickup). */
  reachPickup: async () => {
    const { activeOrder, updateTripStatus } = state();
    if (isTaxiActiveOrder(activeOrder)) return orderManager.taxiArrivePickup();
    if (isPorterActiveOrder(activeOrder)) {
      const tripId = requirePorter();
      try {
        const trip = await porterPartnerApi.markArrived(tripId);
        applyPorterTrip(trip, tripId);
        updateTripStatus("REACHED_PICKUP");
        toast.success("Arrived at pickup");
        return trip;
      } catch (err) {
        toast.error(msg(err, "Failed to mark arrived"));
        throw err;
      }
    }
    try {
      await reachedPickup(getDeliveryDocumentId(activeOrder), { documentType: isReturnPickupTrip(activeOrder) ? "seller_return" : undefined });
      updateTripStatus("REACHED_PICKUP");
      return undefined;
    } catch (err) {
      toast.error("Failed to update status");
      throw err;
    }
  },

  /** "Picked up": bill photo for food, pickup OTP + photos for returns, start OTP for porter. */
  pickUpOrder: async (billImageUrl, extra = {}) => {
    const { activeOrder, riderLocation, setActiveOrder, updateTripStatus } = state();
    if (isPorterActiveOrder(activeOrder)) {
      const tripId = requirePorter();
      const otp = String(extra?.otp || extra?.customerOtp || "").trim();
      if (!/^\d{6}$/.test(otp)) {
        toast.error("Enter the 6-digit pickup OTP");
        throw new Error("Invalid OTP");
      }
      try {
        const trip = await porterPartnerApi.startTrip(tripId, otp);
        applyPorterTrip(trip, tripId);
        updateTripStatus("LOADING");
        toast.success("OTP verified — loading started");
        return trip;
      } catch (err) {
        toast.error(msg(err, "Invalid OTP. Ask the customer."));
        throw err;
      }
    }
    const orderId = getDeliveryDocumentId(activeOrder);
    const payload = isReturnPickupTrip(activeOrder)
      ? {
          documentType: "seller_return",
          otp: extra?.otp || extra?.customerOtp,
          customerOtp: extra?.otp || extra?.customerOtp,
          pickupImages: extra?.pickupImages || (billImageUrl ? [billImageUrl] : []),
          images: extra?.pickupImages || (billImageUrl ? [billImageUrl] : []),
          billImageUrl,
        }
      : { billImageUrl };
    try {
      const result = await confirmPickup(orderId, {
        confirmedOrderId: activeOrder.displayOrderId || orderId,
        latitude: riderLocation?.lat,
        longitude: riderLocation?.lng,
        ...payload,
      });
      const updated = enrichReturnDeliveryOrder(result?.order || activeOrder);
      if (updated) setActiveOrder(updated);
      updateTripStatus("PICKED_UP");
      return result;
    } catch (err) {
      toast.error(msg(err, "Error confirming pickup"));
      throw err;
    }
  },

  /** Porter: parcel loaded after the loading timer, head to drop. */
  confirmParcelLoaded: async () => {
    if (!isPorterActiveOrder(state().activeOrder)) throw new Error("Not a porter trip");
    const tripId = requirePorter();
    try {
      const trip = await porterPartnerApi.markLoaded(tripId);
      applyPorterTrip(trip, tripId);
      state().updateTripStatus("PICKED_UP");
      toast.success("Parcel loaded — head to drop");
      return trip;
    } catch (err) {
      toast.error(msg(err, "Failed to confirm loaded"));
      throw err;
    }
  },

  /** "Reached drop" (customer / seller / taxi drop / porter drop). */
  reachDrop: async () => {
    const { activeOrder, updateTripStatus } = state();
    if (isTaxiActiveOrder(activeOrder)) return orderManager.taxiReachDrop();
    if (isPorterActiveOrder(activeOrder)) {
      const tripId = requirePorter();
      try {
        const trip = await porterPartnerApi.markAtDrop(tripId, { distanceKm: activeOrder?.distanceKm, durationMin: activeOrder?.durationMin });
        applyPorterTrip(trip, tripId);
        updateTripStatus("AWAITING_PAYMENT");
        toast("Verify drop OTP & collect payment");
        return trip;
      } catch (err) {
        toast.error(msg(err, "Failed to mark drop"));
        throw err;
      }
    }
    try {
      await reachedDrop(getDeliveryDocumentId(activeOrder), { documentType: isReturnPickupTrip(activeOrder) ? "seller_return" : undefined });
      updateTripStatus("REACHED_DROP");
      return undefined;
    } catch (err) {
      toast.error("Failed to notify arrival");
      throw err;
    }
  },

  /** Finish with the customer / seller OTP. */
  completeDelivery: async (otp, options = {}) => {
    const { activeOrder, updateTripStatus } = state();
    if (isPorterActiveOrder(activeOrder)) {
      const tripId = requirePorter();
      const dropOtp = String(otp || options.otp || "").trim();
      try {
        const trip = await porterPartnerApi.completeTrip(tripId, { otp: dropOtp, dropOtp, distanceKm: activeOrder?.distanceKm, durationMin: activeOrder?.durationMin });
        applyPorterTrip(trip, tripId);
        if (String(trip?.status || "").toLowerCase() === "awaiting_payment") {
          updateTripStatus("AWAITING_PAYMENT");
          const due = Number(trip?.payment?.extraDue || 0);
          toast(due > 0 ? `₹${due} still pending — collect payment` : "Waiting for payment");
          return trip;
        }
        updateTripStatus("COMPLETED");
        toast.success("Parcel delivered");
        return trip;
      } catch (err) {
        toast.error(msg(err, "Failed to complete trip"));
        throw err;
      }
    }
    const orderId = getDeliveryDocumentId(activeOrder);
    try {
      if (isReturnPickupTrip(activeOrder)) {
        const res = await completeDeliveryRequest(orderId, { otp, sellerOtp: otp, documentType: "seller_return" });
        finishWithEarnings(res?.order || activeOrder);
        updateTripStatus("COMPLETED");
        return undefined;
      }
      const verified = await verifyDropOtp(orderId, otp);
      let finalOrder = verified?.order || activeOrder;
      try {
        const res = await completeDeliveryRequest(orderId, { otp, rating: 5, paymentMode: options.paymentMode });
        if (res?.order) finalOrder = res.order;
      } catch {
        // The OTP is verified; completion is reconciled by the backend.
      }
      finishWithEarnings(finalOrder);
      updateTripStatus("COMPLETED");
      return undefined;
    } catch (err) {
      toast.error(msg(err, "Invalid OTP. Please check with customer."));
      throw err;
    }
  },

  resetTrip: () => state().clearActiveOrder(),

  porterCollectCash: async (otp) => {
    const tripId = getPorterTripId(state().activeOrder);
    if (!tripId) throw new Error("Invalid trip");
    const trip = await porterPartnerApi.collectCash(tripId, { otp: String(otp || "").trim() });
    applyPorterTrip(trip, tripId);
    state().updateTripStatus("COMPLETED");
    toast.success("Cash collected · parcel delivered");
    return trip;
  },

  porterCreateCollectQr: async (otp) => {
    const tripId = getPorterTripId(state().activeOrder);
    if (!tripId) throw new Error("Invalid trip");
    const data = await porterPartnerApi.createCollectQr(tripId, { otp: String(otp || "").trim() });
    if (data?.trip) {
      applyPorterTrip(data.trip, tripId);
      state().updateTripStatus("AWAITING_PAYMENT");
    }
    return data;
  },

  porterRefreshPayment: async () => {
    const tripId = getPorterTripId(state().activeOrder);
    if (!tripId) return null;
    const trip = await porterPartnerApi.getPaymentStatus(tripId);
    applyPorterTrip(trip, tripId);
    const s = String(trip?.status || "").toLowerCase();
    if (s === "completed") state().updateTripStatus("COMPLETED");
    else if (s === "awaiting_payment") state().updateTripStatus("AWAITING_PAYMENT");
    return trip;
  },
};
