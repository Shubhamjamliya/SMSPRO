// Port of Frontend/src/modules/Food/pages/user/search/ProfessionalSearch.jsx (/food/search?q=&cat=).
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, BadgePercent, Clock, History, Mic, Search, Star, Utensils, X } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getSearchCategories, unifiedSearch } from "../../api";
import { useVoiceSearch } from "../../components/shell/useVoiceSearch";
import { AppImage, Button, Text, inputFont } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { sanitizeSearchQuery } from "../../lib/foodSearch";
import { useAppBack } from "../../navigation/back";
import { KEYS, store } from "../../storage";
import { tw } from "../../theme/tokens";

const ORANGE = "#FF6A00";
const resultCache = new Map();

const urlOf = (v) => (typeof v === "string" ? v : v?.url || "");
const firstOf = (list) => (Array.isArray(list) ? urlOf(list[0]) : "");

function useSearch(query, categoryId, onFound) {
  const { location, zoneId } = useAppLocation();
  const term = sanitizeSearchQuery(query);
  const key = term || categoryId ? JSON.stringify([term.toLowerCase(), categoryId || "", zoneId || ""]) : "";
  const [found, setFound] = useState({ key: "", rows: [] });
  const lat = location?.latitude;
  const lng = location?.longitude;

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    // Typing waits 400 ms; a tapped category or recent search is also only asked once.
    const timer = setTimeout(async () => {
      let rows = resultCache.get(key);
      if (!rows) {
        try {
          const params = { q: term, lat, lng };
          if (categoryId) params.categoryId = categoryId;
          if (zoneId) params.zoneId = zoneId;
          const res = await unifiedSearch(params);
          rows = Array.isArray(res?.data?.restaurants) ? res.data.restaurants : [];
          if (resultCache.size >= 30) resultCache.delete(resultCache.keys().next().value);
          resultCache.set(key, rows);
        } catch {
          rows = [];
        }
      }
      if (!active) return;
      setFound({ key, rows });
      if (term) onFound(term);
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, term, categoryId, zoneId, lat, lng, onFound]);

  return { active: Boolean(key), loading: Boolean(key) && found.key !== key, rows: found.key === key ? found.rows : [] };
}

function useSearchHistory() {
  const [history, setHistory] = useState([]);
  useEffect(() => {
    store.get(KEYS.searchHistory, []).then((saved) => Array.isArray(saved) && setHistory(saved));
  }, []);
  const [add] = useState(() => (term) =>
    setHistory((prev) => {
      const next = [term, ...prev.filter((h) => h.toLowerCase() !== term.toLowerCase())].slice(0, 5);
      store.set(KEYS.searchHistory, next);
      return next;
    }),
  );
  return [history, add];
}

function DishResult({ r, query }) {
  const open = () =>
    router.push({ pathname: "/food/restaurants/[slug]", params: { slug: String(r.slug || r._id), ...(r.matchedDishId ? { dish: String(r.matchedDishId) } : {}) } });
  return (
    <Pressable onPress={open} style={styles.dish}>
      <View style={styles.dishImage}>
        <AppImage src={urlOf(r.matchedDishImage) || urlOf(r.profileImage) || firstOf(r.coverImages) || urlOf(r.image)} width={96} style={StyleSheet.absoluteFill} />
        {r.pureVegRestaurant ? (
          <View style={styles.veg}>
            <View style={styles.vegDot} />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, justifyContent: "center" }}>
        <Text numberOfLines={1} style={styles.matched}>{`Matched: ${r.matchedDish || query}`.toUpperCase()}</Text>
        <Text heading numberOfLines={1} style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate900 }}>{r.restaurantName || r.name}</Text>
        <View style={styles.dishMeta}>
          <Star size={12} color={ORANGE} fill={ORANGE} />
          <Text style={{ fontSize: 12, fontWeight: "600", color: "#314158" }}>{r.rating || "New"}</Text>
          <Text numberOfLines={1} style={styles.dishMetaText}>
            {["", r.estimatedDeliveryTime || "30-40 mins", r.cuisines?.slice(0, 2).join(", ")].filter((v) => v != null).join("  •  ")}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function RestaurantResult({ r }) {
  const { width } = useWindowDimensions();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/food/restaurants/[slug]", params: { slug: String(r.restaurantId || r._id) } })}
      style={{ marginHorizontal: 16, marginBottom: 24 }}
    >
      <View style={styles.cover}>
        <AppImage src={firstOf(r.coverImages) || urlOf(r.profileImage) || urlOf(r.image)} width={width - 32} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0)", "rgba(0,0,0,0.6)"]} style={StyleSheet.absoluteFill} />
        <View style={styles.coverText}>
          <View style={{ flex: 1 }}>
            <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", marginBottom: 4, color: "#ffffff" }}>{r.restaurantName || r.name}</Text>
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: "rgba(255,255,255,0.8)" }}>{r.cuisines?.join(", ")}</Text>
          </View>
          <View style={styles.coverRating}>
            <Star size={12} color="#ffffff" fill="#ffffff" />
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#ffffff" }}>{r.rating || "4.0"}</Text>
          </View>
        </View>
        {r.offer ? (
          <View style={styles.offer}>
            <BadgePercent size={12} color="#ffffff" />
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: -0.5, color: "#ffffff" }}>{String(r.offer).toUpperCase()}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.coverFoot}>
        <Clock size={12} color={tw.slate500} />
        <Text style={{ flex: 1, fontSize: 11, lineHeight: 16, fontWeight: "500", color: tw.slate500 }}>
          {`${r.estimatedDeliveryTime || "30 mins"}  •  ${r.location?.area || "Nearby"}`}
        </Text>
        <View style={styles.topPick}>
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: ORANGE }}>TOP PICK</Text>
        </View>
      </View>
    </Pressable>
  );
}

