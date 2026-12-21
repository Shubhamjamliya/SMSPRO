// Port of Frontend/src/modules/Food/pages/user/Dining.jsx (Dining tab).
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getDiningCategories, getDiningHeroBanners, getDiningRestaurants } from "../../api";
import DiningFilterSheet from "../../components/dining/DiningFilterSheet";
import {
  DiningCategories,
  DiningEmpty,
  DiningFilterChips,
  DiningHero,
  DiningRestaurantCard,
  DiningRestaurantSkeleton,
  DiningSearchBar,
  PlacesDivider,
} from "../../components/dining/DiningParts";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import FoodPageHeader from "../../components/shell/FoodPageHeader";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import { useSearchOverlay } from "../../context/SearchOverlayContext";
import { filterRestaurantsBySearch, sanitizeSearchQuery, useUnifiedSearch } from "../../lib/foodSearch";
import { calculateDistanceKm } from "../restaurant/lib";
import { isBookable, NAV_KEYS, navigateWithState, slugifyValue } from "./diningLib";

const firstNumber = (text) => parseFloat(String(text).match(/\d+\.?\d*/)?.[0] ?? "NaN");

const FILTERS = {
  "delivery-under-30": (r) => firstNumber(r.deliveryTime) <= 30,
  "delivery-under-45": (r) => firstNumber(r.deliveryTime) <= 45,
  "distance-under-1km": (r) => r.distanceValue <= 1,
  "distance-under-2km": (r) => r.distanceValue <= 2,
  "rating-35-plus": (r) => r.rating >= 3.5,
  "rating-4-plus": (r) => r.rating >= 4,
  "rating-45-plus": (r) => r.rating >= 4.5,
  "price-under-200": (r) => r.featuredPrice > 0 && r.featuredPrice <= 200,
  "price-under-500": (r) => r.featuredPrice > 0 && r.featuredPrice <= 500,
};

function toRestaurant(r, index, location) {
  const name = String(r.restaurantName || r.name || "").trim();
  const at = r.location;
  const point = [location?.latitude, location?.longitude, at?.latitude ?? at?.coordinates?.[1], at?.longitude ?? at?.coordinates?.[0]].map(Number);
  const distanceValue = point.every(Number.isFinite) ? calculateDistanceKm(...point) : Infinity;
  const image = [r.coverImages?.[0], r.coverImage, r.menuImages?.[0], r.profileImage].map((v) => v?.url || v).find((v) => typeof v === "string" && v);
  return {
    ...r,
    id: String(r._id || r.id || `restaurant-${index}`),
    name,
    slug: String(r.restaurantNameNormalized || "").trim() || slugifyValue(name),
    cuisine: Array.isArray(r.cuisines) && r.cuisines.length > 0 ? r.cuisines.join(", ") : "Multi-cuisine",
    image: image || "",
    offer: String(r.offer || "Pre-book table").trim(),
    featuredDish: String(r.featuredDish || "Chef's special").trim(),
    featuredPrice: Number(r.featuredPrice || 0),
    rating: Number(r.rating || r.avgRating || 0),
    deliveryTime: String(
      r.estimatedDeliveryTime || r.deliveryTime || (r.estimatedDeliveryTimeMinutes ? `${r.estimatedDeliveryTimeMinutes} mins` : "30–40 mins"),
    ).trim(),
    distanceValue,
    distance: Number.isFinite(distanceValue) ? `${distanceValue.toFixed(1)} km` : "—",
    diningType: r.diningSettings?.diningType || r.categories?.[0]?.slug || "dining",
  };
}

