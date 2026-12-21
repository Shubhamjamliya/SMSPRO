// Grocery categories, category, sellers and store pages (web CategoriesPage, CategoryProductsPage,
// NearbySellersPage, StoreProductsPage).
import { router, useLocalSearchParams } from "expo-router";
import {
  Baby, BookOpen, Carrot, ChevronLeft, ChevronRight, CookingPot, Croissant, Dumbbell, HeartPulse, LayoutGrid, MapPin, Mic, Monitor,
  PawPrint, Search, Shirt, ShoppingCart, Sparkles, Store,
} from "lucide-react-native";
import { memo, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import quick from "../../api/quick";
import { useLoad } from "../../components/kit";
import { BannerHeader, CategoryHeader, RoundButton, SidebarCatalog, StoreCard, StoreHeader } from "../../components/quick/QuickParts";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Screen, Skeleton, Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { tw } from "../../theme/tokens";
import { ALL_ICON, CATEGORY_ICON, categoryPath, flattenTree, formatHours, goBack, idOf, ORANGE, productsOf, withoutMrp, shopState } from "./lib";
import { currentZoneId } from "./useQuickHome";

// Section colours repeat: background, icon, image circle.
const THEMES = [
  ["#FFF4EC", "#FE5502", "#FFE4D1"], ["#EDF5FF", "#1D7CF2", "#DCEBFF"], ["#FFF0F3", "#EF3B5B", "#FFDDE4"],
  ["#EEF9F1", "#16A34A", "#D6F2DF"], ["#F4F0FF", "#7C3AED", "#E6DDFF"], ["#FFF9E8", "#E8A10C", "#FFEDBA"],
];
const META = [
  [["bakery", "bread", "cake"], Croissant, "Freshly Baked, Everyday"],
  [["electronic", "gadget", "mobile"], Monitor, "Latest Gadgets & Accessories"],
  [["fashion", "cloth", "apparel"], Shirt, "Trendy Styles for Everyone"],
  [["vegetable", "fruit"], Carrot, "Farm Fresh, Daily"],
  [["grocery", "grocer", "essential"], ShoppingCart, "Daily Essentials at Best Prices"],
  [["home", "kitchen"], CookingPot, "Everything for Your Home"],
  [["beauty", "cosmetic", "personal"], Sparkles, "Look Good, Feel Good"],
  [["baby", "kid"], Baby, "Care for Your Little Ones"],
  [["pet"], PawPrint, "Everything Your Pet Needs"],
  [["sport", "fitness"], Dumbbell, "Gear Up & Get Moving"],
  [["book", "stationer", "office"], BookOpen, "Read, Write & Work"],
  [["health", "pharma", "medic"], HeartPulse, "Health & Wellness"],
];
const metaOf = (title, count) => {
  const name = String(title || "").toLowerCase();
  const hit = META.find(([words]) => words.some((word) => name.includes(word)));
  return hit ? { Icon: hit[1], tagline: hit[2] } : { Icon: LayoutGrid, tagline: `Explore ${count} categories` };
};
const treeOf = (res) => [res?.results, res?.result].find(Array.isArray) || [];

const CategoryGroup = memo(function CategoryGroup({ group, index, tileWidth }) {
  const [bg, accent, circle] = THEMES[index % THEMES.length];
  const { Icon, tagline } = metaOf(group.name, group.children.length);
  return (
    <View style={[styles.group, { backgroundColor: bg }]}>
      <View style={styles.groupHead}>
        <View style={[styles.groupIcon, { backgroundColor: accent }]}><Icon size={22} strokeWidth={2.2} color="#ffffff" /></View>
        <View style={{ flex: 1 }}>
          <Text heading numberOfLines={1} style={{ fontSize: 17, lineHeight: 21, fontWeight: "700", letterSpacing: 0.4, color: tw.slate900 }}>{String(group.name).toUpperCase()}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, color: tw.slate500 }}>{tagline}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`See all ${group.name}`} onPress={() => router.push(categoryPath(group._id))} style={styles.groupAll}>
          <Text style={{ fontSize: 12.5, lineHeight: 18, fontWeight: "500", color: accent }}>See all</Text>
          <ChevronRight size={15} strokeWidth={2.4} color={accent} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {group.children.map((cat) => (
          <Pressable key={cat._id} accessibilityRole="button" onPress={() => router.push(categoryPath(cat._id))} style={[styles.tile, { width: tileWidth }]}>
            <View style={{ width: tileWidth - 8, height: tileWidth - 8, borderRadius: tileWidth, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: circle }}>
              <AppImage src={cat.image || CATEGORY_ICON} width={64} contentFit="contain" placeholderType="none" style={{ width: "86%", height: "86%", backgroundColor: "transparent", mixBlendMode: "multiply" }} />
            </View>
            <Text numberOfLines={2} style={styles.tileText}>{cat.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
});

function CategoriesHeader() {
  return (
    <BannerHeader>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <View>
          <Text heading style={{ fontSize: 24, lineHeight: 26, fontWeight: "700", letterSpacing: 0.6, color: "#ffffff" }}>MY CATEGORY</Text>
          <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 19, color: "rgba(255,255,255,0.9)" }}>Shop Everything You Need</Text>
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 96, height: 64, marginTop: -8, marginRight: -4 }}>
          <Text style={{ position: "absolute", bottom: -6, right: 8, fontSize: 50, lineHeight: 62 }}>🧺</Text>
          <Text style={{ position: "absolute", right: 48, top: 0, fontSize: 22, lineHeight: 27 }}>🥦</Text>
          <Text style={{ position: "absolute", right: 24, top: -4, fontSize: 22, lineHeight: 27 }}>🥖</Text>
          <Text style={{ position: "absolute", right: 0, top: 8, fontSize: 20, lineHeight: 25 }}>🥛</Text>
        </View>
      </View>
      <Pressable accessibilityRole="search" accessibilityLabel="Search products" onPress={() => router.push("/quick/search")} style={styles.search}>
        <Search size={20} strokeWidth={2.4} color={ORANGE} />
        <Text numberOfLines={1} style={{ flex: 1, paddingLeft: 12, fontSize: 14, color: tw.slate400 }}>Search for bread, milk, eggs...</Text>
        <View style={styles.searchMic}><Mic size={17} strokeWidth={2.4} color={ORANGE} /></View>
      </Pressable>
    </BannerHeader>
  );
}

