// Port of DeliveryV2 components/map/LiveMap.jsx on react-native-maps: rider marker, pickup / drop
// pins (P / D for taxi), the driving route to the current target (refreshed 5s / 20s / 60s by
// distance, like the web), delivery zones, and follow-the-rider camera.
import { MapPin, Store, User } from "lucide-react-native";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker, Polygon, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { api } from "../../api/client";
import { normalizeLocationPoint, normalizePickupPoints } from "../../lib/delivery/orderRouting";
import { isTaxiActiveOrder } from "../../lib/delivery/taxiRideFlow";
import { distanceMeters, fetchDrivingRoute, parsePoint, toLatLng } from "../../lib/mapGeo";
import { useDeliveryStore } from "../../store/deliveryStore";
import { colors } from "../../theme/tokens";
import { Text } from "../kit";

const MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f5f5f5" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#616161" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f5f5f5" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#eeeeee" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#c9c9c9" }] },
];

const DEFAULT_REGION = { latitude: 22.7196, longitude: 75.8577, latitudeDelta: 0.05, longitudeDelta: 0.05 };
const zoomToDelta = (zoom) => 360 / 2 ** Math.max(1, Math.min(21, zoom));

// Android snapshots a custom marker view; keep tracking changes briefly so the SVG icon gets drawn.
function PinMarker({ coordinate, ...pin }) {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTracks(false), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={tracks}>
      <Pin {...pin} />
    </Marker>
  );
}

function Pin({ color, letter, icon: Icon }) {
  return (
    <View style={{ alignItems: "center" }}>
      <View style={[styles.pin, { backgroundColor: color }]}>
        {letter ? <Text style={{ color: "#fff", fontWeight: "900", fontSize: 13 }}>{letter}</Text> : <Icon size={16} color="#fff" />}
      </View>
      <View style={[styles.pinTail, { borderTopColor: color }]} />
    </View>
  );
}

// Web /MapRider.png at 48x72 (the web's 72px box, object-contain); @2x/@3x variants sit next to it.
const RIDER_ICON = require("../../../assets/map-rider.png");

/**
 * Simulation (web DeliveryHomeV2 sim mode): `simPath` is the route being replayed and, while
 * `simLocked`, the route is frozen and drawn from the rider to the end of `simPath`.
 * `onPath` receives each fetched road route so the screen can replay it.
 */
