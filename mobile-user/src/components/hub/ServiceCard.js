// A hub service card: full-bleed photo, cream icon badge, title, tagline and an arrow.
// Mirrors the web ServiceCard in Frontend/src/modules/common/pages/ModuleSelectionScreen.jsx.
import { useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowRight } from "lucide-react-native";
import { useEnabledModules } from "../../hooks/useEnabledModules";
import { MODULES } from "../../lib/modules";
import Text from "../ui/Text";

/** Enabled services in screen order, each with the admin's photo when one is set. */
export function useHubServices() {
  const { modules, images, loading } = useEnabledModules();
  const services = useMemo(
    () =>
      MODULES.filter((m) => modules[m.moduleKey] !== false).map((m) =>
        images[m.moduleKey] ? { ...m, image: { uri: images[m.moduleKey] } } : m,
      ),
    [modules, images],
  );
  return { services, loading };
}

export default function ServiceCard({ item, index, onPress }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, delay: 30 * index, duration: 300, useNativeDriver: true }).start();
  }, [anim, index]);
  const { Icon } = item;
  return (
    <Animated.View
      style={[
        styles.wrap,
        { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] },
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={item.title}
        style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.97 }] }]}
      >
        <Image source={item.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        <LinearGradient
          colors={["rgba(0,0,0,0)", "rgba(20,14,8,0.55)", "rgba(20,14,8,0.9)"]}
          locations={[0.35, 0.65, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.body}>
          {Icon ? (
            <View style={styles.badge}>
              <Icon size={22} color="#3A2A14" strokeWidth={1.9} />
            </View>
          ) : null}
          <View style={styles.bottom}>
            <View style={{ flexShrink: 1 }}>
              <Text heading={false} style={styles.title} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.tagline} numberOfLines={1}>
                {item.tagline || ""}
              </Text>
            </View>
            <View style={styles.arrow}>
              <ArrowRight size={18} color="#fff" strokeWidth={2.2} />
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "48.3%", aspectRatio: 0.93, borderRadius: 20, boxShadow: "0px 4px 14px rgba(0,0,0,0.14)" },
  card: { flex: 1, borderRadius: 20, overflow: "hidden", backgroundColor: "#3a332c" },
  body: { position: "absolute", left: 12, right: 12, bottom: 12 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#FBF1DC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  bottom: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 6 },
  title: { color: "#fff", fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  tagline: { color: "rgba(255,255,255,0.88)", fontSize: 11.5, marginTop: 2 },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: "rgba(255,255,255,0.9)",
    backgroundColor: "rgba(0,0,0,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
});
