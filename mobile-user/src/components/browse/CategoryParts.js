// Pieces of the category page (CategoryPage.jsx): header, dish tiles, cards and the filter sheet.
import { LinearGradient } from "expo-linear-gradient";
import {
  ArrowDownUp, ArrowLeft, BadgePercent, Bookmark, Clock, Grid2x2, IndianRupee, MapPin, Search, ShieldCheck, SlidersHorizontal, Star, Timer,
} from "lucide-react-native";
import { memo, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { tw } from "../../theme/tokens";
import { AppImage, BottomSheet, Skeleton, Text, inputFont } from "../ui";

const ORANGE = "#FF6A00";

export function CategorySearchRow({ onBack, value, onChangeText }) {
  return (
    <View style={styles.searchRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={6} onPress={onBack} style={[styles.back, styles.center]}>
        <ArrowLeft size={20} color={tw.gray700} />
      </Pressable>
      <View style={styles.searchBox}>
        <Search size={16} color={tw.gray500} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          returnKeyType="search"
          placeholder="Restaurant name or a dish..."
          placeholderTextColor={tw.gray600}
          style={[styles.searchInput, inputFont]}
        />
      </View>
    </View>
  );
}

export function CategoryRail({ categories, loading, selected, onSelect }) {
  const { width } = useWindowDimensions();
  const scrollRef = useRef(null);
  const layouts = useRef({});
  const center = (slug) => {
    const at = layouts.current[slug];
    if (at) scrollRef.current?.scrollTo({ x: Math.max(0, at.x + at.width / 2 - width / 2), animated: true });
  };
  useEffect(() => {
    const at = layouts.current[selected];
    if (at) scrollRef.current?.scrollTo({ x: Math.max(0, at.x + at.width / 2 - width / 2), animated: true });
  }, [selected, width]);

  return (
    <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.railContent}>
      {loading
        ? [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} style={{ width: 64, height: 64, borderRadius: 32, marginBottom: 30 }} />)
        : categories.map((c) => {
            const on = c.slug === selected;
            return (
              <Pressable
                key={c.slug}
                onPress={() => onSelect(c.slug)}
                onLayout={(e) => {
                  layouts.current[c.slug] = e.nativeEvent.layout;
                  if (on) center(c.slug);
                }}
                style={[styles.railItem, on && { borderBottomColor: ORANGE }]}
              >
                <View
                  style={[
                    styles.circle,
                    styles.center,
                    c.slug === "all" && { borderColor: tw.gray200, backgroundColor: "#ffffff" },
                    on && { borderColor: ORANGE, backgroundColor: "#FFF5F5", boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.1)" },
                  ]}
                >
                  {c.slug === "all" ? (
                    <Grid2x2 size={24} color={on ? ORANGE : tw.gray500} />
                  ) : c.image ? (
                    <AppImage src={c.image} width={64} style={[StyleSheet.absoluteFill, { borderRadius: 32 }]} />
                  ) : (
                    <Text style={{ fontSize: 14, fontWeight: "600", color: tw.gray600 }}>{c.name.slice(0, 2).toUpperCase()}</Text>
                  )}
                </View>
                <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: on ? ORANGE : tw.gray600 }}>{c.name}</Text>
              </Pressable>
            );
          })}
    </ScrollView>
  );
}

const CHIP_ROWS = [
  [
    { id: "under-30-mins", label: "Under 30 mins" },
    { id: "delivery-under-45", label: "Under 45 mins" },
    { id: "rating-4-plus", label: "Rating 4.0+" },
    { id: "rating-45-plus", label: "Rating 4.5+" },
  ],
  [
    { id: "distance-under-1km", label: "Under 1km", Icon: MapPin },
    { id: "distance-under-2km", label: "Under 2km", Icon: MapPin },
    { id: "flat-50-off", label: "Flat 50% OFF" },
    { id: "under-250", label: "Under ₹250" },
  ],
];

function Chip({ label, Icon, active, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: ORANGE, borderColor: ORANGE }]}>
      {Icon ? <Icon size={14} color={active ? "#ffffff" : tw.gray900} /> : null}
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: active ? "#ffffff" : "#000000" }}>{label}</Text>
    </Pressable>
  );
}