/** Banners and categories once; restaurants again when the city changes. */
function useDiningData() {
  const { location, zoneId } = useAppLocation();
  const [fixed, setFixed] = useState({ banners: [], categories: [], loading: true });
  const [restaurants, setRestaurants] = useState({ list: [], loading: true });

  useEffect(() => {
    let active = true;
    Promise.all([getDiningHeroBanners().catch(() => null), getDiningCategories().catch(() => null)]).then(([b, c]) => {
      if (!active) return;
      const rows = Array.isArray(b?.data?.banners) ? b.data.banners : Array.isArray(b?.data) ? b.data : [];
      setFixed({
        banners: rows
          .map((x, i) => ({ ...x, _id: x?._id || `dining-banner-${i}`, imageUrl: x?.imageUrl || x?.image || x?.url || "", sortOrder: Number(x?.sortOrder ?? x?.order ?? i) }))
          .filter((x) => x.imageUrl && x.isActive !== false)
          .sort((x, y) => x.sortOrder - y.sortOrder),
        categories: (Array.isArray(c?.data) ? c.data : [])
          .map((x) => ({ ...x, name: String(x?.name || "").trim(), slug: slugifyValue(x?.slug || x?.name), imageUrl: String(x?.imageUrl || "").trim() }))
          .filter((x) => x.name),
        loading: false,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const city = String(location?.city || "").trim();
  useEffect(() => {
    let active = true;
    getDiningRestaurants(city && city.toLowerCase() !== "current location" ? { city } : {})
      .then((res) => (Array.isArray(res?.data) ? res.data : []))
      .catch(() => [])
      .then((list) => active && setRestaurants({ list, loading: false }));
    return () => {
      active = false;
    };
  }, [city]);

  const nearby = useMemo(() => {
    const all = restaurants.list
      .filter((r) => String(r?.restaurantName || r?.name || "").trim() && isBookable(r))
      .map((r, i) => toRestaurant(r, i, location));
    const close = all.filter((r) => r.distanceValue <= 10).sort((a, b) => a.distanceValue - b.distanceValue);
    return { all, shown: close.length > 0 ? close : all };
  }, [restaurants.list, location]);

  // Only categories that have a restaurant.
  const categories = useMemo(() => {
    const used = new Set(
      nearby.all.flatMap((r) => [r.diningSettings?.diningType, ...(Array.isArray(r.categories) ? r.categories : [])].flat())
        .map((c) => slugifyValue(typeof c === "object" ? c?.slug || c?.name || c?.title : c)),
    );
    return fixed.categories.filter((c) => used.has(c.slug));
  }, [fixed.categories, nearby.all]);

  return { location, zoneId, banners: fixed.banners, bannersLoading: fixed.loading, categories, restaurants: nearby.shown, loading: restaurants.loading };
}

function DiningScreen() {
  const insets = useSafeAreaInsets();
  const { openSearch, setSearchValue } = useSearchOverlay();
  const { addFavorite, removeFavorite, isFavorite } = useProfile();
  const { location, zoneId, banners, bannersLoading, categories, restaurants, loading } = useDiningData();

  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(() => new Set());
  const [sortBy, setSortBy] = useState(null);
  const [cuisine, setCuisine] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const term = sanitizeSearchQuery(query);
  const { suggestions } = useUnifiedSearch(query, { zoneId, lat: location?.latitude, lng: location?.longitude, limit: 24 });

  const shown = useMemo(() => {
    let list = [...restaurants];
    if (term) {
      const byText = filterRestaurantsBySearch(list, term);
      const byDish = new Set(suggestions.map((s) => s.restaurantId));
      list = [...byText, ...list.filter((r) => byDish.has(r.id) && !byText.includes(r))];
    }
    filters.forEach((id) => {
      list = list.filter(FILTERS[id]);
    });
    if (cuisine) list = list.filter((r) => r.cuisine.toLowerCase().includes(cuisine.toLowerCase()));
    if (sortBy) list.sort((a, b) => (sortBy === "rating-high" ? b.rating - a.rating : a.rating - b.rating));
    return list;
  }, [restaurants, term, suggestions, filters, cuisine, sortBy]);

  const toggleFilter = (id) =>
    setFilters((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const clearFilters = () => {
    setFilters(new Set());
    setSortBy(null);
    setCuisine(null);
  };
  const openFullSearch = () => {
    if (query) setSearchValue(query);
    openSearch();
  };
  const openRestaurant = (r) =>
    navigateWithState({ pathname: "/food/dining/[diningType]/[slug]", params: { diningType: slugifyValue(r.diningType) || "dining", slug: r.slug } }, NAV_KEYS.details(r.slug), { restaurant: r });
  const toggleFavorite = (r) => {
    if (isFavorite(r.slug)) removeFavorite(r.slug);
    else {
      addFavorite({ slug: r.slug, name: r.name, cuisine: r.cuisine, rating: r.rating, deliveryTime: r.deliveryTime, distance: r.distance, image: r.image });
    }
  };

  return (
    <View style={styles.root}>
      <FoodPageHeader path="/food/dining">
        <DiningSearchBar
          value={query}
          onChangeText={setQuery}
          onOpenSearch={openFullSearch}
          onSubmit={() => term && router.push({ pathname: "/food/search", params: { q: term } })}
        />
      </FoodPageHeader>
      <FlatList
        data={loading ? [] : shown}
        keyExtractor={(r) => r.id}
        refreshControl={<ScreenRefreshControl />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: NAV_CLEARANCE + insets.bottom }}
        ListHeaderComponent={
          <>
            <DiningHero banners={banners} loadingBanners={bannersLoading} loading={loading} />
            <View style={styles.content}>
              <DiningCategories
                loading={loading}
                categories={categories}
                onOpen={(c) => router.push({ pathname: "/food/dining/[category]", params: { category: c.slug } })}
                onSeeAll={() => router.push("/food/categories")}
              />
              <DiningFilterChips
                active={filters}
                count={filters.size + (sortBy ? 1 : 0) + (cuisine ? 1 : 0)}
                onToggle={toggleFilter}
                onOpenFilters={() => setFilterOpen(true)}
              />
              <PlacesDivider label={loading ? "Loading…" : `${shown.length} places nearby`} />
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.side}>
            {loading ? (
              [0, 1, 2].map((i) => <DiningRestaurantSkeleton key={i} />)
            ) : (
              <DiningEmpty
                term={term}
                onClear={() => {
                  clearFilters();
                  setQuery("");
                }}
              />
            )}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.side}>
            <DiningRestaurantCard
              restaurant={item}
              favorite={isFavorite(item.slug)}
              onPress={() => openRestaurant(item)}
              onToggleFavorite={() => toggleFavorite(item)}
            />
          </View>
        )}
      />
      <DiningFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        activeFilters={filters}
        onToggleFilter={toggleFilter}
        sortBy={sortBy}
        onChangeSort={setSortBy}
        selectedCuisine={cuisine}
        onChangeCuisine={setCuisine}
        onClearAll={clearFilters}
        resultCount={shown.length}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#fcfcff" },
  content: { paddingHorizontal: 16, paddingTop: 24 },
  side: { paddingHorizontal: 16 },
});

export default withScreenRefresh(DiningScreen);
