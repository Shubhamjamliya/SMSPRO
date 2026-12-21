// Pieces of the Dining page (Frontend/src/modules/Food/pages/user/Dining.jsx).
import { LinearGradient } from "expo-linear-gradient";
import {
  Bookmark, Clock, IndianRupee, MapPin, Mic, Search, SlidersHorizontal, Star, Timer, UtensilsCrossed, X,
} from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { tw } from "../../theme/tokens";
import HeroBanner from "../home/HeroBanner";
import { AppImage, Skeleton, Text } from "../ui";

const ORANGE = "#FF6A00";

export function DiningSearchBar({ value, onChangeText, onOpenSearch, onSubmit }) {
  return (
    <View style={styles.search}>
      <Pressable accessibilityLabel="Open full search" hitSlop={8} onPress={onOpenSearch}>
        <Search size={18} color={ORANGE} strokeWidth={2.5} />
      </Pressable>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        placeholder="Search restaurants, cuisines…"
        placeholderTextColor={tw.gray400}
        style={[styles.searchInput, { fontFamily: value ? "Inter_700Bold" : "Inter_500Medium" }]}
      />
      {value ? (
        <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => onChangeText("")}>
          <X size={16} color={tw.gray400} strokeWidth={2.5} />
        </Pressable>
      ) : null}
      <Pressable accessibilityLabel="Voice / full search" hitSlop={8} onPress={onOpenSearch}>
        <Mic size={18} color={tw.gray400} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

export function DiningHero({ banners, loadingBanners, loading }) {
  if (loadingBanners || banners.length > 0) {
    return <HeroBanner banners={banners} loading={loadingBanners} style={styles.hero} />;
  }
  return (
    <View style={styles.hero}>
      <LinearGradient colors={["#2b1000", "#541f00", "#2b1000"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroFallback}>
        <View style={styles.heroTag}>
          <Text style={styles.heroTagText}>DINING OUT</Text>
        </View>
        <Text heading style={styles.heroTitle}>{loading ? "Finding dining spots near you…" : "Premium dining picks near you"}</Text>
        <Text style={styles.heroText}>
          {loading
            ? "Discovering the best tables, bookings, and cuisine selections..."
            : "Explore curated restaurants with exclusive table pre-booking offers."}
        </Text>
      </LinearGradient>
    </View>
  );
}

export function DiningCategories({ loading, categories, onOpen, onSeeAll }) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - 32 - 24) / 3);
  return (
    <View style={{ marginBottom: 40 }}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionBar} />
        <Text heading style={styles.sectionTitle}>Explore categories</Text>
        <Pressable hitSlop={10} onPress={onSeeAll}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: ORANGE }}>See all</Text>
        </Pressable>
      </View>
      <View style={styles.categoryGrid}>
        {loading
          ? [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} style={{ width: cardWidth, height: 120, borderRadius: 16 }} />)
          : categories.map((category) => (
              <Pressable key={category._id || category.id} onPress={() => onOpen(category)} style={[styles.category, { width: cardWidth }]}>
                <Text numberOfLines={2} style={styles.categoryName}>{category.name}</Text>
                <View style={styles.explore}>
                  <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: tw.gray400 }}>Explore</Text>
                </View>
                <View style={styles.categoryImage}>
                  {category.imageUrl ? (
                    <AppImage src={category.imageUrl} width={60} style={StyleSheet.absoluteFill} />
                  ) : (
                    <UtensilsCrossed size={24} color={ORANGE} strokeWidth={1.5} opacity={0.8} />
                  )}
                </View>
              </Pressable>
            ))}
      </View>
    </View>
  );
}

const CHIPS = [
  { id: "delivery-under-30", label: "Under 30 mins", Icon: Timer },
  { id: "delivery-under-45", label: "Under 45 mins", Icon: Timer },
  { id: "distance-under-1km", label: "Under 1 km", Icon: MapPin },
  { id: "distance-under-2km", label: "Under 2 km", Icon: MapPin },
  { id: "rating-35-plus", label: "3.5+ rating", Icon: Star },
  { id: "rating-4-plus", label: "4.0+ rating", Icon: Star },
  { id: "rating-45-plus", label: "4.5+ rating", Icon: Star },
  { id: "price-under-200", label: "Under ₹200", Icon: IndianRupee },
  { id: "price-under-500", label: "Under ₹500", Icon: IndianRupee },
];

