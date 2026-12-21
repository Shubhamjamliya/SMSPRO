// Port of Frontend/src/modules/Food/pages/user/Gourmet.jsx.
import { router } from "expo-router";
import { BadgePercent, Bookmark, Clock, Star } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getGourmetRestaurants } from "../../api";
import PageBanner from "../../components/restaurant/PageBanner";
import { RestaurantGridSkeleton } from "../../components/restaurant/Skeletons";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Button, Text, toast, useDelayedLoading } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { tw } from "../../theme/tokens";
import { calculateDistanceKm } from "./lib";

function toCard(item, index, location) {
  const r = item.restaurant || item;
  const name = r.restaurantName || r.name || "";
  const at = r.location;
  const point = [location?.latitude, location?.longitude, at?.latitude || at?.coordinates?.[1], at?.longitude || at?.coordinates?.[0]].map(Number);
  const images = [...(r.coverImages || []), ...(r.menuImages || []), r.profileImage, r.image].map((v) => v?.url || v);
  return {
    id: String(r._id || r.restaurantId || r.id || index),
    slug: r.slug || name.toLowerCase().replace(/\s+/g, "-"),
    name,
    image: images.find((v) => typeof v === "string" && v),
    rating: Number(r.rating || 0).toFixed(1),
    time: r.estimatedDeliveryTime || "25-30 mins",
    distance: point.every((n) => Number.isFinite(n) && n !== 0) ? `${calculateDistanceKm(...point).toFixed(1)} km` : r.distance || "",
    offer: r.offer,
  };
}

function GourmetCard({ card, saved, onToggleSaved }) {
  return (
    <Pressable onPress={() => router.push(`/food/restaurants/${card.slug}`)} style={styles.card}>
      <View style={styles.image}>
        {card.image ? (
          <AppImage src={card.image} width={400} style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={{ fontSize: 14, fontWeight: "600", color: "#45556c" }}>No image</Text>
        )}
        <Pressable accessibilityLabel={saved ? "Remove bookmark" : "Bookmark"} hitSlop={6} onPress={onToggleSaved} style={styles.bookmark}>
          <Bookmark size={20} color={saved ? tw.gray800 : tw.gray600} fill={saved ? tw.gray800 : "none"} />
        </Pressable>
      </View>
      <View style={{ padding: 12 }}>
        <View style={styles.nameRow}>
          <Text heading numberOfLines={1} style={styles.name}>{card.name}</Text>
          <View style={styles.rating}>
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#ffffff" }}>{card.rating}</Text>
            <Star size={12} color="#ffffff" fill="#ffffff" />
          </View>
        </View>
        <View style={styles.meta}>
          <Clock size={16} color={tw.gray500} strokeWidth={1.5} />
          <Text style={styles.metaText}>{card.distance ? `${card.time}  |  ${card.distance}` : card.time}</Text>
        </View>
        {card.offer ? (
          <View style={styles.offer}>
            <BadgePercent size={16} color="#FF6A00" />
            <Text style={{ fontSize: 14, fontWeight: "500", color: tw.gray700 }}>{card.offer}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function GourmetScreen() {
  const insets = useSafeAreaInsets();
  const { location, zoneId } = useAppLocation();
  const [saved, setSaved] = useState(() => new Set()); // not stored, as on the web
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const showSkeleton = useDelayedLoading(loading);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await getGourmetRestaurants(zoneId);
      setList(data?.restaurants ?? (Array.isArray(data) ? data : []));
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [zoneId]);
  useEffect(() => {
    load();
  }, [load]);

  const toggleSaved = (id) =>
    setSaved((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const ready = !showSkeleton && !error;
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: "#ffffff" }}
      data={ready ? list.map((item, i) => toCard(item, i, location)) : []}
      keyExtractor={(card) => card.id}
      refreshControl={<ScreenRefreshControl />}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      ListHeaderComponent={
        <>
          <PageBanner source={require("../../../assets/images/food/gourmet-banner.webp")} />
          <View style={styles.head}>
            <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.gray900 }}>Premium Gourmet Restaurants</Text>
            <Text style={{ fontSize: 14, lineHeight: 20, marginTop: 4, color: tw.gray500 }}>Exquisite dining experiences delivered to your doorstep</Text>
            <Text style={styles.count}>{showSkeleton ? "..." : list.length} GOURMET RESTAURANTS</Text>
          </View>
        </>
      }
      ListEmptyComponent={
        <View style={{ paddingHorizontal: 16 }}>
          {showSkeleton ? <RestaurantGridSkeleton count={4} /> : null}
          {error && !loading ? (
            <View style={{ alignItems: "center", paddingVertical: 80 }}>
              <Text style={{ textAlign: "center", color: tw.red500 }}>{error}</Text>
              <Button title="Retry" onPress={load} style={{ marginTop: 16 }} />
            </View>
          ) : null}
          {ready ? <Text style={styles.none}>No Gourmet restaurants available at the moment</Text> : null}
        </View>
      }
      renderItem={({ item }) => <GourmetCard card={item} saved={saved.has(item.id)} onToggleSaved={() => toggleSaved(item.id)} />}
    />
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 16 },
  count: { marginTop: 20, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 1.2, color: tw.gray400 },
  none: { paddingVertical: 48, textAlign: "center", fontSize: 16, color: tw.gray500 },
  card: {
    marginHorizontal: 16, marginBottom: 32, borderRadius: 16, backgroundColor: "#ffffff",
    boxShadow: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)",
  },
  image: {
    height: 176, borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: "hidden",
    alignItems: "center", justifyContent: "center", backgroundColor: "#e2e8f0",
  },
  bookmark: {
    position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: 8,
    alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.9)",
  },
  nameRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 8 },
  name: { flex: 1, fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.gray900 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: "#00a63e" },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  metaText: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray500 },
  offer: { flexDirection: "row", alignItems: "center", gap: 8 },
});

export default withScreenRefresh(GourmetScreen);