function CategoriesScreen() {
  const { width } = useWindowDimensions();
  const { data, loading } = useLoad(async () =>
    treeOf(await quick.getCategories({ tree: true }))
      .filter((c) => c.children?.length && String(c.name || "").trim().toLowerCase() !== "all"),
  );
  const tileWidth = Math.floor((width - 24 - 20 - 24) / 5);
  return (
    <Screen edges={[]} background="#F7F8FA" statusBarStyle="light">
      <FlatList
        data={data || []}
        keyExtractor={(g) => g._id}
        initialNumToRender={3}
        refreshControl={<ScreenRefreshControl />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: NAV_CLEARANCE }}
        ListHeaderComponent={<CategoriesHeader />}
        ListHeaderComponentStyle={{ marginBottom: 16 }}
        ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
        renderItem={({ item, index }) => <CategoryGroup group={item} index={index} tileWidth={tileWidth} />}
        ListEmptyComponent={loading ? <ActivityIndicator size="large" color={ORANGE} style={{ marginTop: 96 }} /> : null}
      />
    </Screen>
  );
}
export const QuickCategoriesScreen = withScreenRefresh(CategoriesScreen);

// Same rule as the web: the zone found by the home page, else the chosen point; never the whole catalogue.
function useZoneScope() {
  const { location } = useAppLocation();
  const zoneId = currentZoneId();
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng) && Boolean(lat || lng);
  return { params: zoneId ? { zoneId } : {}, point: hasPoint ? { lat, lng } : {}, ok: Boolean(zoneId || hasPoint), key: `${zoneId}|${lat}|${lng}` };
}

