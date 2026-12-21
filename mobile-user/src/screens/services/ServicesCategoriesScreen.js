// Every category with its sub-categories (web PremiumCategoriesPage).
import { router } from "expo-router";
import { ArrowLeft, Bell, Search, ShoppingBag } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { Bones, H, hsBack, idOf, LoadError, Media, Note, sentence } from "../../components/services/ui";
import { AppImage, Screen, Text, useScopedFont } from "../../components/ui";
import { useAppLogo } from "../../context/AppSettingsContext";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { openCategory } from "./nav";
import useHsCart from "./useHsCart";

async function load(location) {
  const cats = (await hs.getCategories(location))?.categories || [];
  return Promise.all(
    cats.filter((c) => c.status !== "coming_soon").map(async (c) => {
      const subs = c.hasSubCategory === false ? [] : (await hs.getSubCategories(c.id).catch(() => null))?.subCategories || [];
      const items = subs.length ? subs : (await hs.getServices({ categoryId: c.id }, location).catch(() => null))?.services || [];
      return { ...c, items };
    }),
  );
}

export default function ServicesCategoriesScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const font = useScopedFont("400");
  const logo = useAppLogo();
  const cart = useHsCart();
  const { location } = useAppLocation();
  const { isAuthenticated } = useAuth();
  const [query, setQuery] = useState("");
  const { data, error, refreshing, refresh } = useLoad(() => load(location), [location?.latitude, location?.longitude], { silent: true });
  const go = (path) => router.push(isAuthenticated ? path : { pathname: "/login", params: { from: path } });

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data || [];
    const has = (x) => (x.title || "").toLowerCase().includes(q);
    return (data || []).flatMap((c) => {
      const items = c.items.filter(has);
      return items.length || has(c) ? [{ ...c, items: items.length ? items : c.items }] : [];
    });
  }, [data, query]);

  const tile = (width - 40 - 28) / 3 - 0.1;
  return (
    <Screen background="#fff" statusBarStyle="dark">
      <View style={styles.nav}>
        <Pressable onPress={() => router.dismissTo("/services")}><AppImage src={logo || require("../../../assets/images/logo.png")} placeholderType="none" style={{ width: 34, height: 36 }} /></Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Notifications" onPress={() => go("/services/notifications")} style={styles.bell}><Bell size={15} color={H.text} /></Pressable>
        <Pressable accessibilityLabel="Cart" onPress={() => go("/services/cart")} style={styles.bag}>
          <ShoppingBag size={16} color={H.text} />
          {cart.count ? <View style={styles.badge}><Text style={{ fontSize: 10, lineHeight: 13, fontWeight: "900", color: "#fff" }}>{cart.count}</Text></View> : null}
        </Pressable>
      </View>
      {!data && error ? <LoadError onRetry={refresh} /> : (
        <ScrollView keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />} contentContainerStyle={{ padding: 16, paddingTop: 12, paddingBottom: insets.bottom + 40 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <Pressable accessibilityLabel="Go back" hitSlop={6} onPress={() => hsBack()} style={{ padding: 7 }}><ArrowLeft size={24} color={H.text} /></Pressable>
            <Text heading style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", color: H.text }}>All Categories</Text>
          </View>
          <View style={styles.search}>
            <Search size={16} color="#99a1af" />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search categories or subcategories..." placeholderTextColor="#99a1af" style={[styles.input, font]} />
          </View>
          {!data ? <Bones style={{ padding: 0 }} shapes={[[190, 24], ["100%", 110, 24], [190, 24], ["100%", 110, 24], [190, 24], ["100%", 110, 24]]} /> : (
            <View style={{ gap: 32 }}>
              {list.map((c) => (
                <View key={c.id} style={{ gap: 12, paddingHorizontal: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text heading style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: "600", letterSpacing: -0.4, color: H.text }}>{c.title}</Text>
                    <Pressable hitSlop={10} onPress={() => openCategory(c)}><Text style={{ fontSize: 12, fontWeight: "600", color: H.brand }}>See all</Text></Pressable>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, paddingVertical: 4 }}>
                    {c.items.map((item) => (
                      <Pressable key={idOf(item)} onPress={() => openCategory(c)} style={({ pressed }) => [styles.tile, { width: tile }, pressed && { transform: [{ scale: 0.95 }] }]}>
                        <Media src={item.iconUrl || item.icon} width={64} style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: H.divider }} />
                        <Text numberOfLines={2} style={{ fontSize: 11, lineHeight: 16.5, textAlign: "center", color: H.sub }}>{sentence(item.title)}</Text>
                      </Pressable>
                    ))}
                    {!c.items.length ? <Text style={{ fontSize: 12, color: H.muted }}>No services available.</Text> : null}
                  </View>
                </View>
              ))}
              {!list.length ? <Note>{query ? "Nothing matches your search." : "No services available right now."}</Note> : null}
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.03)" },
  bell: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: H.border, alignItems: "center", justifyContent: "center" },
  bag: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", backgroundColor: H.brand },
  search: { height: 44, flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", boxShadow: "0px 4px 12px rgba(0,0,0,0.06)" },
  input: { flex: 1, height: 42, paddingVertical: 0, fontSize: 14, color: H.text },
  tile: { alignItems: "center", gap: 10, padding: 14, paddingHorizontal: 8, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
});