export function CategoryChips({ filters, onToggle, onOpenFilters }) {
  return (
    <View style={{ gap: 12, paddingVertical: 12 }}>
      {CHIP_ROWS.map((row, i) => (
        <ScrollView key={row[0].id} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {i === 0 ? <Chip label="Filters" Icon={SlidersHorizontal} onPress={onOpenFilters} /> : null}
          {row.map((f) => (
            <Chip key={f.id} label={f.label} Icon={f.Icon} active={filters.includes(f.id)} onPress={() => onToggle(f.id)} />
          ))}
        </ScrollView>
      ))}
    </View>
  );
}

const Rating = ({ value, size = 14 }) => (
  <>
    <Text style={{ fontSize: size, lineHeight: size + 6, fontWeight: "700", color: "#ffffff" }}>{value || "New"}</Text>
    <Star size={size - 2} color="#ffffff" fill="#ffffff" />
  </>
);

/** Small square tile of "Recommended for you". */
export const DishTile = memo(function DishTile({ row, width, onOpen }) {
  return (
    <Pressable onPress={() => onOpen(row)} style={{ width }}>
      <View style={[styles.tile, { width, height: width }]}>
        <AppImage src={row.dishImage || row.image} width={width} style={StyleSheet.absoluteFill} />
        {row.offer ? (
          <LinearGradient colors={[ORANGE, "#C83C00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.tileOffer}>
            <Text numberOfLines={2} style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", color: "#ffffff" }}>{row.offer}</Text>
          </LinearGradient>
        ) : null}
        <View style={styles.tileRating}>
          <Rating value={row.rating} size={11} />
        </View>
      </View>
      <Text heading numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: tw.gray900 }}>{row.dishName}</Text>
      <Text numberOfLines={1} style={{ fontSize: 10, lineHeight: 15, color: tw.gray500 }}>{row.name}</Text>
      {row.deliveryTime ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Clock size={10} color={tw.gray500} />
          <Text style={{ fontSize: 10, lineHeight: 15, color: tw.gray500 }}>{row.deliveryTime}</Text>
        </View>
      ) : null}
    </Pressable>
  );
});

/** Large card of "All restaurants": a dish inside a category, a restaurant under "All". */
export const CategoryCard = memo(function CategoryCard({ row, saved, onOpen, onToggleSaved }) {
  const { width } = useWindowDimensions();
  const badge = row.dishName
    ? `₹${row.dishPrice || row.featuredPrice || 0}`
    : row.featuredDish
      ? [row.featuredDish, row.featuredPrice ? `₹${row.featuredPrice}` : ""].filter(Boolean).join(" • ")
      : "";
  const when = [row.deliveryTime, row.distance].filter(Boolean).join("  |  ");
  return (
    <Pressable onPress={() => onOpen(row)} style={styles.card}>
      <View style={styles.cardImage}>
        <AppImage src={row.dishImage || row.image} width={width - 32} style={StyleSheet.absoluteFill} />
        {badge ? (
          <View style={styles.badge}>
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: "#ffffff" }}>{badge}</Text>
          </View>
        ) : null}
        {row.isAd ? (
          <View style={styles.ad}>
            <Text style={{ fontSize: 10, color: "#ffffff" }}>Ad</Text>
          </View>
        ) : null}
        <Pressable accessibilityLabel={saved ? "Remove bookmark" : "Bookmark"} hitSlop={6} onPress={() => onToggleSaved(row.id)} style={[styles.bookmark, styles.center]}>
          <Bookmark size={20} color={saved ? tw.gray800 : tw.gray600} fill={saved ? tw.gray800 : "none"} />
        </Pressable>
      </View>
      <View style={{ padding: 12 }}>
        <View style={styles.nameRow}>
          <View style={{ flex: 1 }}>
            <Text heading numberOfLines={1} style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray900 }}>{row.dishName || row.name}</Text>
            {row.dishName ? <Text numberOfLines={1} style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: tw.gray500 }}>{row.name}</Text> : null}
          </View>
          <View style={styles.rating}>
            <Rating value={row.rating} />
          </View>
        </View>
        {when ? (
          <View style={styles.line}>
            <Clock size={16} color={tw.gray500} strokeWidth={1.5} />
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray500 }}>{when}</Text>
          </View>
        ) : null}
        {row.offer ? (
          <View style={[styles.line, { gap: 8 }]}>
            <BadgePercent size={16} color={ORANGE} />
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray700 }}>{row.offer}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

