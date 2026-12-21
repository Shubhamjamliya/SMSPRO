// Food home's smaller sections, ported from components/user/home/{HomeHeader (search row), CategoryRail,
// ExploreMoreSection, SortFilterSection, RestaurantGrid (heading)}.jsx and Home.jsx's category modal.
import { LinearGradient } from "expo-linear-gradient";
import { router, useIsFocused } from "expo-router";
import { MapPin, Mic, Search, SlidersHorizontal } from "lucide-react-native";
import { memo, useEffect, useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSearchOverlay } from "../../context/SearchOverlayContext";
import { openLink } from "../../navigation/links";
import { useVoiceSearch } from "../shell/useVoiceSearch";
import { AppImage, Text } from "../ui";
import { Skeleton, Switch } from "../ui/primitives";

const ORANGE = "#FF6A00";
const GREEN = "#2e7d32";
const PLACEHOLDERS = ["burger", "biryani", "pizza", "desserts", "chinese", "thali", "momos", "dosa", "thali"];

const categoryPath = (c) => `/food/category/${c.slug || c.name.toLowerCase().replace(/\s+/g, "-")}`;

export const SearchRow = memo(function SearchRow({ vegMode, onVegModeChange }) {
  const { openSearch } = useSearchOverlay();
  const focused = useIsFocused();
  const [index, setIndex] = useState(0);
  const { isListening, startListening } = useVoiceSearch((query) => router.push({ pathname: "/food/search", params: { q: query } }));
  useEffect(() => {
    if (!focused) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % PLACEHOLDERS.length), 2000);
    return () => clearInterval(t);
  }, [focused]);
  const accent = vegMode ? GREEN : ORANGE;
  return (
    <View style={styles.searchWrap}>
      <Pressable accessibilityRole="search" onPress={openSearch} style={styles.search}>
        <Search size={18} color={accent} strokeWidth={2.5} />
        <Text numberOfLines={1} style={styles.placeholder}>{`Search "${PLACEHOLDERS[index]}"`}</Text>
        <Pressable hitSlop={8} accessibilityLabel="Voice search" onPress={startListening} style={[styles.mic, isListening && { opacity: 0.5 }]}>
          <Mic size={16} color={accent} strokeWidth={2} />
        </Pressable>
        <View style={styles.searchLine} />
        <Text style={styles.veg}>VEG</Text>
        <View style={{ transform: [{ scale: 0.8 }] }}>
          <Switch value={vegMode} onValueChange={onVegModeChange} />
        </View>
      </Pressable>
    </View>
  );
});

export const CategoryRail = memo(function CategoryRail({ categories, loading, onSeeAll }) {
  return (
    <View style={styles.rail}>
      <View style={styles.railHead}>
        <Text heading style={styles.railTitle}>What&apos;s on your mind?</Text>
        <Pressable onPress={onSeeAll} hitSlop={8} style={styles.seeAll}>
          <Text style={styles.seeAllText}>See all</Text>
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={loading ? [] : categories}
        keyExtractor={(c, i) => c.id || String(i)}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.railContent}
        ListHeaderComponent={
          <Pressable style={styles.cat} onPress={() => router.navigate("/food/under-250")}>
            <LinearGradient colors={[ORANGE, "#C84B00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.catImage, styles.offer]}>
              <Text style={styles.offerTop}>UNDER</Text>
              <Text style={styles.offerPrice}>₹250</Text>
              <Text style={styles.offerClaim}>CLAIM</Text>
            </LinearGradient>
            <Text style={[styles.catText, { fontSize: 11 }]}>Offers</Text>
          </Pressable>
        }
        ListFooterComponent={
          loading ? (
            <View style={{ flexDirection: "row", gap: 12 }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} style={styles.catImage} />
              ))}
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable style={styles.cat} onPress={() => router.push(categoryPath(item))}>
            <AppImage src={item.image} width={64} style={styles.catImage} />
            <Text numberOfLines={2} style={styles.catText}>{item.name}</Text>
          </Pressable>
        )}
      />
    </View>
  );
});

export const ExploreMore = memo(function ExploreMore({ heading, items, loading }) {
  return (
    <View style={styles.explore}>
      <View style={styles.railHead}>
        <Text heading style={[styles.railTitle, { fontSize: 16 }]}>{heading || "Explore More"}</Text>
        <Text style={styles.discover}>Discover →</Text>
      </View>
      <View style={styles.exploreGrid}>
        {loading
          ? [0, 1, 2].map((i) => <Skeleton key={i} style={styles.exploreTile} />)
          : items.map((item, i) => (
              <Pressable key={item.id || item._id || i} style={styles.exploreTile} onPress={() => openLink(item.href)}>
                <AppImage src={item.image} width={130} style={StyleSheet.absoluteFill} />
                <LinearGradient colors={["transparent", "transparent", "rgba(0,0,0,0.4)"]} style={StyleSheet.absoluteFill} />
                <Text style={styles.exploreLabel}>{item.label}</Text>
              </Pressable>
            ))}
      </View>
    </View>
  );
});

const FILTERS = [
  { id: "delivery-under-30", label: "Under 30 mins" },
  { id: "delivery-under-45", label: "Under 45 mins" },
  { id: "distance-under-1km", label: "Under 1km", Icon: MapPin },
  { id: "distance-under-2km", label: "Under 2km", Icon: MapPin },
];