function CategoryScreen() {
  const { id } = useLocalSearchParams();
  const scope = useZoneScope();
  const [chosen, setChosen] = useState(null);
  const { data, loading } = useLoad(async () => {
    const all = flattenTree(treeOf(await quick.getCategories({ tree: true })));
    const category = all[id];
    let header = category;
    while (header && header.type !== "header" && all[idOf(header.parentId)]) header = all[idOf(header.parentId)];
    if (header?.type !== "header") header = null;
    const products = scope.ok
      ? productsOf(await quick.getProducts({ ...scope.params, limit: 100, ...(header ? { headerId: header._id } : { categoryId: id }) }, scope.point)).map(withoutMrp)
      : [];
    return { category, header, products };
  }, [id, scope.key]);

  const categories = useMemo(
    () => [{ id: "all", name: "All", icon: ALL_ICON }, ...(data?.header?.children || []).map((c) => ({ id: c._id, name: c.name, icon: c.image || CATEGORY_ICON }))],
    [data],
  );
  const selected = chosen || (data?.category && data.category.type !== "header" ? String(id) : "all");
  const products = useMemo(
    () => (data?.products || []).filter((p) => selected === "all" || idOf(p.categoryId) === selected || idOf(p.subcategoryId) === selected),
    [data, selected],
  );
  const closed = products.map(shopState).find((s) => !s.isOpen);
  return (
    <SidebarCatalog
      header={<CategoryHeader title={data?.category?.name || data?.header?.name || "Products"} />}
      categories={categories}
      selected={selected}
      onSelect={setChosen}
      products={products}
      loading={loading}
      notice={closed && products.length ? `Products are visible, but ordering is paused until the shop is open${closed.hours ? ` (${formatHours(closed.hours)})` : ""}.` : ""}
      emptyText="No products found in this category"
    />
  );
}
export const QuickCategoryScreen = withScreenRefresh(CategoryScreen);

function StoreScreen() {
  const { id, categoryId } = useLocalSearchParams();
  const scope = useZoneScope();
  const [chosen, setChosen] = useState(categoryId || "all");
  const { data, loading } = useLoad(async () => {
    const [store, products, tree] = await Promise.all([
      quick.getStore(id),
      quick.getProducts({ ...scope.params, sellerId: id, limit: 100 }, scope.point),
      quick.getCategories({ tree: true }).catch(() => null),
    ]);
    const all = flattenTree(treeOf(tree));
    // Old products point at a header; their main category is then the subcategory.
    const mainOf = (p) => {
      const cat = idOf(p.categoryId);
      return all[cat]?.type === "header" && p.subcategoryId ? idOf(p.subcategoryId) : cat || idOf(p.subcategoryId);
    };
    return { store: store?.result, all, products: productsOf(products).map((p) => ({ ...p, mainCategory: mainOf(p) })) };
  }, [id, scope.key]);

  const categories = useMemo(() => {
    const counts = new Map();
    (data?.products || []).forEach((p) => p.mainCategory && counts.set(p.mainCategory, (counts.get(p.mainCategory) || 0) + 1));
    const list = [...counts].map(([cid, count]) => ({ id: cid, count, name: data.all[cid]?.name || "Other", icon: data.all[cid]?.image || CATEGORY_ICON, order: data.all[cid]?.order ?? Infinity }));
    return [{ id: "all", name: "All", icon: ALL_ICON, count: data?.products.length || 0 }, ...list.sort((a, b) => a.order - b.order)];
  }, [data]);
  const selected = categories.some((c) => c.id === chosen) ? chosen : "all";
  const products = useMemo(() => (data?.products || []).filter((p) => selected === "all" || p.mainCategory === selected), [data, selected]);
  const shop = shopState(data?.store);
  return (
    <SidebarCatalog
      header={<StoreHeader store={data?.store} shop={shop} />}
      categories={categories}
      selected={selected}
      onSelect={setChosen}
      products={products}
      loading={loading}
      notice={data?.store && !shop.isOpen ? `You can browse products, but ordering resumes during open hours${shop.hours ? ` (${formatHours(shop.hours)})` : ""}.` : ""}
      emptyText="No products found in this store"
    />
  );
}
export const QuickStoreScreen = withScreenRefresh(StoreScreen);