// ---------------- Filter sheet ----------------

const SORTS = [
  { id: null, label: "Relevance" },
  { id: "price-low", label: "Price: Low to High" },
  { id: "price-high", label: "Price: High to Low" },
  { id: "rating-high", label: "Rating: High to Low" },
  { id: "rating-low", label: "Rating: Low to High" },
];

// All sections sit in one scroll; the tabs on the left jump to them.
const SECTIONS = [
  { id: "sort", tab: "Sort By", title: "Sort by", Icon: ArrowDownUp, rows: SORTS },
  { id: "time", tab: "Time", title: "Estimated Time", Icon: Timer, tiles: [{ id: "under-30-mins", label: "Under 30 mins" }, { id: "delivery-under-45", label: "Under 45 mins" }] },
  { id: "rating", tab: "Rating", title: "Restaurant Rating", Icon: Star, tiles: [{ id: "rating-35-plus", label: "Rated 3.5+" }, { id: "rating-4-plus", label: "Rated 4.0+" }, { id: "rating-45-plus", label: "Rated 4.5+" }] },
  { id: "distance", tab: "Distance", title: "Distance", Icon: MapPin, tiles: [{ id: "distance-under-1km", label: "Under 1 km" }, { id: "distance-under-2km", label: "Under 2 km" }] },
  { id: "price", tab: "Dish Price", title: "Dish Price", Icon: IndianRupee, rows: [{ id: "price-under-200", label: "Under ₹200" }, { id: "under-250", label: "Under ₹250" }, { id: "price-under-500", label: "Under ₹500" }] },
  { id: "offers", tab: "Offers", title: "Offers", Icon: BadgePercent, tiles: [{ id: "flat-50-off", label: "Flat 50% OFF" }, { id: "price-match", label: "Price Match" }] },
  // The web lists these two without any effect.
  { id: "trust", tab: "Trust", title: "Trust Markers", Icon: ShieldCheck, rows: [{ id: "top-rated", label: "Top Rated", inert: true }, { id: "trusted", label: "Trusted by 1000+ users", inert: true }] },
];

