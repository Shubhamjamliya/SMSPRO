// Port of Frontend/src/modules/DeliveryV2/components/ui/ActionSlider.jsx: "swipe to confirm".
// Dragging past 80% of the track runs onConfirm; a thrown error snaps the handle back.
import { ChevronRight } from "lucide-react-native";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text } from "../kit";

const HANDLE = 48;
const PAD = 6;

export default function ActionSlider({ label = "Slide to Confirm", lockedLabel = "Action Locked", successLabel = "Confirmed ✓", onConfirm, disabled = false, color = "#FF6A00" }) {
  const [width, setWidth] = useState(0);
  const [success, setSuccess] = useState(false);
  const [x] = useState(() => new Animated.Value(0));
  const maxX = Math.max(0, width - HANDLE - PAD * 2);
  const state = useRef({ disabled, success, maxX, onConfirm });
  useLayoutEffect(() => {
    state.current = { disabled, success, maxX, onConfirm };
  });

  useEffect(() => {
    if (disabled) {
      setSuccess(false);
      x.setValue(0);
    }
  }, [disabled, x]);

  // Created once; the gesture callbacks (not render) read the latest props through `state`.
  // eslint-disable-next-line react-hooks/refs -- refs are read in gesture handlers only
  const [responder] = useState(() =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !state.current.disabled && !state.current.success,
        onMoveShouldSetPanResponder: (_, g) => !state.current.disabled && !state.current.success && Math.abs(g.dx) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => x.setValue(Math.min(state.current.maxX, Math.max(0, g.dx))),
        onPanResponderRelease: async (_, g) => {
          const { maxX: max, onConfirm: confirm } = state.current;
          if (max > 0 && g.dx >= max * 0.8) {
            Animated.timing(x, { toValue: max, duration: 120, useNativeDriver: false }).start();
            setSuccess(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            try {
              await confirm?.();
            } catch {
              setSuccess(false);
              Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
            }
          } else {
            Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
          }
        },
      }),
  );

  const fill = x.interpolate({ inputRange: [0, Math.max(1, maxX)], outputRange: [HANDLE + PAD, Math.max(HANDLE + PAD, width)], extrapolate: "clamp" });

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, disabled ? styles.locked : { backgroundColor: color, boxShadow: "0px 8px 16px -6px rgba(0,0,0,0.25)" }]}
    >
      {!disabled ? <Animated.View style={[styles.fill, { width: success ? "100%" : fill }]} /> : null}
      <Text style={[styles.label, disabled ? { color: "rgba(185,28,28,0.8)" } : null]} numberOfLines={2}>
        {success ? successLabel : disabled ? lockedLabel : label}
      </Text>
      <Animated.View
        {...responder.panHandlers}
        style={[styles.handle, disabled && styles.handleLocked, { transform: [{ translateX: x }] }]}
        accessibilityRole="adjustable"
        accessibilityLabel={disabled ? lockedLabel : label}
        accessibilityActions={[{ name: "activate" }]}
        onAccessibilityAction={async () => {
          if (disabled || success) return;
          setSuccess(true);
          try {
            await onConfirm?.();
          } catch {
            setSuccess(false);
          }
        }}
      >
        <ChevronRight size={24} color={disabled ? "#FCA5A5" : success ? color : "#030712"} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 60, borderRadius: 999, padding: PAD, justifyContent: "center", overflow: "hidden" },
  locked: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", height: 58 },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.2)", borderRadius: 999 },
  label: { position: "absolute", left: 68, right: 20, textAlign: "center", color: "rgba(255,255,255,0.9)", fontWeight: "700", fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase" },
  handle: { width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 14px rgba(0,0,0,0.2)" },
  handleLocked: { width: 40, height: 40, borderWidth: 1, borderColor: "#FECACA" },
});
