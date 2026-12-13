// Native LiveMap (web security/components/LiveMap.jsx, Leaflet): the trail as a line, the start
// point, and the latest position; fits the whole trail unless `follow` keeps the marker centred.
import { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { SLATE } from "./index";

export default function LiveMap({ trail = [], position, follow = true, height = 260, color = "#1F4E85" }) {
  const map = useRef(null);
  const points = useMemo(
    () => trail.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)).map((p) => ({ latitude: p.lat, longitude: p.lng })),
    [trail],
  );
  const pos = position && Number.isFinite(position.lat) ? { latitude: position.lat, longitude: position.lng } : points[points.length - 1] || null;

  useEffect(() => {
    if (!map.current) return;
    if (follow && pos) {
      map.current.animateCamera({ center: pos, zoom: 16 }, { duration: 400 });
    } else if (points.length > 1) {
      map.current.fitToCoordinates(points, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: true });
    }
  }, [follow, pos?.latitude, pos?.longitude, points.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[styles.wrap, { height }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={
          pos
            ? { ...pos, latitudeDelta: 0.01, longitudeDelta: 0.01 }
            : { latitude: 22.7196, longitude: 75.8577, latitudeDelta: 0.2, longitudeDelta: 0.2 }
        }
      >
        {points.length > 1 ? <Polyline coordinates={points} strokeColor={color} strokeWidth={4} /> : null}
        {points.length > 1 ? <Marker coordinate={points[0]} pinColor="green" title="Start" /> : null}
        {pos ? <Marker coordinate={pos} pinColor={color} title="Now" /> : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 20, overflow: "hidden", backgroundColor: SLATE[100], borderWidth: 1, borderColor: SLATE[200] },
});
