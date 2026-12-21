// The service picker / super-app home. Mirrors Frontend/src/modules/common/pages/ModuleSelectionScreen.jsx
// (web route "/"): photo cards per enabled module, search, location pill, bottom nav (Home / Account).
import { useEffect, useMemo, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { ArrowRight, Bell, ChevronDown, MapPin, Search, ShoppingCart } from "lucide-react-native";
import { NAV_CLEARANCE } from "../components/shell/floating";
import { Text } from "../components/ui";
import { inputFont, Skeleton } from "../components/ui/primitives";
import { useAuth } from "../context/AuthContext";
import { useAppLocation } from "../context/LocationContext";
import { useEnabledModules } from "../hooks/useEnabledModules";
import { HUB, MODULES } from "../lib/modules";

// Web toLocationLabel: "City, State", else area / formatted address; "Current Location" means unset.
function toLocationLabel(loc) {
  if (!loc) return "";
  const label = [loc.city, loc.state].filter(Boolean).join(", ") || loc.area || loc.formattedAddress || "";
  return label === "Current Location" || label === "Select location" ? "" : label;
}

function ServiceCard({ item, index, onPress }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, delay: 30 * index, duration: 300, useNativeDriver: true }).start();
  }, [anim, index]);
  return (
    <Animated.View
      style={[
        styles.cardWrap,
        { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] },
      ]}
    >
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.97 }] }]}>
        <Image source={item.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        <LinearGradient
          colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.6)", "rgba(0,0,0,0.92)"]}
          locations={[0.32, 0.65, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.cardText}>
          <Text heading={false} style={styles.cardTitle}>{item.title}</Text>
          <View style={styles.cardBottom}>
            <Text style={styles.cardTagline} numberOfLines={2}>{item.tagline || ""}</Text>
            <View style={styles.arrow}>
              <ArrowRight size={19} color="#fff" strokeWidth={2.2} />
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function Home() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const { modules, loading } = useEnabledModules();
  const [query, setQuery] = useState("");

  const active = useMemo(() => MODULES.filter((m) => modules[m.moduleKey] !== false), [modules]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return active;
    return active.filter((m) => [m.title, m.tagline].some((t) => (t || "").toLowerCase().includes(q)));
  }, [active, query]);

  const locationLabel = toLocationLabel(location);
  const requireLogin = (path) => router.push(isAuthenticated ? path : { pathname: "/login", params: { from: path } });

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View style={{ flexShrink: 1 }}>
            <Text heading={false} style={styles.brand}>
              SMS<Text heading={false} style={[styles.brand, { color: HUB.primary }]}>PRO</Text>
            </Text>
            <Text style={styles.tagline}>YOUR NEEDS. OUR SERVICES.</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable style={styles.locationPill} onPress={() => router.push({ pathname: "/address-selector", params: { from: "/" } })}>
              <MapPin size={15} color={HUB.primary} fill={HUB.primary} strokeWidth={1.5} />
              <Text style={styles.locationText} numberOfLines={1}>
                {locationLabel || "Set location"}
              </Text>
              <ChevronDown size={14} color={HUB.text} />
            </Pressable>
            <Pressable hitSlop={6} style={styles.iconBtn} onPress={() => requireLogin("/notifications")} accessibilityLabel="Notifications">
              <Bell size={21} color={HUB.text} />
            </Pressable>
            <Pressable hitSlop={6} style={styles.iconBtn} onPress={() => router.push("/food/cart")} accessibilityLabel="Cart">
              <ShoppingCart size={21} color={HUB.text} />
            </Pressable>
          </View>
        </View>
        {active.length > 3 ? (
          <View style={styles.search}>
            <Search size={18} color={HUB.text} />
            <TextInput
              style={[styles.searchInput, inputFont]}
              value={query}
              onChangeText={setQuery}
              placeholder="Search for food, groceries, construction…"
              placeholderTextColor="#9A9088"
            />
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.section}>{query.trim() ? "Results" : "Our Services"}</Text>
        {loading ? (
          <View style={styles.grid}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} style={styles.skeleton} />
            ))}
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No service matches “{query}”</Text>
            <Text style={styles.emptyText}>Try another word, or clear the search to see everything.</Text>
            <Pressable style={styles.emptyBtn} onPress={() => setQuery("")}>
              <Text style={{ color: "#fff", fontWeight: "600", fontSize: 13 }}>Show all services</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.grid}>
            {filtered.map((m, i) => (
              <ServiceCard key={m.id} item={m} index={i} onPress={() => router.push(m.path)} />
            ))}
          </View>
        )}
        <Text style={styles.footer}>© 2026 SMSPRO. All rights reserved.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: HUB.bg },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: HUB.bg },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  brand: { fontSize: 26, fontWeight: "800", color: HUB.text, letterSpacing: -0.5 },
  tagline: { fontSize: 7, letterSpacing: 2.2, color: HUB.muted, marginTop: 2, fontWeight: "500" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: 130,
    backgroundColor: "#fff",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: HUB.line,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  locationText: { fontSize: 12, fontWeight: "500", color: HUB.text, flexShrink: 1 },
  iconBtn: { padding: 8 },
  search: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: HUB.line,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 48,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: HUB.text },
  content: { paddingHorizontal: 16, paddingBottom: NAV_CLEARANCE },
  section: { fontSize: 22, fontWeight: "700", color: HUB.text, marginTop: 12, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  cardWrap: { width: "48.3%", aspectRatio: 1, borderRadius: 14, boxShadow: "0px 3px 10px rgba(0,0,0,0.12)" },
  card: { flex: 1, borderRadius: 14, overflow: "hidden", backgroundColor: "#3a332c" },
  skeleton: { width: "48.3%", aspectRatio: 1, borderRadius: 14, backgroundColor: "#EEE7DC" },
  cardText: { position: "absolute", left: 12, right: 12, bottom: 12 },
  cardTitle: { color: "#fff", fontSize: 15, fontWeight: "600" },
  cardBottom: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 6, marginTop: 3 },
  cardTagline: { color: "rgba(255,255,255,0.8)", fontSize: 11.5, flexShrink: 1 },
  arrow: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center" },
  empty: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: HUB.line, padding: 28, alignItems: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: HUB.text },
  emptyText: { fontSize: 13, color: HUB.muted, marginTop: 4, textAlign: "center" },
  emptyBtn: { marginTop: 16, backgroundColor: HUB.text, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  footer: { textAlign: "center", fontSize: 11, color: HUB.muted, marginTop: 32 },
});
