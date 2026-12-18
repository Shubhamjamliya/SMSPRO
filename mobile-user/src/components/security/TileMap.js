// Web security/components/LiveMap.jsx (Leaflet + OpenStreetMap): the trail so far, the start point
// and a pulsing marker at the latest position. Drawn from the same map tiles, so it needs no map key.
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, Path, Polyline } from "react-native-svg";
import { Tx } from "./ui";

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;
const INDIA = { lat: 22.5, lng: 79 };
// OpenStreetMap asks every app to say who it is.
const HEADERS = { "User-Agent": "com.smspro.user (Android)" };

/** Position on the world map at a zoom level, in pixels (Web Mercator). */
const project = ({ lat, lng }, zoom) => {
  const size = TILE * 2 ** zoom;
  const sin = Math.min(0.9999, Math.max(-0.9999, Math.sin((lat * Math.PI) / 180)));
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
};

/** First view: the whole trail, or the position, or India. */
function firstView(points, position, follow, width, height) {
  if (points.length < 2) return position ? { zoom: 16, ...project(position, 16) } : { zoom: 4, ...project(INDIA, 4) };
  const at = points.map((p) => project(p, 0));
  const xs = at.map((p) => p.x);
  const ys = at.map((p) => p.y);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = Math.min((width - 80) / Math.max(x2 - x1, 1e-9), (height - 80) / Math.max(y2 - y1, 1e-9));
  const zoom = Math.min(16, Math.max(MIN_ZOOM, Math.floor(Math.log2(room))));
  const k = 2 ** zoom;
  return follow && position ? { zoom, ...project(position, zoom) } : { zoom, x: ((x1 + x2) / 2) * k, y: ((y1 + y2) / 2) * k };
}

const valid = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

/** Remount with a new `key` to centre it again. */
export default function TileMap({ trail, position, heading, follow = true, height = 320 }) {
  const width = useWindowDimensions().width - 32;
  const points = useMemo(() => (trail || []).filter(valid), [trail]);
  const pos = valid(position) ? position : points[points.length - 1] || null;
  const [view, setView] = useState(() => firstView(points, pos, follow, width, height));
  const posKey = pos ? `${pos.lat},${pos.lng}` : "";
  const [seenKey, setSeenKey] = useState(posKey);
  if (posKey !== seenKey) {
    setSeenKey(posKey);
    if (!seenKey) setView(firstView(points, pos, follow, width, height));
    else if (follow && pos) setView({ zoom: view.zoom, ...project(pos, view.zoom) });
  }

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const scale = useSharedValue(1);
  // The finger movement is now part of `view`.
  useLayoutEffect(() => {
    tx.set(0);
    ty.set(0);
    scale.set(1);
  }, [view, tx, ty, scale]);

  const commit = (dx, dy, s) => {
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(view.zoom + Math.log2(s))));
    const k = 2 ** (zoom - view.zoom);
    const size = TILE * 2 ** zoom;
    setView({ zoom, x: (view.x - dx / s) * k, y: Math.min(size, Math.max(0, (view.y - dy / s) * k)) });
  };

  const pan = Gesture.Pan()
    .minDistance(3)
    .maxPointers(1)
    .onUpdate((e) => {
      tx.set(e.translationX);
      ty.set(e.translationY);
    })
    .onEnd(() => runOnJS(commit)(tx.get(), ty.get(), 1));
  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.set(e.scale);
      tx.set((e.focalX - width / 2) * (1 - e.scale));
      ty.set((e.focalY - height / 2) * (1 - e.scale));
    })
    .onEnd(() => runOnJS(commit)(tx.get(), ty.get(), scale.get()));
  const zoomIn = Gesture.Tap().numberOfTaps(2).onEnd((e) => runOnJS(commit)(width / 2 - e.x, height / 2 - e.y, 2));
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }] }));
  const steady = useAnimatedStyle(() => ({ transform: [{ scale: 1 / scale.get() }] }));

  // Screen position of a world pixel.
  const left = width / 2 - view.x;
  const top = height / 2 - view.y;
  const count = 2 ** view.zoom;
  const tiles = [];
  for (let x = Math.floor(-left / TILE) - 1; x <= Math.floor((width - left) / TILE) + 1; x++) {
    for (let y = Math.max(0, Math.floor(-top / TILE) - 1); y <= Math.min(count - 1, Math.floor((height - top) / TILE) + 1); y++) tiles.push({ x, y });
  }
  const place = (p) => {
    const at = project(p, view.zoom);
    return { x: at.x + left, y: at.y + top };
  };
  const line = points.map(place);
  const marker = pos ? place(pos) : null;
  const path = line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <GestureDetector gesture={Gesture.Race(zoomIn, Gesture.Simultaneous(pinch, pan))}>
      <View accessibilityLabel="Map" collapsable={false} style={[styles.box, { height }]}>
        <Animated.View style={[StyleSheet.absoluteFill, moving]}>
          {tiles.map((t) => (
            <Image
              key={`${view.zoom}/${t.x}/${t.y}`}
              source={{ uri: `https://tile.openstreetmap.org/${view.zoom}/${((t.x % count) + count) % count}/${t.y}.png`, headers: HEADERS }}
              cachePolicy="disk"
              style={{ position: "absolute", left: left + t.x * TILE, top: top + t.y * TILE, width: TILE, height: TILE }}
            />
          ))}
          {line.length > 1 ? (
            <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
              <Polyline points={path} fill="none" stroke="#fff" strokeOpacity={0.9} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
              <Polyline points={path} fill="none" stroke="#1C1A17" strokeOpacity={0.9} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
              <Circle cx={line[0].x} cy={line[0].y} r={6} fill="#16A34A" stroke="#fff" strokeWidth={2.5} />
            </Svg>
          ) : null}
          {marker ? (
            <Animated.View pointerEvents="none" style={[styles.marker, { left: marker.x - 22, top: marker.y - 22 }, steady]}>
              <Pulse />
              <View style={styles.pin}>
                <Svg width={14} height={14} viewBox="0 0 24 24" style={{ transform: [{ rotate: `${Number.isFinite(heading) ? heading : 0}deg` }] }}>
                  <Path d="M12 2 L19 20 L12 16 L5 20 Z" fill="#E8C27A" />
                </Svg>
              </View>
            </Animated.View>
          ) : null}
        </Animated.View>
        <Tx s={9} c="rgba(0,0,0,0.5)" style={{ position: "absolute", right: 8, bottom: 4 }}>© OpenStreetMap</Tx>
      </View>
    </GestureDetector>
  );
}

function Pulse() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration: 1800 }), -1));
    return () => cancelAnimation(t);
  }, [t]);
  const style = useAnimatedStyle(() => ({ opacity: 1 - t.get(), transform: [{ scale: 0.6 + t.get() * 0.8 }] }));
  return <Animated.View style={[styles.pulse, style]} />;
}

const styles = StyleSheet.create({
  box: { borderRadius: 22, overflow: "hidden", backgroundColor: "#ddd" },
  marker: { position: "absolute", width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pulse: { position: "absolute", width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(201,160,74,0.28)" },
  pin: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: "#fff", backgroundColor: "#1C1A17", alignItems: "center", justifyContent: "center", boxShadow: "0px 2px 8px rgba(0,0,0,0.35)" },
});
