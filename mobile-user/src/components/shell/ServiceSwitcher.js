// Port of Frontend/src/modules/common/components/FloatingServiceSwitcher.jsx: the round button on each
// service's home that opens the "Switch Service" panel.
import { LinearGradient } from "expo-linear-gradient";
import { router, usePathname } from "expo-router";
import {
  CalendarCheck,
  CarTaxiFront,
  ChevronRight,
  HardHat,
  LayoutGrid,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useEnabledModules } from "../../hooks/useEnabledModules";
import Text from "../ui/Text";

export const SWITCHER_PATHS = new Set(["/food", "/quick", "/porter", "/taxi", "/services", "/construction", "/amc", "/security"]);

const ITEMS = [
  { moduleKey: "food", title: "Food Delivery", tagline: "Order top meals", path: "/food", Icon: UtensilsCrossed, colors: ["#fb2c36", "#ff6900"], badge: "500+ Outlets" },
  { moduleKey: "quickCommerce", title: "Quick Commerce", tagline: "10 Min Groceries", path: "/quick", Icon: ShoppingBag, colors: ["#00bc7d", "#009689"], badge: "10 Mins" },
  { moduleKey: "porter", title: "Porter Courier", tagline: "Instant Parcel", path: "/porter", Icon: Truck, colors: ["#155dfc", "#4f39f6"], badge: "OTP Track" },
  { moduleKey: "taxi", title: "Taxi & Rides", tagline: "Cabs & Auto Rides", path: "/taxi", Icon: CarTaxiFront, colors: ["#fe9a00", "#ff6900"], badge: "Best Fares" },
  { moduleKey: "serviceProvider", title: "Home Services", tagline: "Repair & Maintenance", path: "/services", Icon: Wrench, colors: ["#0092b8", "#155dfc"], badge: "Verified Pros" },
  { moduleKey: "construction", title: "Construction", tagline: "Civil Work & Quotes", path: "/construction", Icon: HardHat, colors: ["#f54900", "#e17100"], badge: "Pro Quotes" },
  { moduleKey: "amc", title: "AMC", tagline: "Annual maintenance plans", path: "/amc", Icon: CalendarCheck, colors: ["#7f22fe", "#9810fa"], badge: "Yearly Cover" },
  { moduleKey: "security", title: "QR Security", tagline: "Scan-to-alert QR tags", path: "/security", Icon: ShieldCheck, colors: ["#292524", "#0c0a09"], iconColor: "#ffd230", badge: "Private alerts" },
];

function HubIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect x="3" y="3" width="11" height="11" rx="4" fill="#ff8904" />
      <Rect x="18" y="3" width="11" height="11" rx="4" fill="#00d492" />
      <Rect x="3" y="18" width="11" height="11" rx="4" fill="#51a2ff" />
      <Rect x="18" y="18" width="11" height="11" rx="4" fill="#c27aff" />
      <Circle cx="16" cy="16" r="6" fill="#0f172b" />
      <Path d="M16.5 11.5L13.5 16.5H16.5L15.5 20.5L18.5 15.5H15.5L16.5 11.5Z" fill="#ff6900" />
    </Svg>
  );
}

function Ping() {
  const still = useReducedMotion();
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return undefined;
    const loop = Animated.loop(Animated.timing(anim, { toValue: 1, duration: 1000, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [anim, still]);
  if (still) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ping,
        {
          opacity: anim.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.25, 0, 0] }),
          transform: [{ scale: anim.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 2, 2] }) }],
        },
      ]}
    />
  );
}