const LiveMap = forwardRef(function LiveMap({ zoom = 14, onMapPress, onRoute, onPath, simPath = [], simIndex = 0, simLocked = false }, ref) {
  const riderLocation = useDeliveryStore((s) => s.riderLocation);
  const activeOrder = useDeliveryStore((s) => s.activeOrder);
  const tripStatus = useDeliveryStore((s) => s.tripStatus);
  const mapRef = useRef(null);
  const [route, setRoute] = useState(null);
  const [zones, setZones] = useState([]);
  const lastRouteAt = useRef(0);
  const centeredRef = useRef(null);
  const onRouteRef = useRef(onRoute);
  const onPathRef = useRef(onPath);
  useEffect(() => {
    onRouteRef.current = onRoute;
    onPathRef.current = onPath;
  });
  const isTaxi = isTaxiActiveOrder(activeOrder);
  const rider = parsePoint(riderLocation);

  useImperativeHandle(ref, () => ({
    panTo: (p) => mapRef.current?.animateCamera({ center: toLatLng(p) }, { duration: 400 }),
  }));

  const toPickup = ["PICKING_UP", "REACHED_PICKUP", "to_pickup"].includes(tripStatus);
  const toDrop = ["PICKED_UP", "REACHED_DROP", "to_drop", "AWAITING_PAYMENT"].includes(tripStatus);
  const pickupStops = useMemo(() => normalizePickupPoints(activeOrder), [activeOrder]);
  const pickup = useMemo(
    () => parsePoint(normalizeLocationPoint(activeOrder?.restaurantLocation) || normalizeLocationPoint(activeOrder?.pickup) || pickupStops[0]?.location),
    [activeOrder, pickupStops],
  );
  const drop = useMemo(() => parsePoint(normalizeLocationPoint(activeOrder?.customerLocation) || normalizeLocationPoint(activeOrder?.drop)), [activeOrder]);
  const target = toPickup ? pickup : toDrop ? drop : null;  const mixedWaypoints = useMemo(() => {
    if (!activeOrder || toDrop || String(activeOrder?.orderType || "").toLowerCase() !== "mixed") return [];
    return pickupStops.map((p) => parsePoint(p.location)).filter(Boolean);
  }, [activeOrder, toDrop, pickupStops]);
  const destination = mixedWaypoints.length && drop ? drop : target;

  // Reset the route on a new trip phase.
  useEffect(() => {
    setRoute(null);
    lastRouteAt.current = 0;
  }, [tripStatus, activeOrder?._id, activeOrder?.id, activeOrder?.rideId]);

  // Route refresh: 5s within 500m, 20s within 2km, 60s beyond.
  useEffect(() => {
    if (!rider || !destination || simLocked) return;
    const dist = target ? distanceMeters(rider, target) : 0;
    const throttle = dist > 2000 ? 60000 : dist > 500 ? 20000 : 5000;
    if (route && Date.now() - lastRouteAt.current < throttle) return;
    lastRouteAt.current = Date.now();
    let cancelled = false;
    fetchDrivingRoute(rider, destination, mixedWaypoints).then((r) => {
      if (cancelled || !r) return;
      setRoute(r);
      onRouteRef.current?.(r);
      if (r.path?.length > 1) onPathRef.current?.(r.path);
    });
    return () => {
      cancelled = true;
    };
  }, [rider?.lat, rider?.lng, destination?.lat, destination?.lng, simLocked]); // eslint-disable-line react-hooks/exhaustive-deps

  // While simulating, draw what is left of the replayed route from the rider's current spot.
  const linePath = useMemo(() => {
    if (simLocked && simPath.length > 1) return rider ? [rider, ...simPath.slice(simIndex + 1)] : simPath;
    return route?.path || [];
  }, [simLocked, simPath, simIndex, rider, route]);

  useEffect(() => {
    api
      .get("/food/zones/public")
      .then((res) => {
        const list = (res?.data?.zones || [])
          .map((z) => ({ id: z._id || z.id || z.name, paths: (z.coordinates || []).map((c) => ({ latitude: c.latitude, longitude: c.longitude })) }))
          .filter((z) => z.paths.length >= 3);
        setZones(list);
      })
      .catch(() => {});
  }, []);

  // Follow the rider: first fix centres, then re-centre after ~30m of movement.
  useEffect(() => {
    if (!rider || !mapRef.current) return;
    if (!centeredRef.current || distanceMeters(rider, centeredRef.current) > 30) {
      centeredRef.current = rider;
      mapRef.current.animateCamera({ center: toLatLng(rider) }, { duration: 500 });
    }
  }, [rider?.lat, rider?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    mapRef.current?.animateCamera({ zoom }, { duration: 250 });
  }, [zoom]);

  const initial = rider ? { latitude: rider.lat, longitude: rider.lng, latitudeDelta: zoomToDelta(zoom), longitudeDelta: zoomToDelta(zoom) } : DEFAULT_REGION;

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      provider={PROVIDER_GOOGLE}
      initialRegion={initial}
      customMapStyle={MAP_STYLE}
      showsUserLocation={false}
      showsMyLocationButton={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      onPress={onMapPress}
    >
      {zones.map((z) => (
        <Polygon key={z.id} coordinates={z.paths} strokeColor="rgba(255,106,0,0.45)" fillColor="rgba(255,106,0,0.06)" strokeWidth={1.5} />
      ))}
      {linePath.length > 1 ? <Polyline coordinates={linePath.map(toLatLng)} strokeColor={isTaxi ? "#111827" : colors.primary} strokeWidth={5} /> : null}
      {activeOrder && pickup && (toPickup || isTaxi) ? <PinMarker coordinate={toLatLng(pickup)} color="#10B981" letter={isTaxi ? "P" : null} icon={Store} /> : null}
      {!isTaxi && toPickup
        ? pickupStops.slice(1).map((p) => {
            const pt = parsePoint(p.location);
            return pt ? <PinMarker key={p.id || `${pt.lat},${pt.lng}`} coordinate={toLatLng(pt)} color="#10B981" icon={Store} /> : null;
          })
        : null}
      {activeOrder && drop ? <PinMarker coordinate={toLatLng(drop)} color="#EF4444" letter={isTaxi ? "D" : null} icon={isTaxi ? MapPin : User} /> : null}
      {rider ? (
        <Marker coordinate={toLatLng(rider)} anchor={{ x: 0.5, y: 0.5 }} flat image={RIDER_ICON} rotation={Number(riderLocation?.heading) || 0} zIndex={10} />
      ) : null}
    </MapView>
  );
});

export default LiveMap;

const styles = StyleSheet.create({
  pin: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  pinTail: { width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9, borderLeftColor: "transparent", borderRightColor: "transparent", marginTop: -2 },
});