function Categories({ categories, selected, onSelect }) {
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - 32 - 48) / 4);
  return (
    <View style={{ marginBottom: 32, paddingHorizontal: 16 }}>
      <Text heading style={[styles.label, { marginBottom: 16 }]}>TOP CATEGORIES</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
        {categories.map((c) => {
          const on = selected === c._id;
          return (
            <Pressable key={c._id} onPress={() => onSelect(c._id)} style={{ width: cell, alignItems: "center", transform: [{ scale: on ? 1.1 : 1 }] }}>
              <View style={[styles.categoryImage, on && { borderColor: ORANGE }]}>
                {c.image ? <AppImage src={c.image} width={56} style={StyleSheet.absoluteFill} /> : <Utensils size={24} color="#cad5e2" />}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 16, fontWeight: "500", textAlign: "center", color: on ? "#C83C00" : "#45556c" }}>{c.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const SectionTitle = ({ children }) => (
  <View style={styles.sectionTitle}>
    <View style={{ width: 4, height: 20, borderRadius: 2, backgroundColor: ORANGE }} />
    <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>{children}</Text>
  </View>
);

function SearchPage({ params }) {
  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const { zoneId } = useAppLocation();
  const [query, setQuery] = useState(typeof params.q === "string" ? params.q : "");
  const [categoryId, setCategoryId] = useState(typeof params.cat === "string" ? params.cat : null);
  const [categories, setCategories] = useState([]);
  const [history, addToHistory] = useSearchHistory();
  const { active, loading, rows } = useSearch(query, categoryId, addToHistory);
  const { isListening, startListening, stopListening } = useVoiceSearch((text) => setQuery(text));

  useEffect(() => {
    let mounted = true;
    getSearchCategories(zoneId ? { zoneId } : {})
      .then((res) => mounted && setCategories(Array.isArray(res?.data?.categories) ? res.data.categories : []))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [zoneId]);

  const clear = () => {
    setQuery("");
    setCategoryId(null);
  };

  const dishes = rows.filter((r) => r.matchType === "food");
  const restaurants = rows.filter((r) => r.matchType !== "food");
  const items = [];
  if (!query && !loading) {
    items.push({ type: "categories", key: "categories" });
    if (history.length > 0) items.push({ type: "history", key: "history" });
  }
  if (loading) items.push({ type: "loading", key: "loading" });
  else if (active) {
    if (dishes.length > 0) items.push({ type: "title", key: "t-dishes", title: "Dishes from restaurants" });
    dishes.forEach((r, i) => items.push({ type: "dish", key: `d-${r._id}-${r.matchedDishId || i}`, r }));
    if (restaurants.length > 0) items.push({ type: "title", key: "t-restaurants", title: "Restaurants" });
    restaurants.forEach((r) => items.push({ type: "restaurant", key: `r-${r._id}`, r }));
    if (rows.length === 0) items.push({ type: "empty", key: "empty" });
  }

  const renderItem = ({ item }) => {
    switch (item.type) {
      case "title":
        return <SectionTitle>{item.title}</SectionTitle>;
      case "dish":
        return <DishResult r={item.r} query={query} />;
      case "restaurant":
        return <RestaurantResult r={item.r} />;
      case "categories":
        return <Categories categories={categories} selected={categoryId} onSelect={(id) => setCategoryId((c) => (c === id ? null : id))} />;
      case "history":
        return (
          <View style={{ marginBottom: 32, paddingHorizontal: 16 }}>
            <Text heading style={[styles.label, { marginBottom: 8 }]}>RECENTLY SEARCHED</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {history.map((term) => (
                <Pressable key={term} onPress={() => setQuery(term)} style={styles.recent}>
                  <History size={12} color="#45556c" />
                  <Text style={{ fontSize: 14, lineHeight: 20, color: "#45556c" }}>{term}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      case "loading":
        return (
          <View style={{ alignItems: "center", paddingVertical: 80, gap: 12 }}>
            <ActivityIndicator size="large" color={ORANGE} />
            <Text style={{ fontSize: 14, color: tw.slate400 }}>Finding the best for you...</Text>
          </View>
        );
      default:
        return (
          <View style={{ alignItems: "center", paddingVertical: 80, paddingHorizontal: 16 }}>
            <View style={styles.emptyIcon}>
              <Search size={32} color="#cad5e2" />
            </View>
            <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", marginBottom: 8, color: tw.slate900 }}>No restaurants found</Text>
            <Text style={{ maxWidth: 320, fontSize: 14, lineHeight: 20, textAlign: "center", color: tw.slate500 }}>
              No matches for restaurants or dishes. Try another name, cuisine, or category.
            </Text>
            <Button variant="outline" title="Clear all filters" onPress={clear} style={{ marginTop: 24, borderRadius: 12, borderColor: ORANGE }} textStyle={{ color: ORANGE }} />
          </View>
        );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={{ padding: 8 }}>
          <ArrowLeft size={20} color={tw.slate900} />
        </Pressable>
        <View style={styles.box}>
          <Search size={16} color={tw.slate400} />
          <TextInput
            autoFocus={!params.q}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            placeholder="Search for restaurants or dishes..."
            placeholderTextColor={tw.slate500}
            style={[styles.input, inputFont]}
          />
          {query ? (
            <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={clear}>
              <X size={16} color={tw.slate400} />
            </Pressable>
          ) : null}
          <Pressable accessibilityLabel="Voice search" hitSlop={8} onPress={isListening ? stopListening : startListening} style={{ transform: [{ scale: isListening ? 1.25 : 1 }] }}>
            <Mic size={20} color={isListening ? ORANGE : tw.slate400} />
          </Pressable>
        </View>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 32 }}
      />
    </View>
  );
}

export default function SearchScreen() {
  const params = useLocalSearchParams();
  return <SearchPage key={`${params.q}|${params.cat}`} params={params} />; // a new link starts a new search
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: "#e2e8f0", backgroundColor: "#ffffff",
  },
  box: { flex: 1, height: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: tw.slate100 },
  input: { flex: 1, height: 44, padding: 0, fontSize: 16, color: tw.slate900 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "600", letterSpacing: 0.7, paddingHorizontal: 4, color: tw.slate500 },
  categoryImage: {
    width: 56, height: 56, borderRadius: 16, marginBottom: 8, overflow: "hidden", alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: "transparent", backgroundColor: "#ffffff",
  },
  recent: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 99, borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#ffffff",
  },
  sectionTitle: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginBottom: 16 },
  dish: {
    flexDirection: "row", gap: 16, marginHorizontal: 16, marginBottom: 16, padding: 12, borderRadius: 16,
    borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)",
  },
  dishImage: { width: 96, height: 96, borderRadius: 12, overflow: "hidden", backgroundColor: tw.slate100 },
  veg: { position: "absolute", top: 4, left: 4, width: 16, height: 16, padding: 1, borderWidth: 1, borderColor: "#00a63e", borderRadius: 2, backgroundColor: "#ffffff" },
  vegDot: { flex: 1, borderRadius: 8, backgroundColor: "#00a63e" },
  matched: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, marginBottom: 4, color: ORANGE },
  dishMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  dishMetaText: { flex: 1, fontSize: 12, lineHeight: 16, color: tw.slate500 },
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: 24, overflow: "hidden", marginBottom: 12, backgroundColor: "#e2e8f0" },
  coverText: { position: "absolute", left: 16, right: 16, bottom: 16, flexDirection: "row", alignItems: "flex-end", gap: 12 },
  coverRating: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", backgroundColor: "rgba(255,255,255,0.2)",
  },
  offer: {
    position: "absolute", top: 16, left: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 6,
    borderTopRightRadius: 8, borderBottomRightRadius: 8, backgroundColor: ORANGE,
  },
  coverFoot: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4 },
  topPick: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, backgroundColor: "#fff5f5" },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, marginBottom: 16, alignItems: "center", justifyContent: "center", backgroundColor: tw.slate100 },
});
