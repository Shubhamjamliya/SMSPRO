// Port of Frontend/src/modules/Food/pages/user/CategoryPage.jsx (/food/category/:slug).
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMenuByRestaurantId, getPublicCategories, getRestaurants } from "../../api";
import {
  CategoryCard,
  CategoryChips,
  CategoryFilterSheet,
  CategoryRail,
  CategorySearchRow,
  DishTile,
} from "../../components/browse/CategoryParts";
import { RestaurantGridSkeleton } from "../../components/restaurant/Skeletons";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { Button, Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import { goTo } from "../../navigation/back";
import { KEYS, store } from "../../storage";
import { tw } from "../../theme/tokens";
import { categoryRows, filterAndSort, toCategoryRestaurant } from "./categoryLib";
import { getMenuFromResponse } from "./lib";

const ALL = { slug: "all", name: "All", image: "" };
const BATCH = 4;
const slugOf = (c) => String(c.slug || c.name || "").toLowerCase().trim().replace(/\s+/g, "-");

function useCategories(zoneId) {
  const [state, setState] = useState({ list: [ALL], loading: true });
  useEffect(() => {
    let active = true;
    getPublicCategories(zoneId)
      .then((res) =>
        (Array.isArray(res?.categories) ? res.categories : [])
          .filter((c) => c?.name)
          .map((c) => ({ slug: slugOf(c), name: c.name, image: c.image || c.imageUrl || "" })),
      )
      .catch(() => [])
      .then((list) => active && setState({ list: [ALL, ...list], loading: false }));
    return () => {
      active = false;
    };
  }, [zoneId]);
  return state;
}

/** Every restaurant at once, then their menus a few at a time. */
function useRestaurantsWithMenus() {
  const [state, setState] = useState({ list: [], loading: true, loadingMenus: true });
  useEffect(() => {
    let active = true;
    (async () => {
      let list = [];
      try {
        const res = await getRestaurants({});
        list = (res?.data?.restaurants || []).map(toCategoryRestaurant).filter((r) => r.name && r.id);
      } catch {
        // Shown as "No restaurants found".
      }
      if (!active) return;
      setState({ list, loading: false, loadingMenus: list.length > 0 });
      for (let start = 0; start < list.length; start += BATCH) {
        const menus = await Promise.all(
          list.slice(start, start + BATCH).map((r) => getMenuByRestaurantId(r.id).then(getMenuFromResponse).catch(() => null)),
        );
        if (!active) return;
        list = list.map((r, i) => (i >= start && i < start + BATCH ? { ...r, menu: menus[i - start] } : r));
        setState({ list, loading: false, loadingMenus: start + BATCH < list.length });
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  return state;
}

const NONE = { sortBy: null, activeFilters: [] };

/** Filters are remembered per category. */
function useCategoryFilters(slug) {
  const [byCategory, setByCategory] = useState({});
  const loaded = useRef(false);
  useEffect(() => {
    store.get(KEYS.categoryFilters, {}).then((saved) => {
      loaded.current = true;
      if (saved && typeof saved === "object") setByCategory((now) => ({ ...saved, ...now }));
    });
  }, []);
  useEffect(() => {
    if (loaded.current) store.set(KEYS.categoryFilters, byCategory);
  }, [byCategory]);
  const current = { ...NONE, ...byCategory[slug] };
  return [current, (change) => setByCategory((all) => ({ ...all, [slug]: { ...NONE, ...all[slug], ...change } }))];
}

function CategoryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams();
  const { vegMode } = useProfile();
  const { zoneId, isOutOfService } = useAppLocation();
  const [slug, setSlug] = useState(String(params.category || "all").toLowerCase());
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [saved, setSaved] = useState(() => new Set()); // not stored, as on the web
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, changeFilters] = useCategoryFilters(slug);
  const categories = useCategories(zoneId);
  const { list: restaurants, loading, loadingMenus } = useRestaurantsWithMenus();

  const isCategory = slug !== "all";
  const matching = useMemo(() => categoryRows(restaurants, slug, vegMode), [restaurants, slug, vegMode]);
  const rows = filterAndSort(matching, { filters: filters.activeFilters, query: deferredQuery, sortBy: filters.sortBy });
  const waiting = loading || (isCategory && loadingMenus && rows.length === 0);

  const toggleFilter = (id) =>
    changeFilters({
      activeFilters: filters.activeFilters.includes(id) ? filters.activeFilters.filter((f) => f !== id) : [...filters.activeFilters, id],
    });
  const onOpen = useCallback((row) => router.push({ pathname: "/food/restaurants/[slug]", params: { slug: row.slug } }), []);
  const onToggleSaved = useCallback(
    (id) =>
      setSaved((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );

  const tile = Math.floor((width - 32 - 24) / 3);
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <CategorySearchRow onBack={() => goTo("/food")} value={query} onChangeText={setQuery} />
        <CategoryRail categories={categories.list} loading={categories.loading} selected={slug} onSelect={setSlug} />
        <CategoryChips filters={filters.activeFilters} onToggle={toggleFilter} onOpenFilters={() => setFilterOpen(true)} />
      </View>
      <FlatList
        data={waiting ? [] : rows}
        keyExtractor={(row) => row.id}
        extraData={saved}
        refreshControl={<ScreenRefreshControl />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={4}
        windowSize={7}
        style={isOutOfService && { filter: [{ grayscale: 1 }], opacity: 0.75 }}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 16 }}>
            {isCategory && !waiting && rows.length > 0 ? (
              <>
                <Text heading style={styles.title}>RECOMMENDED FOR YOU</Text>
                <View style={styles.tiles}>
                  {rows.map((row) => (
                    <DishTile key={row.id} row={row} width={tile} onOpen={onOpen} />
                  ))}
                </View>
              </>
            ) : null}
            <Text heading style={styles.title}>ALL RESTAURANTS</Text>
          </View>
        }
        ListEmptyComponent={
          waiting ? (
            <View style={{ paddingHorizontal: 16 }}>
              <RestaurantGridSkeleton count={4} compact />
            </View>
          ) : (
            <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 16 }}>
              <Text style={{ fontSize: 14, textAlign: "center", color: tw.gray500 }}>
                {query ? `No restaurants found for "${query}"` : "No restaurants found with selected filters"}
              </Text>
              <Button
                variant="outline"
                title="Clear all filters"
                style={{ marginTop: 16 }}
                onPress={() => {
                  changeFilters(NONE);
                  setQuery("");
                }}
              />
            </View>
          )
        }
        renderItem={({ item }) => <CategoryCard row={item} saved={saved.has(item.id)} onOpen={onOpen} onToggleSaved={onToggleSaved} />}
      />
      <CategoryFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters.activeFilters}
        onToggle={toggleFilter}
        sortBy={filters.sortBy}
        onSort={(sortBy) => changeFilters({ sortBy })}
        onClear={() => changeFilters(NONE)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#ffffff" },
  header: { zIndex: 1, backgroundColor: "#ffffff", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  title: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 1.2, marginBottom: 16, color: tw.gray400 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 16 },
});

export default withScreenRefresh(CategoryScreen);
