// The taxi maps. PickupMap: web PickupMapCard (pin fixed at the centre, the map pans under it).
// RouteMap: web TaxiLiveTrackingMap (dotted arc while waiting, black road line once assigned).
// Both need EXPO_PUBLIC_GOOGLE_MAPS_API_KEY and say so plainly when it is missing.
import { Crosshair, MapPin, Minus, Navigation, Plus, Route } from "lucide-react-native";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import Svg, { Circle, Path } from "react-native-svg";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import useLatest from "../../hooks/useLatest";
import { arcPath, N, ORANGE } from "../../screens/taxi/lib";
import { fetchDrivingRoute } from "../orders/mapGeo";
import { Text } from "../ui";

const INDORE = { lat: 22.7196, lng: 75.8577 };
const ROUTE_REFRESH_MS = 15000;
const STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f3f4f6" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#6b7280" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#dbe4ee" }] },
];
const coord = (p) => ({ latitude: p.lat, longitude: p.lng });
const region = (p, delta = 0.008) => ({ ...coord(p), latitudeDelta: delta, longitudeDelta: delta });

export function NoMap({ style, hint }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.noMap, style]}>
      <MapPin size={32} color="#90a1b9" />
      <Text style={{ fontWeight: "600", color: "#314158" }}>Map unavailable</Text>
      {hint ? <Text style={{ fontSize: 12, color: "#62748e" }}>{hint}</Text> : null}
    </View>
  );
}

/** `onMove(point)` fires when the rider pans. ref.moveTo(point) recentres without reporting a move. */
export function PickupMap({ ref, initial, onMove, locked, noMapStyle, pin }) {
  const map = useRef(null);
  useImperativeHandle(ref, () => ({
    moveTo: (p) => map.current?.animateToRegion(region(p), 350),
  }));
  if (!GOOGLE_MAPS_API_KEY) return <NoMap style={noMapStyle} hint="You can still search for the place." />;
  return (
    <>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={region(initial || INDORE)}
        scrollEnabled={!locked}
        zoomEnabled={!locked}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsMyLocationButton={false}
        onRegionChangeComplete={(r, details) => details?.isGesture && onMove?.({ lat: r.latitude, lng: r.longitude })}
      />
      {pin || <CenterPin />}
    </>
  );
}

function CenterPin() {
  return (
      <View pointerEvents="none" style={styles.centerPin}>
        <View style={styles.pinGlow} />
        <View style={styles.pinRing}>
          <View style={styles.pinDot} />
        </View>
        <Svg width={12} height={24} viewBox="0 0 12 24" fill="none" style={{ marginTop: -2 }}>
          <Path d="M6 1V20M6 20L3.2 16.8M6 20L8.8 16.8" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
  );
}

export function LocateButton({ onPress, busy, disabled, style }) {
  return (
    <Pressable accessibilityLabel="Use current location" onPress={onPress} disabled={busy || disabled} style={[styles.round, style]}>
      {busy ? <ActivityIndicator size="small" color={ORANGE} /> : <Crosshair size={16} color={ORANGE} />}
    </Pressable>
  );
}

function LetterPin({ point, color, letter }) {
  // Android draws a marker's view once; stop tracking after it has painted.
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPainted(true), 600);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker coordinate={coord(point)} anchor={{ x: 0.5, y: 0.96 }} tracksViewChanges={!painted} zIndex={4}>
      <View style={styles.letterPin}>
        <Svg width={44} height={51} viewBox="0 0 48 56" style={StyleSheet.absoluteFill}>
          <Path fill={color} d="M24 2C14.06 2 6 10.06 6 20c0 12.5 18 32 18 32s18-19.5 18-32C42 10.06 33.94 2 24 2z" />
          <Circle cx={24} cy={20} r={9} fill="#fff" />
        </Svg>
        <Text style={[styles.letter, { color }]}>{letter}</Text>
      </View>
    </Marker>
  );
}

