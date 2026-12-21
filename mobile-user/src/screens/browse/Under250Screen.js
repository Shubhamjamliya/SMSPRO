// Port of Frontend/src/modules/Food/pages/user/Under250.jsx (Under 250 tab).
import { router } from "expo-router";
import { Tag } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  FullMenuLink,
  RestaurantHead,
  Under250Banner,
  Under250CategoryRail,
  Under250DishCard,
  Under250FilterBar,
  Under250Skeleton,
} from "../../components/browse/Under250Parts";
import { SortSheet, UNDER250_SORT_OPTIONS, Under250DishSheet } from "../../components/browse/Under250Sheets";
import AddToCartAnimation from "../../components/shell/AddToCartAnimation";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import FoodPageHeader from "../../components/shell/FoodPageHeader";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import useDishCart from "../../hooks/useDishCart";
import useLatest from "../../hooks/useLatest";
import { KEYS, store } from "../../storage";
import { tw } from "../../theme/tokens";
import { WEB_ORIGIN } from "../restaurant/lib";
import useUnder250Data from "./useUnder250Data";

const NO_FILTERS = { selectedSort: null, activeCategory: null, under30MinsFilter: false };

const minutesOf = (value) => {
  const nums = String(value ?? "").match(/\d+/g)?.map(Number) || [];
  if (nums.length === 0) return 999;
  return /\d\s*-\s*\d/.test(String(value)) ? (nums[0] + nums[1]) / 2 : nums[0];
};

const kmOf = (restaurant) => {
  if (Number.isFinite(restaurant.distanceInKm)) return restaurant.distanceInKm;
  const n = parseFloat(String(restaurant.distance).match(/\d+\.?\d*/)?.[0]);
  if (!Number.isFinite(n)) return 999;
  return /\d\s*m\b/i.test(restaurant.distance) ? n / 1000 : n;
};

const SORTERS = {
  "rating-high": (a, b) => b.rating - a.rating || b.menuItems.length - a.menuItems.length,
  "delivery-time-low": (a, b) => minutesOf(a.deliveryTime) - minutesOf(b.deliveryTime) || b.rating - a.rating || a.index - b.index,
  "distance-low": (a, b) => kmOf(a) - kmOf(b) || b.rating - a.rating || a.index - b.index,
};

function useFilters() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const restored = useRef(false);
  useEffect(() => {
    store.get(KEYS.under250Filters).then((saved) => {
      restored.current = true;
      if (saved) setFilters({ ...NO_FILTERS, ...saved });
    });
  }, []);
  useEffect(() => {
    if (restored.current) store.set(KEYS.under250Filters, filters);
  }, [filters]);
  return [filters, setFilters];
}