export function CategoryFilterSheet({ visible, onClose, filters, onToggle, sortBy, onSort, onClear }) {
  const { width, height } = useWindowDimensions();
  const scrollRef = useRef(null);
  const tops = useRef({});
  const [tab, setTab] = useState("sort");
  const half = Math.floor((width - 96 - 32 - 12) / 2);
  const any = filters.length > 0 || Boolean(sortBy);

  const onScroll = (e) => {
    const { contentOffset, layoutMeasurement } = e.nativeEvent;
    const line = contentOffset.y + layoutMeasurement.height * 0.25;
    const current = SECTIONS.filter((s) => (tops.current[s.id] ?? Infinity) <= line).pop();
    if (current) setTab(current.id);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="85%" style={{ backgroundColor: "#ffffff" }}>
      <View style={styles.sheetHead}>
        <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.gray900 }}>Filters and sorting</Text>
        <Pressable hitSlop={8} onPress={onClear}>
          <Text style={{ fontSize: 14, fontWeight: "500", color: ORANGE }}>Clear all</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", height: Math.min(Math.round(height * 0.85) - 150, 560) }}>
        <View style={styles.sidebar}>
          {SECTIONS.map(({ id, tab: label, Icon }) => {
            const color = tab === id ? ORANGE : tw.gray500;
            return (
              <Pressable
                key={id}
                onPress={() => scrollRef.current?.scrollTo({ y: tops.current[id] || 0, animated: true })}
                style={[styles.tab, tab === id && { backgroundColor: "#ffffff" }]}
              >
                {tab === id ? <View style={styles.tabMark} /> : null}
                <Icon size={20} color={color} strokeWidth={1.5} />
                <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "500", color }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} onScroll={onScroll} scrollEventThrottle={100}>
          {SECTIONS.map(({ id, title, Icon, rows, tiles }) => (
            <View
              key={id}
              style={{ marginBottom: 32 }}
              onLayout={(e) => {
                tops.current[id] = e.nativeEvent.layout.y;
              }}
            >
              <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "600", marginBottom: 16, color: tw.gray900 }}>{title}</Text>
              <View style={tiles ? styles.tiles : { gap: 12 }}>
                {(tiles || rows).map((o) => {
                  const on = id === "sort" ? sortBy === o.id : filters.includes(o.id);
                  return (
                    <Pressable
                      key={o.label}
                      onPress={o.inert ? undefined : () => (id === "sort" ? onSort(o.id) : onToggle(o.id))}
                      style={[tiles ? [styles.option, styles.optionTile, { width: half }] : styles.option, on && { borderColor: ORANGE, backgroundColor: "#FFF5F5" }]}
                    >
                      {tiles ? <Icon size={24} strokeWidth={1.5} color={on ? ORANGE : tw.gray600} fill={on && id === "rating" ? ORANGE : "none"} /> : null}
                      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: on ? ORANGE : tw.gray700 }}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
      <View style={styles.sheetFoot}>
        <Pressable onPress={onClose} style={styles.footButton}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: tw.gray700 }}>Close</Text>
        </Pressable>
        <Pressable onPress={onClose} style={[styles.footButton, { backgroundColor: any ? ORANGE : tw.gray200 }]}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: any ? "#ffffff" : tw.gray500 }}>Show results</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  back: { width: 36, height: 36, borderRadius: 18 },
  searchBox: {
    flex: 1, height: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12,
    borderRadius: 8, borderWidth: 1, borderColor: tw.gray300, backgroundColor: tw.gray50,
  },
  searchInput: { flex: 1, height: 42, padding: 0, fontSize: 14, color: tw.gray900 },
  rail: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  railContent: { gap: 16, paddingHorizontal: 16, paddingVertical: 12 },
  railItem: { alignItems: "center", gap: 6, paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: "transparent" },
  circle: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: "transparent", backgroundColor: tw.gray100 },
  chip: {
    height: 28, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10,
    borderRadius: 6, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff",
  },
  tile: { borderRadius: 12, overflow: "hidden", marginBottom: 8, backgroundColor: tw.gray100 },
  tileOffer: { position: "absolute", top: 6, left: 6, right: 0, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  tileRating: {
    position: "absolute", left: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 6, paddingVertical: 1,
    borderWidth: 4, borderColor: "#ffffff", borderRadius: 6, backgroundColor: "#00a63e",
  },
  card: { marginHorizontal: 16, marginBottom: 16, borderRadius: 6, backgroundColor: "#ffffff", boxShadow: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)" },
  cardImage: { height: 176, borderTopLeftRadius: 6, borderTopRightRadius: 6, overflow: "hidden", backgroundColor: tw.gray100 },
  badge: { position: "absolute", top: 12, left: 12, maxWidth: "72%", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: "rgba(30,41,57,0.8)" },
  ad: { position: "absolute", top: 12, right: 56, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.5)" },
  bookmark: { position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.9)" },
  nameRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 8 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: "#00a63e" },
  line: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 4 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: 1, borderBottomColor: tw.gray200 },
  sidebar: { width: 96, borderRightWidth: 1, borderRightColor: tw.gray200, backgroundColor: tw.gray50 },
  tab: { alignItems: "center", gap: 4, paddingVertical: 14, paddingHorizontal: 8 },
  tabMark: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: ORANGE },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  option: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: tw.gray200 },
  optionTile: { alignItems: "center", gap: 8, paddingHorizontal: 4, paddingVertical: 16 },
  sheetFoot: { flexDirection: "row", gap: 16, padding: 16, borderTopWidth: 1, borderTopColor: tw.gray200 },
  footButton: { flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: 12 },
});