export default function ServiceSwitcher({ bottom }) {
  const pathname = usePathname();
  const { modules } = useEnabledModules();
  const [open, setOpen] = useState(false);

  const go = (path) => {
    setOpen(false);
    if (path === pathname) return;
    // Services sit next to each other above the hub, so Back always returns to the hub.
    router.dismissTo("/");
    if (path !== "/") router.push(path);
  };

  const fab = (
    <Pressable onPress={() => setOpen((v) => !v)} accessibilityLabel="Switch Services" style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.94 }] }]}>
      {open ? <X size={24} color="#fff" strokeWidth={2.5} /> : <HubIcon size={28} />}
    </Pressable>
  );

  return (
    <>
      <View pointerEvents="box-none" style={[styles.anchor, { bottom }]}>
        <Ping />
        {fab}
      </View>
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View pointerEvents="box-none" style={[styles.anchor, { bottom }]}>
          <View style={styles.panel}>
            <View style={styles.head}>
              <View style={styles.headIcon}>
                <HubIcon size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text heading style={styles.title}>Switch Service</Text>
                <Text style={styles.subtitle}>SMSPRO Super-App</Text>
              </View>
              <Pressable onPress={() => setOpen(false)} hitSlop={8} style={styles.close} accessibilityLabel="Close">
                <X size={16} color="#62748e" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
              {ITEMS.filter((m) => modules[m.moduleKey] !== false).map(({ Icon, ...item }) => {
                const current = item.path === pathname;
                return (
                  <Pressable key={item.moduleKey} onPress={() => go(item.path)} style={[styles.row, current && styles.rowActive]}>
                    <LinearGradient colors={item.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.rowIcon}>
                      <Icon size={18} color={item.iconColor || "#fff"} strokeWidth={2.2} />
                    </LinearGradient>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.rowTop}>
                        <Text numberOfLines={1} style={styles.rowTitle}>{item.title}</Text>
                        <Text style={current ? styles.active : styles.badge}>{current ? "ACTIVE" : item.badge}</Text>
                      </View>
                      <Text numberOfLines={1} style={styles.rowSub}>{item.tagline}</Text>
                    </View>
                    <ChevronRight size={16} color={current ? "#ff6900" : "#cad5e2"} />
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.foot}>
              <Pressable onPress={() => go("/")}>
                <LinearGradient colors={["#ff6900", "#ff2056", "#fb2c36"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.all}>
                  <LayoutGrid size={14} color="#fff" />
                  <Text style={styles.allText}>View All Services Grid</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
          {fab}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", right: 16, alignItems: "flex-end" },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f172b",
    borderWidth: 2,
    borderColor: "#fff",
    boxShadow: "0px 10px 25px rgba(15,23,42,0.35)",
  },
  ping: { position: "absolute", right: -4, bottom: -4, width: 60, height: 60, borderRadius: 30, backgroundColor: "#ff6900" },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(2,6,24,0.4)" },
  panel: {
    width: 310,
    marginBottom: 12,
    padding: 16,
    borderRadius: 24,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.8)",
    boxShadow: "0px 25px 50px -12px rgba(0,0,0,0.25)",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 12, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: "#f1f5f9" },
  headIcon: { width: 32, height: 32, borderRadius: 12, backgroundColor: "#0f172b", alignItems: "center", justifyContent: "center" },
  title: { fontSize: 14, lineHeight: 18, fontWeight: "900", color: "#0f172b" },
  subtitle: { fontSize: 10, fontWeight: "600", color: "#90a1b9" },
  close: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#f1f5f9", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: "#f1f5f9", backgroundColor: "rgba(248,250,252,0.7)" },
  rowActive: { backgroundColor: "rgba(255,247,237,0.9)", borderColor: "#ffb86a" },
  rowIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 },
  rowTitle: { flexShrink: 1, fontSize: 12, fontWeight: "900", color: "#0f172b" },
  rowSub: { marginTop: 2, fontSize: 10, fontWeight: "500", color: "#62748e" },
  badge: { fontSize: 9, fontWeight: "700", color: "#90a1b9", backgroundColor: "rgba(226,232,240,0.6)", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: "hidden" },
  active: { fontSize: 9, fontWeight: "800", letterSpacing: 0.2, color: "#fff", backgroundColor: "#ff6900", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  foot: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  all: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, borderRadius: 12 },
  allText: { fontSize: 12, fontWeight: "800", color: "#fff" },
});