const PAGE_SIZE = 12;
function SellersScreen() {
  const { location, loading: locating } = useAppLocation();
  const scope = useZoneScope();
  const [more, setMore] = useState(false);
  const fetchPage = async (page) => {
    const result = (await quick.getStores({ ...scope.params, page, limit: PAGE_SIZE }, scope.point))?.result || {};
    return { shops: result.shops || [], pagination: result.pagination, zoneName: result.zoneName, hasZone: Boolean(result.zoneId || result.zoneType) };
  };
  const { data, setData, loading } = useLoad(async () => (scope.ok ? fetchPage(1) : { shops: [], hasZone: false }), [scope.key]);
  const loadMore = async () => {
    if (more) return;
    setMore(true);
    const next = await fetchPage(Number(data.pagination.page || 1) + 1).catch(() => null);
    if (next) {
      const seen = new Set(data.shops.map(idOf));
      setData({ ...next, shops: [...data.shops, ...next.shops.filter((s) => !seen.has(idOf(s)))] });
    }
    setMore(false);
  };
  const shops = data?.shops || [];
  const total = data?.pagination?.total ?? shops.length;
  const subtitle = locating
    ? "Detecting location..."
    : data?.zoneName
      ? `${total} store${total === 1 ? "" : "s"} delivering in ${data.zoneName}`
      : location?.name || "Stores delivering to you";
  return (
    <Screen edges={[]} background="#F7F8FA" statusBarStyle="light">
      <FlatList
        data={shops}
        keyExtractor={idOf}
        refreshControl={<ScreenRefreshControl />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: NAV_CLEARANCE }}
        ListHeaderComponent={
          <BannerHeader>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <RoundButton icon={ChevronLeft} label="Go back" onPress={goBack} />
              <View style={{ flex: 1 }}>
                <Text heading style={{ fontSize: 22, lineHeight: 24, fontWeight: "700", letterSpacing: 0.55, color: "#ffffff" }}>NEARBY SELLERS</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                  <MapPin size={13} strokeWidth={2.4} color="rgba(255,255,255,0.9)" />
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, lineHeight: 19, color: "rgba(255,255,255,0.9)" }}>{subtitle}</Text>
                </View>
              </View>
            </View>
          </BannerHeader>
        }
        ListHeaderComponentStyle={{ marginBottom: 16 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => <View style={{ paddingHorizontal: 12 }}><StoreCard shop={item} onPress={() => router.push(`/quick/store/${idOf(item)}`)} /></View>}
        ListEmptyComponent={
          loading || !data ? (
            <View style={{ paddingHorizontal: 12, gap: 12 }}>{[1, 2, 3].map((i) => <Skeleton key={i} style={{ height: 220, borderRadius: 24 }} />)}</View>
          ) : (
            <View style={styles.noSellers}>
              <Store size={36} color={tw.slate300} />
              <Text style={{ marginTop: 12, fontSize: 14, fontWeight: "600", color: tw.slate600 }}>{data.hasZone ? "No sellers near you yet" : "We don’t deliver to this location yet"}</Text>
              <Text style={{ marginTop: 4, fontSize: 12, color: tw.slate400 }}>{data.hasZone ? "Check back soon for new stores." : "Try changing your delivery location."}</Text>
            </View>
          )
        }
        ListFooterComponent={
          data?.pagination?.hasNext ? (
            <Pressable accessibilityRole="button" disabled={more} onPress={loadMore} style={[styles.more, more && { opacity: 0.6 }]}>
              <Text style={{ fontSize: 12, fontWeight: "800", letterSpacing: 0.6, color: ORANGE }}>{more ? "LOADING…" : "LOAD MORE SELLERS"}</Text>
            </Pressable>
          ) : null
        }
      />
    </Screen>
  );
}
export const QuickSellersScreen = withScreenRefresh(SellersScreen);

const styles = StyleSheet.create({
  group: { marginHorizontal: 12, borderRadius: 24, paddingHorizontal: 10, paddingVertical: 12 },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12, paddingHorizontal: 4 },
  groupIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 12px rgba(0,0,0,0.12)" },
  groupAll: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "#ffffff", boxShadow: "0px 3px 10px rgba(15,23,42,0.08)" },
  tile: { alignItems: "center", borderRadius: 24, backgroundColor: "#ffffff", paddingHorizontal: 4, paddingTop: 6, paddingBottom: 8, boxShadow: "0px 4px 12px rgba(15,23,42,0.06)" },
  tileText: { marginTop: 6, minHeight: 26, width: "100%", textAlign: "center", fontSize: 10.5, lineHeight: 13, fontWeight: "500", color: tw.slate800 },
  search: { marginTop: 16, height: 46, borderRadius: 23, paddingLeft: 16, paddingRight: 6, flexDirection: "row", alignItems: "center", backgroundColor: "#ffffff", boxShadow: "0px 6px 16px rgba(0,0,0,0.10)" },
  searchMic: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#FFEBDD", alignItems: "center", justifyContent: "center" },
  noSellers: { marginHorizontal: 12, alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingVertical: 56 },
  more: { alignSelf: "center", marginTop: 16, borderRadius: 14, borderWidth: 1, borderColor: "rgba(254,85,2,0.25)", backgroundColor: "#FFF3EB", paddingHorizontal: 20, paddingVertical: 10 },
});