export const FilterChips = memo(function FilterChips({ active, onToggle, onOpenFilters }) {
  return (
    <View style={styles.chipsBar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Pressable onPress={onOpenFilters} style={styles.chip}>
          <SlidersHorizontal size={14} color="#364153" />
          <Text style={[styles.chipText, { color: "#101828" }]}>Filters</Text>
        </Pressable>
        {FILTERS.map(({ id, label, Icon }) => {
          const on = active.has(id);
          return (
            <Pressable key={id} onPress={() => onToggle(id)} style={[styles.chip, on && styles.chipOn]} accessibilityState={{ selected: on }}>
              {Icon ? <Icon size={14} color={on ? "#fff" : "#6a7282"} /> : null}
              <Text style={[styles.chipText, on && { color: "#fff" }]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

export function FeaturedHeading({ count }) {
  return (
    <View style={styles.featured}>
      <Text style={styles.featuredCount}>{`${count} Restaurants near you`}</Text>
      <Text heading style={styles.featuredTitle}>Featured Restaurants</Text>
    </View>
  );
}

export function AllCategoriesModal({ visible, categories, onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.allHead, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={onClose} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={styles.allPin}>
            <MapPin size={16} color={ORANGE} strokeWidth={2.5} />
          </View>
          <Text heading style={styles.allTitle}>All Categories</Text>
        </Pressable>
      </View>
      <FlatList
        data={categories}
        numColumns={3}
        keyExtractor={(c, i) => c.id || String(i)}
        contentContainerStyle={{ padding: 16, rowGap: 20, paddingBottom: 100 + insets.bottom }}
        columnWrapperStyle={{ columnGap: 12 }}
        renderItem={({ item }) => (
          <Pressable
            style={styles.allCell}
            onPress={() => {
              onClose();
              router.push(categoryPath(item));
            }}
          >
            <AppImage src={item.image} width={64} style={[styles.catImage, { borderColor: "#f3f4f6" }]} />
            <Text numberOfLines={2} style={[styles.catText, { fontSize: 11, color: "#364153" }]}>{item.name}</Text>
          </Pressable>
        )}
      />
      <View style={[styles.allFoot, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable onPress={onClose} style={styles.allClose}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#171717" }}>Close</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  searchWrap: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: "#fff" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#f9fafb",
    paddingLeft: 16,
    paddingRight: 12,
    boxShadow: "0px 1px 3px rgba(0,0,0,0.1)",
  },
  placeholder: { flex: 1, marginLeft: 8, fontSize: 14, color: "#99a1af" },
  mic: { padding: 6, marginRight: 6 },
  searchLine: { width: 1, height: 20, backgroundColor: "#e5e7eb", marginRight: 6 },
  veg: { fontSize: 10, fontWeight: "800", letterSpacing: 0.25, color: GREEN },
  rail: { marginTop: 16 },
  railHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12, marginHorizontal: 16 },
  railTitle: { flexShrink: 1, fontSize: 15, lineHeight: 22, fontWeight: "800", letterSpacing: -0.4, color: "#101828" },
  seeAll: { borderRadius: 999, backgroundColor: "#fff7ed", paddingHorizontal: 12, paddingVertical: 4 },
  seeAllText: { fontSize: 11, lineHeight: 16, fontWeight: "900", color: ORANGE },
  railContent: { paddingHorizontal: 16, gap: 12, paddingBottom: 8 },
  cat: { width: 64, alignItems: "center", gap: 6 },
  catImage: { width: 64, height: 64, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "#f3f4f6" },
  catText: { fontSize: 10, lineHeight: 12.5, fontWeight: "700", textAlign: "center", color: "#4a5565" },
  offer: { alignItems: "center", justifyContent: "center", borderColor: "rgba(255,106,0,0.2)" },
  offerTop: { fontSize: 8, lineHeight: 12, fontWeight: "900", letterSpacing: 0.4, color: "rgba(255,255,255,0.9)" },
  offerPrice: { fontSize: 16, lineHeight: 17, fontWeight: "900", letterSpacing: -0.4, color: "#fff" },
  offerClaim: { marginTop: 6, fontSize: 7, lineHeight: 10, fontWeight: "800", color: "#fff", backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  explore: { paddingVertical: 12 },
  discover: { fontSize: 11, fontWeight: "700", color: ORANGE },
  exploreGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginHorizontal: 16 },
  exploreTile: { width: "31%", flexGrow: 1, maxWidth: "32%", aspectRatio: 1, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "#f3f4f6" },
  exploreLabel: { position: "absolute", left: 4, right: 4, bottom: 8, textAlign: "center", fontSize: 11, lineHeight: 14, fontWeight: "700", color: "#fff" },
  chipsBar: { backgroundColor: "rgba(255,255,255,0.97)", borderBottomWidth: 1, borderBottomColor: "#f3f4f6", paddingVertical: 12 },
  chips: { paddingHorizontal: 16, gap: 6, paddingBottom: 2 },
  chip: { height: 32, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: "#e5e7eb", backgroundColor: "#fff", boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
  chipOn: { backgroundColor: ORANGE, borderColor: ORANGE, boxShadow: "0px 4px 12px rgba(255,106,0,0.18)" },
  chipText: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#1e2939" },
  featured: { paddingHorizontal: 16, paddingTop: 12, marginBottom: 24, gap: 4 },
  featuredCount: { fontSize: 12, lineHeight: 16, fontWeight: "900", letterSpacing: 1.2, textTransform: "uppercase", color: "#9ca3af" },
  featuredTitle: { fontSize: 20, lineHeight: 25, marginTop: 2, fontWeight: "800", color: "#1c1c1e" },
  allHead: { paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: "#f3f4f6", backgroundColor: "#fff" },
  allPin: { width: 32, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#FF6A0015" },
  allTitle: { fontSize: 14, fontWeight: "800", color: "#101828" },
  allCell: { flex: 1, maxWidth: "32%", alignItems: "center", gap: 8 },
  allFoot: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: "rgba(255,255,255,0.97)", borderTopWidth: 1, borderTopColor: "#f3f4f6" },
  allClose: { height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#f5f5f5" },
});