function Under250Screen() {
  const insets = useSafeAreaInsets();
  const { location, zoneId, isOutOfService } = useAppLocation();
  const { addDishFavorite, removeDishFavorite, isDishFavorite } = useProfile();
  const { quantities, setQuantity } = useDishCart();
  const { banners, categories, restaurants } = useUnder250Data({ zoneId, location });
  const [filters, setFilters] = useFilters();
  const [sortOpen, setSortOpen] = useState(false);
  const [selected, setSelected] = useState(null); // {item, restaurant}
  const [dishOpen, setDishOpen] = useState(false);

  const { selectedSort, activeCategory, under30MinsFilter } = filters;
  const visible = useMemo(() => {
    const wanted = categories.list.find((c) => c.id === activeCategory)?.name.toLowerCase();
    let list = restaurants.list;
    if (wanted) {
      const matches = (item) => [item.category, item.sectionName, item.subsectionName].some((v) => String(v || "").toLowerCase() === wanted);
      list = list.map((r) => ({ ...r, menuItems: r.menuItems.filter(matches) })).filter((r) => r.menuItems.length > 0);
    }
    if (under30MinsFilter) list = list.filter((r) => minutesOf(r.deliveryTime) <= 30);
    return SORTERS[selectedSort] ? [...list].sort(SORTERS[selectedSort]) : list;
  }, [restaurants.list, categories.list, activeCategory, under30MinsFilter, selectedSort]);

  // One list row per restaurant heading, pair of dishes and "View full menu" link.
  const rows = useMemo(() => {
    const out = [{ type: "top", key: "top" }, { type: "filters", key: "filters" }];
    visible.forEach((restaurant, n) => {
      out.push({ type: "head", key: `h-${restaurant.id}`, restaurant, divided: n > 0 });
      for (let i = 0; i < restaurant.menuItems.length; i += 2) {
        out.push({ type: "dishes", key: `d-${restaurant.id}-${i}`, restaurant, items: restaurant.menuItems.slice(i, i + 2) });
      }
      out.push({ type: "more", key: `m-${restaurant.id}`, restaurant });
    });
    return out;
  }, [visible]);

  const onOpen = useCallback((item, restaurant) => {
    setSelected({ item, restaurant });
    setDishOpen(true);
  }, []);
  const setQuantityRef = useLatest(setQuantity);
  const quantitiesRef = useLatest(quantities);
  const onStep = useCallback(
    (item, restaurant, delta, e) => setQuantityRef.current(item, restaurant, Math.max(0, (quantitiesRef.current[item.id] || 0) + delta), e),
    [setQuantityRef, quantitiesRef],
  );

  const toggleBookmark = ({ item, restaurant }) => {
    if (isDishFavorite(item.id, restaurant.id)) removeDishFavorite(item.id, restaurant.id);
    else {
      addDishFavorite({
        id: item.id,
        name: item.name,
        description: item.description,
        price: item.price,
        image: item.image,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        restaurantSlug: restaurant.slug,
        foodType: item.foodType,
      });
    }
  };
  const shareDish = ({ item, restaurant }) => {
    const url = `${WEB_ORIGIN}/user/restaurants/${restaurant.slug}?dish=${encodeURIComponent(item.id)}`;
    Share.share({ title: item.name, message: `Check out ${item.name} from ${restaurant.name} ${url}` }).catch(() => {});
  };

  const hasFilters = Boolean(activeCategory || under30MinsFilter || selectedSort);
  const renderRow = ({ item: row }) => {
    if (row.type === "top") {
      return (
        <>
          <Under250Banner banners={banners.list} loading={banners.loading} />
          <Under250CategoryRail
            categories={categories.list}
            loading={categories.loading}
            active={activeCategory}
            onSelect={(id) => setFilters((f) => ({ ...f, activeCategory: id }))}
          />
        </>
      );
    }
    if (row.type === "filters") {
      return (
        <Under250FilterBar
          sortLabel={selectedSort ? UNDER250_SORT_OPTIONS.find((o) => o.id === selectedSort)?.label : ""}
          under30={under30MinsFilter}
          onOpenSort={() => setSortOpen(true)}
          onToggleUnder30={() => setFilters((f) => ({ ...f, under30MinsFilter: !f.under30MinsFilter }))}
        />
      );
    }
    if (row.type === "head") return <RestaurantHead restaurant={row.restaurant} divided={row.divided} />;
    if (row.type === "more") {
      return <FullMenuLink onPress={() => router.push(`/food/restaurants/${row.restaurant.slug}?under250=true`)} />;
    }
    return (
      <View style={styles.pair}>
        {row.items.map((item) => (
          <Under250DishCard
            key={item.id}
            item={item}
            restaurant={row.restaurant}
            quantity={quantities[item.id] || 0}
            disabled={isOutOfService}
            onOpen={onOpen}
            onStep={onStep}
          />
        ))}
        {row.items.length === 1 ? <View style={{ flex: 1 }} /> : null}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <FoodPageHeader path="/food/under-250" />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={renderRow}
        stickyHeaderIndices={[1]}
        extraData={quantities}
        refreshControl={<ScreenRefreshControl />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
        style={isOutOfService && { filter: [{ grayscale: 1 }], opacity: 0.75 }}
        contentContainerStyle={{ paddingBottom: NAV_CLEARANCE + insets.bottom }}
        ListFooterComponent={
          restaurants.loading ? (
            <Under250Skeleton />
          ) : visible.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Tag size={32} color="rgba(255,106,0,0.6)" />
              </View>
              <Text heading style={{ fontSize: 16, fontWeight: "800", marginBottom: 4, color: tw.gray900 }}>No dishes found</Text>
              <Text style={{ fontSize: 14, textAlign: "center", maxWidth: 320, color: tw.gray500 }}>
                {restaurants.list.length === 0
                  ? "No restaurants with dishes under ₹250 in your area."
                  : "No restaurants match your filters. Try clearing them."}
              </Text>
              {hasFilters ? (
                <Pressable onPress={() => setFilters(NO_FILTERS)} style={styles.clear}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}>Clear filters</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null
        }
      />
      <SortSheet
        visible={sortOpen}
        selected={selectedSort}
        onClose={() => setSortOpen(false)}
        onClearAll={() => setFilters(NO_FILTERS)}
        onApply={(id) => {
          setFilters((f) => ({ ...f, selectedSort: id }));
          setSortOpen(false);
        }}
      />
      {selected ? (
        <Under250DishSheet
          key={`${selected.item.id}-${dishOpen}`}
          visible={dishOpen}
          onClose={() => setDishOpen(false)}
          item={selected.item}
          restaurantName={selected.restaurant.name}
          quantity={quantities[selected.item.id] || 0}
          disabled={isOutOfService}
          bookmarked={isDishFavorite(selected.item.id, selected.restaurant.id)}
          onBookmark={() => toggleBookmark(selected)}
          onShare={() => shareDish(selected)}
          onAdd={(quantity, e) => {
            setDishOpen(false);
            setQuantity(selected.item, selected.restaurant, quantity, e);
          }}
        />
      ) : null}
      <AddToCartAnimation bottomOffset={96} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#fcfcff" },
  pair: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  empty: { alignItems: "center", paddingVertical: 64, paddingHorizontal: 24 },
  emptyIcon: { width: 64, height: 64, borderRadius: 16, marginBottom: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#fff7ed" },
  clear: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, backgroundColor: "#FF6A00" },
});

export default withScreenRefresh(Under250Screen);
