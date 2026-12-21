// Port of Frontend/src/modules/DeliveryV2/hooks/useProximityCheck.js: distance to the current
// pickup / drop target and whether the rider is inside the admin action range. Development builds
// (or EXPO_PUBLIC_ENABLE_RANGE_BYPASS=true) bypass the range, like the web's DEV mode.
import { useMemo } from "react";
import { calculateDistance } from "../lib/delivery/proximity.utils";
import { useDeliveryStore } from "../store/deliveryStore";

const RANGE_BYPASS = __DEV__ || process.env.EXPO_PUBLIC_ENABLE_RANGE_BYPASS === "true";

export function useProximityCheck() {
  const riderLocation = useDeliveryStore((s) => s.riderLocation);
  const activeOrder = useDeliveryStore((s) => s.activeOrder);
  const tripStatus = useDeliveryStore((s) => s.tripStatus);
  const settings = useDeliveryStore((s) => s.settings);

  const target = useMemo(() => {
    if (!activeOrder) return null;
    if (["PICKING_UP", "REACHED_PICKUP", "to_pickup"].includes(tripStatus)) {
      return activeOrder.restaurantLocation || activeOrder.restaurant_location || activeOrder.pickup;
    }
    if (["PICKED_UP", "REACHED_DROP", "to_drop"].includes(tripStatus)) {
      return activeOrder.customerLocation || activeOrder.customer_location || activeOrder.drop;
    }
    return null;
  }, [activeOrder, tripStatus]);

  const actionLimit = tripStatus === "PICKING_UP" ? settings.pickupRangeLimit || 500 : tripStatus === "PICKED_UP" ? settings.deliveryRangeLimit || 500 : 500;
  const distanceToTarget = useMemo(() => {
    if (!riderLocation || !target) return Infinity;
    return calculateDistance(riderLocation.lat, riderLocation.lng, target.lat, target.lng);
  }, [riderLocation, target]);

  return { distanceToTarget, isWithinRange: RANGE_BYPASS || distanceToTarget <= actionLimit, actionLimit, target };
}
