// Finds the pickup and drop points of an order and shows the live map, or a plain grey block
// when a point is unknown or the map itself fails.
import { Component, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../ui";
import { tw } from "../../theme/tokens";
import DeliveryTrackingMap from "./DeliveryTrackingMap";
import { getRestaurantCoordsFromOrder } from "./orderUtils";

const toPoint = (coords) => {
  const [lng, lat] = (Array.isArray(coords) ? coords : []).map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};

class MapBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <View style={[styles.box, styles.empty]}><Text style={{ fontSize: 14, color: tw.gray600 }}>Live map unavailable right now</Text></View>;
  }
}

export default function TrackingMap({ orderId, order, defaultAddress, onEtaUpdate }) {
  const restaurant = order.restaurantLocation?.coordinates || getRestaurantCoordsFromOrder(order);
  const customer = order.address?.coordinates || defaultAddress?.location?.coordinates;
  const pickupKey = restaurant?.join(",");
  const dropKey = customer?.join(",");
  // Keyed on the numbers: every refresh brings new arrays with the same point.
  const pickup = useMemo(() => toPoint(pickupKey?.split(",")), [pickupKey]);
  const drop = useMemo(() => toPoint(dropKey?.split(",")), [dropKey]);
  const ids = useMemo(() => [order.orderId, order.mongoId, orderId].filter(Boolean), [order.orderId, order.mongoId, orderId]);

  if (!pickup || !drop) return <View style={[styles.box, styles.empty]} />;
  return (
    <MapBoundary>
      <View style={styles.box}>
        <DeliveryTrackingMap orderId={orderId} orderTrackingIds={ids} restaurantCoords={pickup} customerCoords={drop} order={order} onEtaUpdate={onEtaUpdate} />
      </View>
    </MapBoundary>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%", height: 450 },
  empty: { alignItems: "center", justifyContent: "center", backgroundColor: tw.gray200 },
});
