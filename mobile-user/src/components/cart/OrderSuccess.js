// Full-screen "Order Placed!" view (Cart.jsx showOrderSuccess), with the CSS confetti loop ported to Animated.
import { LinearGradient } from "expo-linear-gradient";
import { MapPin } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Animated, Dimensions, Easing, Modal, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Text } from "../ui";
import { radius, shadow, tw } from "../../theme/tokens";
import { useCartPalette } from "./palette";

const AnimatedPath = Animated.createAnimatedComponent(Path);

// confettiFall: translateY(-10vh) -> 110vh with 720deg spin, fading out, infinite.
function FallingConfetti({ count, colors, size, round, minDur, spread, maxDelay }) {
  const { width, height } = Dimensions.get("window");
  const [pieces] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      key: i,
      left: Math.random() * width,
      color: colors[Math.floor(Math.random() * colors.length)],
      duration: (minDur + Math.random() * spread) * 1000,
      delay: Math.random() * maxDelay * 1000,
      startRotate: Math.random() * 360,
      value: new Animated.Value(0),
    })),
  );
  useEffect(() => {
    const anims = pieces.map((p) =>
      Animated.sequence([
        Animated.delay(p.delay),
        Animated.loop(Animated.timing(p.value, { toValue: 1, duration: p.duration, easing: Easing.linear, useNativeDriver: true })),
      ]),
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [pieces]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p) => (
        <Animated.View
          key={p.key}
          style={{
            position: "absolute",
            top: -height * 0.1,
            left: p.left,
            width: size,
            height: size,
            borderRadius: round ? size / 2 : 2,
            backgroundColor: p.color,
            opacity: p.value.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [
              { translateY: p.value.interpolate({ inputRange: [0, 1], outputRange: [0, height * 1.2] }) },
              {
                rotate: p.value.interpolate({
                  inputRange: [0, 1],
                  outputRange: [`${p.startRotate}deg`, `${p.startRotate + 720}deg`],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

// SVG props (the check stroke) cannot use the native driver.
function useEntrance(delay, duration = 500, useNativeDriver = true) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver });
    a.start();
    return () => a.stop();
  }, [v, delay, duration, useNativeDriver]);
  return v;
}

const slideUp = (v) => ({
  opacity: v,
  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
});

function SuccessBody({ addressCity, addressText, onTrack, p }) {
  const circle = useEntrance(200, 500);
  const check = useEntrance(500, 500, false);
  const sparkles = useEntrance(300, 600);
  const location = useEntrance(600);
  const message = useEntrance(800);
  const button = useEntrance(1000);
  const [ring] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1500, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [ring]);

  return (
    <View style={styles.content}>
      <Animated.View
        style={{
          marginBottom: 32,
          opacity: circle,
          transform: [{ scale: circle.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) }],
        }}
      >
        <Animated.View
          style={[
            styles.ring,
            {
              borderColor: p.isDark ? "#05df72" : tw.green500,
              opacity: ring.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.3, 0, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.3, 1] }) }],
            },
          ]}
        />
        <LinearGradient
          colors={p.isDark ? [tw.green500, "#00bc7d"] : [tw.green500, tw.green600]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.checkCircle}
        >
          <Svg width={64} height={64} viewBox="0 0 24 24">
            <AnimatedPath
              d="M5 12l5 5L19 7"
              fill="none"
              stroke="#ffffff"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="100"
              strokeDashoffset={check.interpolate({ inputRange: [0, 1], outputRange: [100, 0] })}
            />
          </Svg>
        </LinearGradient>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Animated.View
            key={i}
            style={[
              styles.sparkle,
              {
                backgroundColor: p.isDark ? "#ffdf20" : tw.yellow400,
                opacity: sparkles.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [
                  { rotate: `${i * 60}deg` },
                  { translateY: sparkles.interpolate({ inputRange: [0, 1], outputRange: [0, -80] }) },
                  { scale: sparkles },
                ],
              },
            ]}
          />
        ))}
      </Animated.View>

      <Animated.View style={[{ alignItems: "center" }, slideUp(location)]}>
        <View style={styles.cityRow}>
          <MapPin size={20} color={p.isDark ? "#ff6467" : tw.red500} fill={p.isDark ? "#ff6467" : tw.red500} />
          <Text style={[styles.city, { color: p.white900 }]}>{addressCity}</Text>
        </View>
        <Text style={[styles.addrText, { color: p.isDark ? tw.gray400 : tw.gray500 }]}>{addressText}</Text>
      </Animated.View>

      <Animated.View style={[{ marginTop: 48, alignItems: "center" }, slideUp(message)]}>
        <Text style={[styles.placed, { color: p.isDark ? "#a65d8a" : p.primary }]}>Order Placed!</Text>
        <Text style={{ color: p.isDark ? tw.gray300 : tw.gray600, fontSize: 16 }}>Your delicious food is on its way</Text>
      </Animated.View>

      <Animated.View style={slideUp(button)}>
        <Pressable
          onPress={onTrack}
          style={({ pressed }) => [
            styles.track,
            { backgroundColor: pressed ? p.colors.secondary : p.primary, boxShadow: `0px 10px 15px -3px ${p.primary}33` },
          ]}
        >
          <Text style={styles.trackText}>Track Your Order</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function OrderSuccess({ visible, onTrack, ...rest }) {
  const p = useCartPalette();
  if (!visible) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
      <View style={[styles.center, { backgroundColor: p.isDark ? "#0a0a0a" : "#ffffff" }]}>
        <FallingConfetti
          count={50}
          colors={["#FF6A00", "#2b7fff", "#fe9a00", "#fb2c36", "#E85D04", "#f6339a"]}
          size={12}
          minDur={2}
          spread={2}
          maxDelay={2}
        />
        <SuccessBody {...rest} onTrack={onTrack} p={p} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  content: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 48, width: "100%" },
  ring: { position: "absolute", width: 128, height: 128, borderRadius: 64, borderWidth: 4 },
  checkCircle: { width: 128, height: 128, borderRadius: 64, alignItems: "center", justifyContent: "center", ...shadow["2xl"] },
  sparkle: { position: "absolute", top: 60, left: 60, width: 8, height: 8, borderRadius: 4 },
  cityRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 },
  city: { fontSize: 24, fontWeight: "700" },
  addrText: { fontSize: 16, textAlign: "center" },
  placed: { fontSize: 30, fontWeight: "700", marginBottom: 8 },
  track: { marginTop: 40, paddingVertical: 16, paddingHorizontal: 48, borderRadius: radius.xl },
  trackText: { color: "#ffffff", fontWeight: "600", fontSize: 16 },
});
