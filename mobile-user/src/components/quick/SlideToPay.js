// Slide-to-confirm button (web components/shared/SlideToPay.jsx).
import { ChevronRight, ChevronsRight } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { tw } from "../../theme/tokens";
import { Text } from "../ui";

const KNOB = 56;
const PADDING = 8;

export default function SlideToPay({ amount, text = "Slide to Pay", busy, onSuccess }) {
  const [width, setWidth] = useState(0);
  const [done, setDone] = useState(false);
  const x = useSharedValue(0);
  const max = Math.max(1, width - KNOB - PADDING);

  const finish = async () => {
    setDone(true);
    try {
      await onSuccess();
    } finally {
      setDone(false);
      x.set(withSpring(0, { damping: 20 }));
    }
  };
  const pan = Gesture.Pan()
    .enabled(!busy && !done && width > 0)
    .onUpdate((e) => x.set(Math.min(max, Math.max(0, e.translationX))))
    .onEnd(() => {
      if (x.get() >= max * 0.9) {
        x.set(withSpring(max));
        scheduleOnRN(finish);
      } else {
        x.set(withSpring(0, { damping: 20 }));
      }
    });
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { rotate: `${interpolate(x.get(), [0, max], [0, 360])}deg` }] }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [0, max * 0.5], [1, 0], "clamp") }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.get() + KNOB / 2 }));

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${text}, ₹${amount}`}
      accessibilityState={{ disabled: busy || done, busy: busy || done }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={() => !busy && !done && finish()}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.track}
    >
      <Animated.View style={[styles.fill, fillStyle]} />
      {done ? (
        <View style={styles.label}><Text style={{ fontSize: 18, fontWeight: "800", color: "#ffffff" }}>PROCESSING ...</Text></View>
      ) : (
        <Animated.View style={[styles.label, labelStyle]}>
          <Text style={styles.text}>{text.toUpperCase()} <Text style={[styles.text, { color: "rgba(255,255,255,0.4)" }]}>|</Text> ₹{amount}</Text>
          <View style={{ position: "absolute", right: 16 }}><ChevronsRight size={20} color="rgba(255,255,255,0.7)" /></View>
        </Animated.View>
      )}
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.knob, knobStyle]}>
          {busy || done ? <ActivityIndicator color="#FF6A00" /> : <ChevronRight size={28} strokeWidth={3} color="#FF6A00" />}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 64, borderRadius: 32, overflow: "hidden", backgroundColor: tw.red600, justifyContent: "center" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "rgba(255,255,255,0.15)" },
  label: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  text: { fontSize: 14, fontWeight: "800", letterSpacing: 3, color: "#ffffff" },
  knob: { position: "absolute", left: 4, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 18px rgba(242,101,34,0.35)" },
});
