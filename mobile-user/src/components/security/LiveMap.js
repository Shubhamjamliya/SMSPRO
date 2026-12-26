// Web security/components/LiveMap.jsx (Google Maps): the trail so far, the start point and a marker
// at the latest position. Needs EXPO_PUBLIC_GOOGLE_MAPS_API_KEY and says so plainly when it is missing.
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import Svg, { Path } from "react-native-svg";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import useLatest from "../../hooks/useLatest";
import { NoMap } from "../taxi/TaxiMaps";

const INDIA = { latitude: 22.5, longitude: 79, latitudeDelta: 25, longitudeDelta: 25 };
const ZOOM = 16;
const coord = (p) => ({ latitude: p.lat, longitude: p.lng });
const valid = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

/** Remount with a new `key` to centre it again. */
export default function LiveMap({ trail, position, heading, follow = true, height = 320 }) {
  const map = useRef(null);
  const points = useMemo(() => (trail || []).filter(valid).map(coord), [trail]);
  const pos = valid(position) ? coord(position) : points[points.length - 1] || null;
  const fitted = useRef(false);
  const pointsRef = useLatest(points);
  const posRef = useLatest(pos);

  const fit = () => {
    const line = pointsRef.current;
    const at = posRef.current;
    if (line.length > 1) {
      map.current?.fitToCoordinates(at ? [...line, at] : line, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false });
      fitted.current = true;
    } else if (at) {
      map.current?.setCamera({ center: at, zoom: ZOOM });
      fitted.current = true;
    }
  };

  const posKey = pos ? `${pos.latitude},${pos.longitude}` : "";
  useEffect(() => {
    if (!posKey) return;
    if (!fitted.current) fit();
    else if (follow) map.current?.animateCamera({ center: posRef.current }, { duration: 400 });
  }, [posKey, follow]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <View style={[styles.box, { height }]}>
        <NoMap hint="Set the Google Maps key to see the map." />
      </View>
    );
  }

  return (
    <View style={[styles.box, { height }]}>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={pos ? { ...pos, latitudeDelta: 0.01, longitudeDelta: 0.01 } : INDIA}
        onMapReady={fit}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsMyLocationButton={false}
      >
        {points.length > 1 ? (
          <>
            <Polyline coordinates={points} strokeColor="rgba(255,255,255,0.9)" strokeWidth={8} zIndex={1} />
            <Polyline coordinates={points} strokeColor="rgba(28,26,23,0.9)" strokeWidth={4.5} zIndex={2} />
            <Marker coordinate={points[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={3}>
              <View style={styles.start} />
            </Marker>
          </>
        ) : null}
        {pos ? <PositionMarker coordinate={pos} heading={heading} /> : null}
      </MapView>
    </View>
  );
}

function PositionMarker({ coordinate, heading }) {
  // Android draws a marker's view once; stop tracking after it has painted.
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPainted(true), 600);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} rotation={Number.isFinite(heading) ? heading : 0} flat tracksViewChanges={!painted} zIndex={5}>
      <View style={styles.halo}>
        <View style={styles.pin}>
          <Svg width={14} height={14} viewBox="0 0 24 24">
            <Path d="M12 2 L19 20 L12 16 L5 20 Z" fill="#E8C27A" />
          </Svg>
        </View>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 22, overflow: "hidden", backgroundColor: "#EEE7DC" },
  start: { width: 14, height: 14, borderRadius: 7, borderWidth: 2.5, borderColor: "#fff", backgroundColor: "#16A34A" },
  halo: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(201,160,74,0.28)" },
  pin: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: "#fff", backgroundColor: "#1C1A17", alignItems: "center", justifyContent: "center" },
});
