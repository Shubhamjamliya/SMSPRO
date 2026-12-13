// The service picker / super-app home. Mirrors Frontend/src/modules/common/pages/ModuleSelectionScreen.jsx
// (web route "/"): photo cards per enabled module, search, location pill, bottom nav (Home / Account).
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { ArrowRight, Bell, ChevronDown, Home as HomeIcon, MapPin, Search, ShoppingCart, User } from "lucide-react-native";
import { Text } from "../components/ui";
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
            <Text style={styles.brand}>
              SMS<Text style={[styles.brand, { color: HUB.primary }]}>PRO</Text>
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
              style={styles.searchInput}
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
        {loading && active.length === 0 ? (
          <ActivityIndicator color={HUB.primary} style={{ marginTop: 40 }} />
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
            {filtered.map((m) => (
              <Pressable
                key={m.id}
                style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.97 }] }]}
                onPress={() => router.push(m.path)}
              >
                <Image source={m.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                <View style={styles.shade} />
                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>{m.title}</Text>
                  <View style={styles.cardBottom}>
                    <Text style={styles.cardTagline} numberOfLines={2}>
                      {m.tagline || ""}
                    </Text>
                    <View style={styles.arrow}>
                      <ArrowRight size={14} color="#fff" strokeWidth={2.2} />
                    </View>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        )}
        <Text style={styles.footer}>© 2026 SMSPRO. All rights reserved.</Text>
      </ScrollView>

      <View style={styles.navWrap} pointerEvents="box-none">
        <View style={styles.nav}>
          <Pressable style={styles.navItem}>
            <HomeIcon size={22} color={HUB.primaryDeep} fill={HUB.primary} strokeWidth={1.8} />
            <Text style={[styles.navLabel, styles.navActive]}>Home</Text>
            <View style={[styles.navBar, { backgroundColor: HUB.primary }]} />
          </Pressable>
          <Pressable style={styles.navItem} onPress={() => requireLogin("/profile")}>
            <User size={22} color={HUB.text} strokeWidth={1.6} />
            <Text style={styles.navLabel}>Account</Text>
            <View style={styles.navBar} />
          </Pressable>
        </View>
      </View>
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
  content: { paddingHorizontal: 16, paddingBottom: 120 },
  section: { fontSize: 22, fontWeight: "700", color: HUB.text, marginTop: 12, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  card: { width: "48.5%", aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: "#3a332c" },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.35)" },
  cardText: { position: "absolute", left: 12, right: 12, bottom: 12 },
  cardTitle: { color: "#fff", fontSize: 15, fontWeight: "600" },
  cardBottom: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 6, marginTop: 3 },
  cardTagline: { color: "rgba(255,255,255,0.8)", fontSize: 11.5, flexShrink: 1 },
  arrow: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center" },
  empty: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: HUB.line, padding: 28, alignItems: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: HUB.text },
  emptyText: { fontSize: 13, color: HUB.muted, marginTop: 4, textAlign: "center" },
  emptyBtn: { marginTop: 16, backgroundColor: HUB.text, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  footer: { textAlign: "center", fontSize: 11, color: HUB.muted, marginTop: 32 },
  navWrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingBottom: 12 },
  nav: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "flex-end",
    backgroundColor: "#fff",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: HUB.line,
    paddingTop: 8,
    paddingBottom: 8,
    boxShadow: "0px -4px 24px rgba(0,0,0,0.08)",
  },
  navItem: { width: 64, alignItems: "center", gap: 4, paddingTop: 4 },
  navLabel: { fontSize: 11, color: HUB.muted },
  navActive: { color: HUB.primaryDeep, fontWeight: "600" },
  navBar: { height: 3, width: 32, borderRadius: 2, backgroundColor: "transparent" },
});