function Chip({ label, Icon, active, count, onPress }) {
  const color = active ? "#ffffff" : tw.gray600;
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: ORANGE, borderColor: ORANGE }]}>
      <Icon size={14} color={color} strokeWidth={2} />
      <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "700", color }}>{label}</Text>
      {count ? (
        <View style={styles.chipCount}>
          <Text style={{ fontSize: 10, lineHeight: 14, fontWeight: "700", color: "#ffffff" }}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function DiningFilterChips({ active, count, onToggle, onOpenFilters }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      <Chip label="Filters" Icon={SlidersHorizontal} active={count > 0} count={count} onPress={onOpenFilters} />
      {CHIPS.map((chip) => (
        <Chip key={chip.id} label={chip.label} Icon={chip.Icon} active={active.has(chip.id)} onPress={() => onToggle(chip.id)} />
      ))}
    </ScrollView>
  );
}

export function PlacesDivider({ label }) {
  return (
    <View style={styles.divider}>
      <View style={styles.line} />
      <Text style={styles.dividerText}>{label.toUpperCase()}</Text>
      <View style={styles.line} />
    </View>
  );
}

export function DiningRestaurantSkeleton() {
  return (
    <View style={[styles.card, { marginBottom: 24 }]}>
      <Skeleton style={{ width: "100%", aspectRatio: 1.6, borderRadius: 0 }} />
      <View style={{ padding: 16, gap: 10 }}>
        <Skeleton style={{ width: "70%", height: 18, borderRadius: 8 }} />
        <Skeleton style={{ width: "50%", height: 14, borderRadius: 8 }} />
      </View>
    </View>
  );
}

export function DiningRestaurantCard({ restaurant, favorite, onPress, onToggleFavorite }) {
  const { width } = useWindowDimensions();
  return (
    <Pressable onPress={onPress} style={[styles.card, { marginBottom: 24 }]}>
      <View style={styles.cardImage}>
        {restaurant.image ? (
          <AppImage src={restaurant.image} width={width - 32} style={StyleSheet.absoluteFill} />
        ) : (
          <LinearGradient colors={["#ffedd4", "#fef3c6"]} style={[StyleSheet.absoluteFill, styles.center]}>
            <UtensilsCrossed size={40} color="#ff8904" opacity={0.6} />
          </LinearGradient>
        )}
        <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.2)", "rgba(0,0,0,0.8)"]} style={StyleSheet.absoluteFill} />
        <View style={styles.featured}>
          <View style={styles.dot} />
          <Text numberOfLines={1} style={styles.featuredText}>{restaurant.featuredDish}</Text>
          {restaurant.featuredPrice > 0 ? <Text style={styles.featuredPrice}>· ₹{restaurant.featuredPrice}</Text> : null}
        </View>
        <Pressable
          accessibilityLabel={favorite ? "Remove from saved" : "Save restaurant"}
          hitSlop={6}
          onPress={onToggleFavorite}
          style={styles.bookmark}
        >
          <Bookmark size={18} color={favorite ? "#ff6900" : tw.gray600} fill={favorite ? "#ff6900" : "none"} strokeWidth={2} />
        </Pressable>
        <LinearGradient colors={[ORANGE, "#fe9a00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.offer}>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.offerLabel}>PRE-BOOK TABLE</Text>
            <Text numberOfLines={1} style={styles.offerText}>{restaurant.offer}</Text>
          </View>
          <View style={styles.bookNow}>
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", color: "#ffffff" }}>BOOK NOW</Text>
          </View>
        </LinearGradient>
      </View>
      <View style={{ padding: 16 }}>
        <View style={styles.nameRow}>
          <Text heading numberOfLines={1} style={styles.name}>{restaurant.name}</Text>
          <View style={styles.rating}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#ffffff" }}>
              {restaurant.rating ? restaurant.rating.toFixed(1) : "—"}
            </Text>
            <Star size={12} color="#ffffff" fill="#ffffff" />
          </View>
        </View>
        <Text numberOfLines={1} style={styles.cuisine}>{restaurant.cuisine}</Text>
        <View style={styles.meta}>
          <View style={styles.metaItem}>
            <Clock size={14} color={ORANGE} />
            <Text style={styles.metaText}>{restaurant.deliveryTime.toUpperCase()}</Text>
          </View>
          <View style={styles.metaItem}>
            <MapPin size={14} color={ORANGE} />
            <Text style={styles.metaText}>{restaurant.distance.toUpperCase()}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export function DiningEmpty({ term, onClear }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <UtensilsCrossed size={28} color={ORANGE} strokeWidth={1.5} />
      </View>
      <Text heading style={{ fontSize: 16, fontWeight: "700", marginBottom: 8, color: tw.gray900 }}>
        {term ? "No restaurants found" : "No dining places found"}
      </Text>
      <Text style={styles.emptyText}>
        {term
          ? `No matches for "${term}". Try another name, cuisine, or dish.`
          : "We couldn't find any restaurants matching your active filters or location settings."}
      </Text>
      <Pressable onPress={onClear} style={styles.emptyButton}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: "#ffffff" }}>{term ? "Clear search" : "Clear all filters"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  search: {
    flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, marginBottom: 2,
    height: 38, borderRadius: 12, paddingHorizontal: 12, backgroundColor: tw.gray100,
  },
  searchInput: { flex: 1, padding: 0, fontSize: 13, color: tw.gray700 },
  hero: { height: 220, marginHorizontal: 16, marginVertical: 16, borderRadius: 24, overflow: "hidden", backgroundColor: "#171717" },
  heroFallback: { flex: 1, justifyContent: "center", paddingHorizontal: 32 },
  heroTag: {
    alignSelf: "flex-start", marginBottom: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 99,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(255,255,255,0.1)",
  },
  heroTagText: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: "#ffffff" },
  heroTitle: { fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.6, marginBottom: 8, color: "#ffffff" },
  heroText: { fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: "rgba(255,255,255,0.75)" },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  sectionBar: { width: 6, height: 24, borderRadius: 3, backgroundColor: ORANGE },
  sectionTitle: { flex: 1, fontSize: 17, lineHeight: 25, fontWeight: "800", letterSpacing: -0.4, color: tw.gray900 },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  category: { height: 120, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff", overflow: "hidden" },
  categoryName: { maxWidth: "85%", fontSize: 14, lineHeight: 17.5, fontWeight: "700", color: tw.gray900 },
  explore: { alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: tw.gray50 },
  categoryImage: {
    position: "absolute", right: 12, bottom: 12, width: 60, height: 60, borderRadius: 16, overflow: "hidden",
    alignItems: "center", justifyContent: "center", backgroundColor: "#fff7ed",
  },
  chips: { marginHorizontal: -16, marginBottom: 24, flexGrow: 0 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 12, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff",
  },
  chipCount: { minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.25)" },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  line: { flex: 1 },
  dividerText: { fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 1, color: tw.gray400 },
  card: { borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff" },
  cardImage: { width: "100%", aspectRatio: 1.6, backgroundColor: tw.gray100 },
  featured: {
    position: "absolute", top: 16, left: 16, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(0,0,0,0.45)",
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#00d492" },
  featuredText: { maxWidth: 120, fontSize: 11, lineHeight: 16.5, fontWeight: "700", letterSpacing: 0.3, color: "#ffffff" },
  featuredPrice: { fontSize: 11, lineHeight: 16.5, fontWeight: "800", color: "#ffd230" },
  bookmark: {
    position: "absolute", top: 16, right: 16, width: 36, height: 36, borderRadius: 12,
    alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.95)",
  },
  offer: {
    position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    gap: 12, paddingHorizontal: 16, paddingVertical: 10,
  },
  offerLabel: { fontSize: 9, lineHeight: 11, fontWeight: "700", letterSpacing: 0.9, color: "rgba(255,255,255,0.8)" },
  offerText: { maxWidth: 200, fontSize: 13, lineHeight: 16.5, fontWeight: "800", letterSpacing: 0.3, color: "#ffffff" },
  bookNow: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(255,255,255,0.2)",
  },
  nameRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 8 },
  name: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: "700", letterSpacing: -0.4, color: tw.gray900 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: "#128C7E" },
  cuisine: { fontSize: 12, lineHeight: 18, fontWeight: "500", marginBottom: 12, color: tw.gray400 },
  meta: { flexDirection: "row", justifyContent: "space-between", paddingTop: 12, borderTopWidth: 1, borderTopColor: tw.gray100 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 11, lineHeight: 16.5, fontWeight: "600", letterSpacing: 0.5, color: tw.gray400 },
  empty: {
    alignItems: "center", paddingHorizontal: 24, paddingVertical: 64, borderRadius: 24,
    borderWidth: 1, borderStyle: "dashed", borderColor: tw.gray200, backgroundColor: "#ffffff",
  },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 32, marginBottom: 16, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#fff7ed",
  },
  emptyText: { maxWidth: 320, fontSize: 13, lineHeight: 21, marginBottom: 24, textAlign: "center", color: tw.gray400 },
  emptyButton: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 12, backgroundColor: ORANGE },
});
