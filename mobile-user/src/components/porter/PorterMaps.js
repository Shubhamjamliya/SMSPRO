// Porter's maps: the drawn route sketch of the waiting pages (web MapPreview) and the live trip map
// (web LiveTripMap). The pickup/drop pin map is the taxi one with Porter's pin.
import { MapPin, Navigation } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, G, Line, Path } from "react-native-svg";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import { B } from "../../screens/porter/lib";
import { fetchDrivingRoute } from "../orders/mapGeo";
import { NoMap } from "../taxi/TaxiMaps";

const STEPS = [0, 1 / 3, 2 / 3, 1];

export function MapSketch({ height, style }) {
  const still = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0.35));
  useEffect(() => {
    if (still) return undefined;
    const leg = (toValue) => Animated.timing(t, { toValue, duration: 6000, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([leg(1), leg(0)]));
    loop.start();
    return () => loop.stop();
  }, [t, still]);
  const at = (outputRange) => t.interpolate({ inputRange: STEPS, outputRange });
  return (
    <View style={[{ height, overflow: "hidden", backgroundColor: "#e8eef0" }, style]}>
      <View style={[styles.patch, { left: -24, top: 24, width: 112, height: 80, backgroundColor: "rgba(207,232,210,0.8)" }]} />
      <View style={[styles.patch, { right: 16, bottom: 32, width: 96, height: 96, backgroundColor: "rgba(207,232,210,0.7)" }]} />
      <View style={{ position: "absolute", right: 0, top: 0, width: 128, height: 64, borderBottomLeftRadius: 32, backgroundColor: "rgba(188,216,234,0.8)" }} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <G stroke="#fff" strokeWidth={6} opacity={0.9}>
          <Line x1="-3%" y1="38%" x2="103%" y2="30%" />
          <Line x1="20%" y1="-3%" x2="34%" y2="103%" />
          <Line x1="-3%" y1="78%" x2="103%" y2="86%" />
          <Line x1="74%" y1="-3%" x2="64%" y2="103%" />
        </G>
        <Path d="M 40 175 C 110 140, 120 80, 200 70 S 300 40, 330 30" fill="none" stroke={B} strokeWidth={4} strokeLinecap="round" />
        <Circle cx={37} cy={175} r={11} fill="#2e7d32" fillOpacity={0.2} />
        <Circle cx={37} cy={175} r={7} fill="#2e7d32" />
      </Svg>
      <MapPin size={28} color="#101828" fill="#fff" strokeWidth={2.2} style={{ position: "absolute", left: 318, top: 16 }} />
      <Animated.View style={[styles.car, { transform: [{ translateX: at([36, 120, 200, 300]) }, { translateY: at([165, 112, 60, 30]) }] }]}>
        <Navigation size={16} color="#fff" fill="#fff" />
      </Animated.View>
    </View>
  );
}

const coord = (p) => ({ latitude: p.lat, longitude: p.lng });

function Pin({ point, color }) {
  // Android draws a marker's view once; stop tracking after it has painted.
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPainted(true), 600);
    return () => clearTimeout(id);
  }, []);
  return (
    <Marker coordinate={coord(point)} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={!painted} zIndex={3}>
      <Svg width={32} height={42} viewBox="0 0 36 48">
        <Path d="M18 0C8.6 0 1 7.6 1 17c0 12.4 17 31 17 31s17-18.6 17-31C35 7.6 27.4 0 18 0z" fill={color} />
        <Circle cx={18} cy={17} r={7} fill="#fff" />
      </Svg>
    </Marker>
  );
}

export function TripMap({ pickup, drop, driver, height }) {
  const map = useRef(null);
  const [road, setRoad] = useState([]);

  useEffect(() => {
    if (!pickup || !drop) return undefined;
    let alive = true;
    fetchDrivingRoute(pickup, drop).then((route) => alive && route && setRoad(route.path));
    return () => {
      alive = false;
    };
  }, [pickup?.lat, pickup?.lng, drop?.lat, drop?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const fit = () => {
    const points = [pickup, drop, driver].filter(Boolean).map(coord);
    if (points.length) map.current?.fitToCoordinates(points, { edgePadding: { top: 56, right: 56, bottom: 40, left: 56 }, animated: false });
  };

  // Follow the partner only when they leave the visible part, so a customer can look around.
  useEffect(() => {
    if (!driver) return;
    (async () => {
      const b = await map.current?.getMapBoundaries?.().catch(() => null);
      if (!b) return;
      const inside = driver.lat < b.northEast.latitude && driver.lat > b.southWest.latitude && driver.lng < b.northEast.longitude && driver.lng > b.southWest.longitude;
      if (!inside) map.current?.animateCamera({ center: coord(driver) });
    })();
  }, [driver?.lat, driver?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const center = pickup || drop || driver;
  if (!GOOGLE_MAPS_API_KEY || !center) return <View style={{ height }}><NoMap style={{ backgroundColor: "#E8EEF7" }} /></View>;
  const line = road.length > 1 ? road : pickup && drop ? [pickup, drop] : [];
  return (
    <View style={{ height, backgroundColor: "#E8EEF7" }}>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...coord(center), latitudeDelta: 0.03, longitudeDelta: 0.03 }}
        onMapReady={fit}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {line.length ? <Polyline coordinates={line.map(coord)} strokeColor="rgba(47,107,255,0.85)" strokeWidth={5} /> : null}
        {pickup ? <Pin point={pickup} color="#22C55E" /> : null}
        {drop ? <Pin point={drop} color={B} /> : null}
        {driver ? (
          <Marker coordinate={coord(driver)} anchor={{ x: 0.5, y: 0.5 }} zIndex={5}>
            <View style={styles.driver}>
              <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M8 0l8 16H0z" fill={B} /></Svg>
            </View>
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  patch: { position: "absolute", borderRadius: 24 },
  car: { position: "absolute", left: 0, top: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: B, alignItems: "center", justifyContent: "center", boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.2)" },
  driver: { width: 40, height: 40, borderRadius: 20, borderWidth: 4, borderColor: B, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingBottom: 3 },
});