export function RouteMap({ pickup, drop, driver, status, preview, locked, onMetrics }) {
  const map = useRef(null);
  const zoomRef = useRef(14);
  const [road, setRoad] = useState([]);
  const lastRouteRef = useRef({ key: "", at: 0 });
  const onMetricsRef = useLatest(onMetrics);

  const from = preview ? pickup : driver || pickup;
  const to = preview || status === "in_progress" || !driver ? drop : pickup;
  const arc = preview && pickup && drop ? arcPath(pickup, drop) : null;
  const line = arc || road;
  const driverRef = useLatest(driver);
  const lineRef = useLatest(line);

  const fit = () => {
    const points = [pickup, drop, preview ? null : driverRef.current, ...lineRef.current].filter(Boolean).map(coord);
    if (points.length) map.current?.fitToCoordinates(points, { edgePadding: { top: 56, right: 56, bottom: 40, left: 40 }, animated: true });
  };
  const fitRef = useLatest(fit);

  // The road line. A moving driver changes `from` every few seconds, so refetch at most every 15 s
  // (the web asks Google on every move).
  useEffect(() => {
    if (preview || !from || !to || !GOOGLE_MAPS_API_KEY) return undefined;
    const key = `${status}:${to.lat},${to.lng}`;
    const last = lastRouteRef.current;
    if (last.key === key && Date.now() - last.at < ROUTE_REFRESH_MS) return undefined;
    lastRouteRef.current = { key, at: Date.now() };
    let alive = true;
    fetchDrivingRoute(from, to).then((route) => {
      if (!alive || !route) return;
      setRoad(route.path);
      onMetricsRef.current?.({ distanceMeters: route.distanceMeters, durationSec: route.durationSec });
      if (last.key !== key) setTimeout(() => fitRef.current(), 50);
    });
    return () => {
      alive = false;
    };
  }, [preview, status, from?.lat, from?.lng, to?.lat, to?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => fitRef.current(), 300);
    return () => clearTimeout(t);
  }, [preview, pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, fitRef]);

  if (!GOOGLE_MAPS_API_KEY) return <NoMap />;

  const zoomBy = async (by) => {
    const camera = await map.current?.getCamera();
    if (!camera) return;
    zoomRef.current = Math.max(3, Math.min(20, (camera.zoom ?? zoomRef.current) + by));
    map.current?.animateCamera({ zoom: zoomRef.current }, { duration: 200 });
  };
  const canFollow = Boolean(driver) && !preview;

  return (
    <>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        customMapStyle={STYLE}
        initialRegion={region(driver || pickup || drop || INDORE, 0.03)}
        onMapReady={() => fitRef.current()}
        scrollEnabled={!locked}
        zoomEnabled={!locked}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {arc ? (
          <Polyline coordinates={arc.map(coord)} strokeColor="#111111" strokeWidth={4} lineDashPattern={[14, 12]} />
        ) : road.length > 1 ? (
          <>
            <Polyline coordinates={road.map(coord)} strokeColor="rgba(0,0,0,0.18)" strokeWidth={10} zIndex={1} />
            <Polyline coordinates={road.map(coord)} strokeColor="#0A0A0A" strokeWidth={5} zIndex={2} />
          </>
        ) : null}
        {pickup ? <LetterPin point={pickup} color="#10B981" letter="P" /> : null}
        {drop ? <LetterPin key={preview ? "red" : "orange"} point={drop} color={preview ? "#EF4444" : ORANGE} letter="D" /> : null}
        {canFollow ? (
          <Marker coordinate={coord(driver)} anchor={{ x: 0.5, y: 0.5 }} rotation={Number(driver.heading) || 0} flat zIndex={5}>
            <View style={styles.driver}>
              <Navigation size={16} color="#fff" fill="#fff" style={{ transform: [{ rotate: "-45deg" }] }} />
            </View>
          </Marker>
        ) : null}
      </MapView>
      <View pointerEvents="box-none" style={styles.controls}>
        <View style={[styles.control, { height: 81 }]}>
          <Pressable accessibilityLabel="Zoom in" onPress={() => zoomBy(1)} style={styles.zoom}>
            <Plus size={16} color={N[700]} />
          </Pressable>
          <View style={{ height: 1, alignSelf: "stretch", backgroundColor: N[100] }} />
          <Pressable accessibilityLabel="Zoom out" onPress={() => zoomBy(-1)} style={styles.zoom}>
            <Minus size={16} color={N[700]} />
          </Pressable>
        </View>
        <Pressable accessibilityLabel="Recenter on driver" disabled={!canFollow} onPress={() => map.current?.animateCamera({ center: coord(driver), zoom: 16 })} style={styles.control}>
          <Crosshair size={16} color={canFollow ? ORANGE : N[300]} />
        </Pressable>
        <Pressable accessibilityLabel="Fit full route" onPress={fit} style={styles.control}>
          <Route size={16} color={N[800]} />
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  noMap: { alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: "#f1f5f9" },
  centerPin: { position: "absolute", left: "50%", top: "50%", width: 44, marginLeft: -22, height: 50, marginTop: -50, alignItems: "center" },
  pinGlow: { position: "absolute", top: -6, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(232,121,168,0.35)" },
  pinRing: { width: 28, height: 28, borderRadius: 14, borderWidth: 2.5, borderColor: "#fff", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(232,121,168,0.45)" },
  pinDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#fff" },
  round: { position: "absolute", right: 12, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 8px 28px rgba(15,23,42,0.18)" },
  letterPin: { width: 44, height: 51, alignItems: "center" },
  letter: { marginTop: 10, fontSize: 11, lineHeight: 16, fontWeight: "800" },
  driver: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: "#fff", backgroundColor: "#111827", alignItems: "center", justifyContent: "center" },
  controls: { position: "absolute", right: 12, bottom: 12, gap: 8 },
  control: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 8px 24px rgba(15,23,42,0.14)" },
  zoom: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
