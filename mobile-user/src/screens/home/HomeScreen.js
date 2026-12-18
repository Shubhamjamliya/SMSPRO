// Port of Frontend/src/modules/Food/pages/user/Home.jsx (the Food tab; the other services have their
// own screens). As on the web, the header, search row and banner stay put while the list scrolls.
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FilterSheet from "../../components/home/FilterSheet";
import HeroBanner from "../../components/home/HeroBanner";
import { AllCategoriesModal, CategoryRail, ExploreMore, FeaturedHeading, FilterChips, SearchRow } from "../../components/home/HomeSections";
import RecommendedDishes from "../../components/home/RecommendedDishes";
import RestaurantCard from "../../components/home/RestaurantCard";
import { SwitchOffVegPopup, VegModePopup } from "../../components/home/VegModeDialogs";
import { getRestaurantAvailabilityStatus, resolveRestaurantSlug } from "../../components/restaurant-cards";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { OutOfZoneScreen } from "../../components/shell/LocationGuard";
import MiniCart from "../../components/shell/MiniCart";
import ModuleHeader from "../../components/shell/ModuleHeader";
import OrderTrackingCard from "../../components/shell/OrderTrackingCard";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { Skeleton } from "../../components/ui/primitives";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import { buildExploreItems, buildRecommended } from "./homeUtils";
import { useHeroBanners, useHomeCategories, useHomeRestaurants, useLandingConfig, useMenuCategories } from "./useHomeData";

function CardSkeletons() {
  return [0, 1, 2].map((i) => (
    <View key={i} style={styles.skeleton}>
      <Skeleton style={{ height: 192, borderRadius: 24 }} />
      <Skeleton style={{ height: 16, width: "55%", marginTop: 12 }} />
      <Skeleton style={{ height: 12, width: "35%", marginTop: 8 }} />
    </View>
  ));
}

function HomeScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { vegMode, setVegMode, setVegModeOption, vegModeOption, addFavorite, removeFavorite, isFavorite } = useProfile();
  const { location, loading: zoneLoading, zoneId, isOutOfService, isOutOfZone } = useAppLocation();

  const { realCategories, loadingRealCategories } = useHomeCategories({ zoneId, zoneLoading });
  const landing = useLandingConfig({ zoneId, zoneLoading });
  const { heroBannersData, loadingBanners } = useHeroBanners({ zoneId, zoneLoading });
  const { restaurantsData, loadingRestaurants, isLoadingFilterResults, applyFiltersAndRefetch } = useHomeRestaurants({ location, zoneId, zoneLoading });
  const { menuCategories } = useMenuCategories({ restaurantsData, realCategoriesCount: realCategories.length });

  const [popup, setPopup] = useState(null); // "veg" | "vegOff" | "categories" | "filters"
  const [activeFilters, setActiveFilters] = useState(() => new Set());
  const [sortBy, setSortBy] = useState(null);

  // Opening hours change while the page is open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!focused) return undefined;
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, [focused]);

  const onVegModeChange = useCallback((next) => setPopup(next ? "veg" : "vegOff"), []);

  const categories = useMemo(() => {
    const base = realCategories.length > 0 ? realCategories : menuCategories;
    return vegMode ? base.filter((c) => (c.foodTypeScope || "Both") !== "Non-Veg") : base;
  }, [realCategories, menuCategories, vegMode]);

  const matchesVegMode = useCallback(
    (r) => !vegMode || vegModeOption === "all" || r?.pureVegRestaurant === true,
    [vegMode, vegModeOption],
  );
  // Open restaurants first; within each group the list keeps its rating / chosen order.
  const restaurants = useMemo(() => {
    const list = restaurantsData.filter(matchesVegMode).map((r) => ({ r, open: getRestaurantAvailabilityStatus(r, now).isOpen }));
    if (!sortBy) list.sort((a, b) => (Number(b.r.rating) || 0) - (Number(a.r.rating) || 0));
    list.sort((a, b) => Number(b.open) - Number(a.open));
    return list.map((x) => x.r);
  }, [restaurantsData, matchesVegMode, now, sortBy]);

  const recommended = useMemo(
    () =>
      buildRecommended({
        zoneId,
        recommendedIds: landing.recommendedRestaurantIds,
        fromSettings: landing.recommendedRestaurantsFromSettings,
        restaurantsData,
        matchesVegMode,
      }),
    [zoneId, landing.recommendedRestaurantIds, landing.recommendedRestaurantsFromSettings, restaurantsData, matchesVegMode],
  );
  const exploreItems = useMemo(() => buildExploreItems(landing.landingExploreMore), [landing.landingExploreMore]);

  const toggled = (id) => {
    const next = new Set(activeFilters);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const onToggleChip = (id) => {
    const next = toggled(id);
    setActiveFilters(next);
    applyFiltersAndRefetch(next, sortBy, null);
  };
  const openFilters = useCallback(() => setPopup("filters"), []);
  const openCategories = useCallback(() => setPopup("categories"), []);
  const close = () => setPopup(null);

  const onToggleFavorite = useCallback(
    (restaurant, slug, favorite) => {
      if (favorite) removeFavorite(slug);
      else addFavorite({ ...restaurant, slug });
    },
    [addFavorite, removeFavorite],
  );

  const loading = loadingRestaurants || isLoadingFilterResults;

  if (!zoneLoading && isOutOfZone) {
    return (
      <View style={styles.root}>
        <OutOfZoneScreen />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {focused ? <StatusBar style="dark" /> : null}
      <ModuleHeader source="food" path="/food" accent={vegMode ? "#2e7d32" : "#FF6A00"} />
      <SearchRow vegMode={vegMode} onVegModeChange={onVegModeChange} />
      <View style={styles.banner}>
        <HeroBanner banners={heroBannersData} videoUrl={landing.headerVideoUrl} loading={loadingBanners} />
      </View>

      <FlatList
        data={loading ? [] : restaurants}
        keyExtractor={(r, i) => String(r.id || i)}
        refreshControl={<ScreenRefreshControl />}
        initialNumToRender={3}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: NAV_CLEARANCE + insets.bottom }}
        ListHeaderComponent={
          <>
            <CategoryRail categories={categories} loading={loadingRealCategories && categories.length === 0} onSeeAll={openCategories} />
            {recommended.length ? <RecommendedDishes restaurants={recommended} /> : null}
            <ExploreMore heading={landing.exploreMoreHeading} items={exploreItems} loading={landing.loadingLandingConfig} />
            <FilterChips active={activeFilters} onToggle={onToggleChip} onOpenFilters={openFilters} />
            <FeaturedHeading count={loading ? 0 : restaurants.length} />
            {loading ? <CardSkeletons /> : null}
          </>
        }
        renderItem={({ item, index }) => (
          <RestaurantCard
            restaurant={item}
            index={index}
            now={now}
            isOutOfService={isOutOfService}
            favorite={isFavorite(resolveRestaurantSlug(item, index))}
            onToggleFavorite={onToggleFavorite}
          />
        )}
      />

      <AllCategoriesModal visible={popup === "categories"} categories={categories} onClose={close} />
      <FilterSheet
        visible={popup === "filters"}
        onClose={close}
        activeFilters={activeFilters}
        sortBy={sortBy}
        hasSelection={activeFilters.size > 0 || Boolean(sortBy)}
        isLoading={isLoadingFilterResults}
        onToggleFilter={(id) => setActiveFilters(toggled(id))}
        onSetSortBy={setSortBy}
        onClearAll={() => {
          setActiveFilters(new Set());
          setSortBy(null);
        }}
        onApply={() => {
          close();
          applyFiltersAndRefetch(activeFilters, sortBy, null);
        }}
      />
      <VegModePopup
        visible={popup === "veg"}
        onClose={close}
        onSelect={(option) => {
          setVegModeOption(option);
          setVegMode(true);
          close();
        }}
      />
      <SwitchOffVegPopup
        visible={popup === "vegOff"}
        onKeep={close}
        onSwitchOff={() => {
          setVegMode(false);
          close();
        }}
      />
      <MiniCart />
      <OrderTrackingCard hasBottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#fff" },
  banner: { paddingHorizontal: 16, paddingBottom: 12 },
  skeleton: { marginHorizontal: 16, marginBottom: 20 },
});

export default withScreenRefresh(HomeScreen);
