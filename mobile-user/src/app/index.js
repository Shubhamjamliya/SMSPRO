// The service picker / super-app home. Mirrors Frontend/src/modules/common/pages/ModuleSelectionScreen.jsx
// (web route "/"): photo cards per enabled module, search, location pill, bottom nav (Home / Services / Account).
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { Bell, ChevronDown, ChevronRight, MapPin, Search, ShoppingCart } from "lucide-react-native";
import { NAV_CLEARANCE } from "../components/shell/floating";
import { Text } from "../components/ui";
import { inputFont, Skeleton } from "../components/ui/primitives";
import { useAuth } from "../context/AuthContext";
import { useAppLocation } from "../context/LocationContext";
import ServiceCard, { useHubServices } from "../components/hub/ServiceCard";
import { HUB } from "../lib/modules";

// Web toLocationLabel: "City, State", else area / formatted address; "Current Location" means unset.
function toLocationLabel(loc) {
  if (!loc) return "";
  const label = [loc.city, loc.state].filter(Boolean).join(", ") || loc.area || loc.formattedAddress || "";
  return label === "Current Location" || label === "Select location" ? "" : label;
}

export default function Home() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const { services: active, loading } = useHubServices();
  const [query, setQuery] = useState("");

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
            <Text style={styles.tagline}>Your Needs. Our Services.</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable style={styles.locationPill} onPress={() => router.push({ pathname: "/address-selector", params: { from: "/" } })}>
              <MapPin size={16} color={HUB.primary} fill={HUB.primary} strokeWidth={1.5} />
              <Text style={styles.locationText} numberOfLines={1}>
                {locationLabel || "Set location"}
              </Text>
              <ChevronDown size={15} color={HUB.text} />
            </Pressable>
            <Pressable hitSlop={6} style={styles.iconBtn} onPress={() => requireLogin("/notifications")} accessibilityLabel="Notifications">
              <Bell size={23} color={HUB.text} strokeWidth={1.8} />
            </Pressable>
            <Pressable hitSlop={6} style={styles.iconBtn} onPress={() => router.push("/food/cart")} accessibilityLabel="Cart">
              <ShoppingCart size={23} color={HUB.text} strokeWidth={1.8} />
            </Pressable>
          </View>
        </View>
        {active.length > 3 ? (
          <View style={styles.search}>
            <Search size={20} color={HUB.text} />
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
        <View style={styles.sectionRow}>
          <Text heading={false} style={styles.section}>{query.trim() ? "Results" : "Our Services"}</Text>
          {query.trim() ? null : (
            <Pressable hitSlop={8} style={styles.viewAll} onPress={() => router.push("/all-services")}>
              <Text style={styles.viewAllText}>View All</Text>
              <ChevronRight size={17} color={HUB.primaryDeep} strokeWidth={2.4} />
            </Pressable>
          )}
        </View>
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
  header: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, backgroundColor: HUB.bg },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  brand: { fontSize: 28, fontWeight: "800", color: HUB.text, letterSpacing: -0.8 },
  tagline: { fontSize: 11, color: HUB.muted, marginTop: 1, fontWeight: "500" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: 132,
    backgroundColor: "#F4F1EC",
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 8,
    boxShadow: "0px 2px 6px rgba(0,0,0,0.06)",
  },
  locationText: { fontSize: 12, fontWeight: "500", color: HUB.text, flexShrink: 1 },
  iconBtn: { padding: 7 },
  search: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: HUB.line,
    borderRadius: 999,
    paddingHorizontal: 18,
    height: 52,
    boxShadow: "0px 3px 12px rgba(0,0,0,0.06)",
  },
  searchInput: { flex: 1, fontSize: 14, color: HUB.text },
  content: { paddingHorizontal: 16, paddingBottom: NAV_CLEARANCE },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14, marginBottom: 14 },
  section: { fontSize: 24, fontWeight: "800", color: HUB.text, letterSpacing: -0.5 },
  viewAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  viewAllText: { fontSize: 14, fontWeight: "600", color: HUB.primaryDeep },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 },
  skeleton: { width: "48.3%", aspectRatio: 0.93, borderRadius: 20, backgroundColor: "#EEE7DC" },
  empty: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: HUB.line, padding: 28, alignItems: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: HUB.text },
  emptyText: { fontSize: 13, color: HUB.muted, marginTop: 4, textAlign: "center" },
  emptyBtn: { marginTop: 16, backgroundColor: HUB.text, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  footer: { textAlign: "center", fontSize: 11, color: HUB.muted, marginTop: 32 },
});
