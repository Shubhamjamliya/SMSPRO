// react-easy-crop: drag to position, pinch or the slider to zoom; reports the crop in image pixels.
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { photoSize } from "./compress";

const clamp = (v, max) => Math.min(max, Math.max(-max, v));
const spread = (touches) => Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);

export default function Cropper({ image, crop, zoom = 1, aspect = 4 / 3, onCropChange, onCropComplete, onZoomChange }) {
  const [box, setBox] = useState(null);
  const [natural, setNatural] = useState(null);
  const start = useRef(null);
  // The size of the photo itself; expo-image reports the size it was scaled down to for drawing.
  useEffect(() => {
    let live = true;
    photoSize(image).then((size) => { if (live) setNatural(size); }, () => {});
    return () => { live = false; };
  }, [image]);
  const fit = box && natural ? Math.min(box.width / natural.width, box.height / natural.height) : 0;
  const shown = fit ? { width: natural.width * fit, height: natural.height * fit } : null;
  const frame = shown ? (shown.width / shown.height > aspect ? { width: shown.height * aspect, height: shown.height } : { width: shown.width, height: shown.width / aspect }) : null;
  const limit = frame ? { x: Math.max(0, (shown.width * zoom - frame.width) / 2), y: Math.max(0, (shown.height * zoom - frame.height) / 2) } : { x: 0, y: 0 };
  const x = clamp(crop.x, limit.x);
  const y = clamp(crop.y, limit.y);
  const report = useRef(onCropComplete);
  useEffect(() => { report.current = onCropComplete; });
  useEffect(() => {
    if (!frame || !fit) return;
    const scale = fit * zoom;
    const width = frame.width / scale;
    const height = frame.height / scale;
    const area = { width, height, x: natural.width / 2 - x / scale - width / 2, y: natural.height / 2 - y / scale - height / 2 };
    report.current?.(area, area);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- frame follows fit and aspect
  }, [x, y, zoom, fit, natural, aspect]);
  const move = (e) => {
    const { touches } = e.nativeEvent;
    const s = start.current;
    if (touches.length > 1) {
      if (!s.pinch) start.current = { ...s, pinch: spread(touches), zoom };
      else onZoomChange?.(Math.min(3, Math.max(1, (s.zoom * spread(touches)) / s.pinch)));
      return;
    }
    if (s.pinch) return;
    onCropChange?.({ x: clamp(s.x + touches[0].pageX - s.px, limit.x), y: clamp(s.y + touches[0].pageY - s.py, limit.y) });
  };
  return (
    <View style={styles.area} onLayout={(e) => setBox(e.nativeEvent.layout)} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => { start.current = { x, y, px: e.nativeEvent.pageX, py: e.nativeEvent.pageY }; }} onResponderMove={move}>
      <Image source={{ uri: image }} contentFit="contain" style={[shown || styles.hidden, { transform: [{ translateX: x }, { translateY: y }, { scale: zoom }] }]} />
      {frame ? <View pointerEvents="none" style={[styles.frame, frame]} /> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  area: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  hidden: { width: 10, height: 10, opacity: 0 },
  frame: { position: "absolute", borderWidth: 1, borderColor: "rgba(255,255,255,0.8)", outlineWidth: 2000, outlineColor: "rgba(0,0,0,0.5)" },
});
