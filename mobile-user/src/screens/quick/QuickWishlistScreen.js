// Grocery wishlist (web quickCommerce/user/pages/WishlistPage.jsx).
import { router, useFocusEffect } from "expo-router";
import { ChevronLeft, Heart, Trash2 } from "lucide-react-native";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import quick from "../../api/quick";
import ProductCard from "../../components/quick/ProductCard";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { Screen, Text, toast } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { useQuick } from "../../context/QuickContext";
import useLatest from "../../hooks/useLatest";
import { tw } from "../../theme/tokens";
import { goBack, idOf, mapProduct, productIdOf, productsOf, sellerIdOf } from "./lib";

// Sellers that deliver here; null when that cannot be told (then nothing is hidden).
async function zoneSellers(location) {
  if (!Number(location?.latitude) || !Number(location?.longitude)) return null;
  const stores = await quick.getStores({ page: 1, limit: 100 }, location);
  let ids = (stores?.result?.shops || []).map(idOf);
  // Single-vendor zones list no shops: take the sellers of the zone's products.
  if (!ids.length) ids = productsOf(await quick.getProducts({ limit: 100 }, location)).map(sellerIdOf);
  ids = ids.filter(Boolean);
  return ids.length ? new Set(ids) : null;
}

export default function QuickWishlistScreen() {
  const { width } = useWindowDimensions();
  const { location } = useAppLocation();
  const { isSaved, loadWishlist } = useQuick();
  const [list, setList] = useState(null);
  const [sellers, setSellers] = useState(null);
  const [clearing, setClearing] = useState(false);
  const locationRef = useLatest(location);

  const load = useCallback(async () => {
    const [saved, ids] = await Promise.all([
      quick.getWishlist().then((res) => res?.result?.products || [], () => null),
      zoneSellers(locationRef.current).catch(() => null),
    ]);
    if (saved) setList(saved.map(mapProduct));
    else setList((old) => old || []);
    setSellers(ids);
  }, [locationRef]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const shown = (list || []).filter((p) => isSaved(p) && (!sellers || !sellerIdOf(p) || sellers.has(sellerIdOf(p))));
  const clear = async () => {
    if (clearing) return;
    setClearing(true);
    const results = await Promise.allSettled(list.map((p) => quick.removeFromWishlist(productIdOf(p), p.variantId)));
    if (results.some((r) => r.status === "rejected")) toast.error("Could not clear every item. Please try again.");
    await Promise.all([loadWishlist(), load()]);
    setClearing(false);
  };

  if (!list) {
    return <Screen background={tw.slate50} style={{ alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color={tw.slate900} /></Screen>;
  }
  return (
    <Screen background={tw.slate50}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.back}><ChevronLeft size={22} color={tw.slate800} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "600", letterSpacing: -0.5, color: tw.slate900 }}>My Wishlist</Text>
          <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate500 }}>{shown.length} {shown.length === 1 ? "item" : "items"} in this zone</Text>
        </View>
        {shown.length ? (
          <Pressable accessibilityRole="button" disabled={clearing} onPress={clear} style={[styles.clear, clearing && { opacity: 0.5 }]}>
            <Trash2 size={14} color={tw.slate600} />
            <Text style={{ fontSize: 12, fontWeight: "600", color: tw.slate600 }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        data={shown}
        numColumns={2}
        keyExtractor={(p) => `${p.id}:${p.variantId || ""}`}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: NAV_CLEARANCE }}
        renderItem={({ item }) => <ProductCard product={item} width={(width - 44) / 2} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}><Heart size={26} strokeWidth={1.8} color={tw.slate500} /></View>
            <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "600", color: tw.slate800, marginBottom: 4 }}>No items in wishlist</Text>
            <Text style={{ maxWidth: 320, textAlign: "center", fontSize: 14, lineHeight: 20, color: tw.slate500, marginBottom: 24 }}>Start saving your favorite items to see them here later.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/quick")} style={styles.explore}><Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#ffffff" }}>Explore Products</Text></Pressable>
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(226,232,240,0.6)" },
  back: { width: 40, height: 40, marginLeft: -4, alignItems: "center", justifyContent: "center" },
  clear: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  empty: { alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingVertical: 64 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  explore: { borderRadius: 10, backgroundColor: tw.slate900, paddingHorizontal: 24, paddingVertical: 10 },
});
