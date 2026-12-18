// Pieces shared by the grocery pages: cart button, page headers, category sidebar, store card,
// footer line and the product grid.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ChevronLeft, ChevronRight, Clock, MapPin, Package, Search, Star, Store } from "lucide-react-native";
import { FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useQuick } from "../../context/QuickContext";
import { BRAND, cartPath, formatHours, goBack, HEADER_COLORS, ORANGE, shopState } from "../../screens/quick/lib";
import { shadow, tw } from "../../theme/tokens";
import { ScreenRefreshControl } from "../shell/ScreenRefresh";
import { useFloatingBottom } from "../shell/floating";
import { AppImage, Screen, Text } from "../ui";
import ProductCard from "./ProductCard";

const STORE_IMAGE = "https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=300&q=80";

/** Round black "VIEW CART" button, shown once something is in the cart. */
export function MiniCart() {
  const { count } = useQuick();
  const bottom = useFloatingBottom(90);
  if (!count) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`View cart, ${count} items`} onPress={() => router.push(cartPath)} style={[styles.miniCart, { bottom }]}>
      <View style={{ marginBottom: 2 }}>
        <Svg width={32} height={32} viewBox="0 0 24 24" fill="white">
          <Path d="M6 10 L18 10 L19 22 C19 23 18 24 17 24 L7 24 C6 24 5 23 5 22 L6 10 Z" />
          <Path d="M9 10 C9 10 9 4 12 4 C15 4 15 10 15 10" fill="none" stroke="white" strokeWidth={2.5} strokeLinecap="round" />
        </Svg>
        <View style={styles.miniBadge}><Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "800", color: "#000000" }}>{count}</Text></View>
      </View>
      <Text style={styles.miniText}>VIEW</Text>
      <Text style={styles.miniText}>CART</Text>
    </Pressable>
  );
}

export function FooterMessage() {
  return (
    <View style={{ paddingHorizontal: 24, paddingBottom: 112, paddingTop: 32 }}>
      <Text heading style={{ fontSize: 38, lineHeight: 42, fontWeight: "800", letterSpacing: -0.9, color: tw.slate300 }}>India&apos;s last{"\n"}minute app ❤️</Text>
      <View style={{ height: 1, backgroundColor: tw.slate200, marginTop: 24, marginBottom: 16 }} />
      <Text heading={false} style={{ fontSize: 24, lineHeight: 32, fontWeight: "800", letterSpacing: -1.2, color: tw.slate300 }}>App</Text>
    </View>
  );
}

export function RoundButton({ icon: Icon, label, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={styles.round}>
      <Icon size={label === "Search" ? 18 : 20} strokeWidth={2.4} color="#ffffff" />
    </Pressable>
  );
}

/** Orange banner with rounded bottom corners (Categories, Nearby Sellers). */
export function BannerHeader({ children }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={HEADER_COLORS} locations={[0, 0.55, 1]} style={[styles.banner, { paddingTop: 20 + insets.top }]}>
      <View style={styles.bubble} />
      {children}
    </LinearGradient>
  );
}

/** Category rail on the left, products on the right (category and store pages). */
export function SidebarCatalog({ header, categories, selected, onSelect, products, loading, notice, emptyText }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = (width - 78 - 20 - 8) / 2;
  const title = categories.find((c) => c.id === selected)?.name || "All";
  return (
    <Screen edges={[]} background="#F7F8FA" statusBarStyle="light">
      {header}
      <View style={{ flex: 1, flexDirection: "row" }}>
        <ScrollView showsVerticalScrollIndicator={false} style={styles.sidebar} contentContainerStyle={{ paddingBottom: 96 + insets.bottom }}>
          {categories.map((cat) => {
            const on = cat.id === selected;
            return (
              <Pressable key={cat.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onSelect(cat.id)} style={[styles.sideItem, on && { backgroundColor: "#FFF4EC" }]}>
                {on ? <View style={styles.sideBar} /> : null}
                <View style={[styles.sideIcon, on ? styles.sideIconOn : { opacity: 0.8 }]}>
                  <AppImage src={cat.icon} width={44} contentFit="contain" placeholderType="none" style={{ width: 32, height: 32 }} />
                </View>
                <Text numberOfLines={2} style={[styles.sideText, on && { fontWeight: "600", color: ORANGE }]}>{cat.name}</Text>
                {cat.count == null ? null : <Text style={{ fontSize: 9.5, lineHeight: 14, color: tw.slate400 }}>{cat.count}</Text>}
              </Pressable>
            );
          })}
        </ScrollView>
        <FlatList
          key={selected}
          data={products}
          numColumns={2}
          keyExtractor={(p) => p.id}
          refreshControl={<ScreenRefreshControl />}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={{ padding: 10, gap: 8, paddingBottom: 110 + insets.bottom }}
          renderItem={({ item }) => <ProductCard product={item} width={cardWidth} />}
          ListHeaderComponent={
            <View>
              <View style={[styles.row, { justifyContent: "space-between", paddingHorizontal: 2, marginBottom: notice ? 10 : 2 }]}>
                <Text heading numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.slate800 }}>{title}</Text>
                <Text style={{ fontSize: 11, color: tw.slate400 }}>{products.length} items</Text>
              </View>
              {notice ? (
                <View style={styles.notice}>
                  <View style={styles.noticeTag}><Text style={{ fontSize: 10, lineHeight: 14, fontWeight: "800", color: "#ffffff" }}>SHOP OFF</Text></View>
                  <Text style={{ fontSize: 12, lineHeight: 17, fontWeight: "600", color: tw.slate700 }}>{notice}</Text>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={<Text style={styles.empty}>{loading ? "Loading..." : emptyText}</Text>}
        />
      </View>
      <MiniCart />
    </Screen>
  );
}

export function CategoryHeader({ title }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.categoryHeader, { paddingTop: insets.top, height: 56 + insets.top }]}>
      <RoundButton icon={ChevronLeft} label="Go back" onPress={goBack} />
      <View style={{ flex: 1 }}>
        <Text style={styles.kicker}>QUICK CATEGORY</Text>
        <Text heading numberOfLines={1} style={{ fontSize: 16, lineHeight: 20, fontWeight: "600", color: "#ffffff" }}>{title}</Text>
      </View>
      <RoundButton icon={Search} label="Search" onPress={() => router.push("/quick/search")} />
    </View>
  );
}

export function StoreHeader({ store, shop }) {
  const insets = useSafeAreaInsets();
  const rating = Number(store?.rating) || 0;
  const address = store?.address || store?.location?.formattedAddress || "";
  const closed = store && !shop.isOpen;
  return (
    <LinearGradient colors={HEADER_COLORS.slice(0, 2)} style={{ paddingHorizontal: 12, paddingTop: 10 + insets.top, paddingBottom: 12 }}>
      <View style={[styles.row, { justifyContent: "space-between" }]}>
        <RoundButton icon={ChevronLeft} label="Go back" onPress={goBack} />
        <Text style={styles.kicker}>SELLER STORE</Text>
        <RoundButton icon={Search} label="Search" onPress={() => router.push("/quick/search")} />
      </View>
      <View style={[styles.row, { gap: 12, marginTop: 8 }]}>
        <View style={styles.storeLogo}>
          <AppImage src={store?.shopImage || store?.image || STORE_IMAGE} width={48} placeholderType="shop" style={{ width: 44, height: 44, borderRadius: 10, overflow: "hidden" }} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={[styles.row, { gap: 6 }]}>
            <Text heading numberOfLines={1} style={{ flexShrink: 1, fontSize: 16, lineHeight: 20, fontWeight: "600", color: "#ffffff" }}>{store?.shopName || store?.name || "Store"}</Text>
            {store ? (
              <View style={[styles.openTag, closed && { backgroundColor: tw.slate800 }]}>
                <Text style={{ fontSize: 9, lineHeight: 13, fontWeight: "800", color: closed ? "#ffffff" : "#0c831f" }}>{closed ? "CLOSED" : "OPEN"}</Text>
              </View>
            ) : null}
          </View>
          <View style={[styles.row, { gap: 8, marginTop: 2 }]}>
            {rating > 0 ? <View style={[styles.row, { gap: 2 }]}><Star size={11} color="#ffffff" fill="#ffffff" /><Text style={styles.storeMeta}>{rating.toFixed(1)}</Text></View> : null}
            {shop.hours ? <Text style={styles.storeMeta}>{formatHours(shop.hours)}</Text> : null}
            {address ? <Text numberOfLines={1} style={[styles.storeMeta, { flex: 1 }]}>· {address}</Text> : null}
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

export function StoreCard({ shop, onPress }) {
  const { isOpen, hours } = shopState(shop);
  const image = shop.image || shop.shopImage || shop.shopInfo?.shopImage;
  const address = shop.address || shop.location?.address;
  const count = shop.productCount == null ? null : Number(shop.productCount);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.store, !isOpen && { backgroundColor: tw.slate50 }]}>
      <View style={{ height: 144, backgroundColor: tw.slate100 }}>
        {image ? (
          <AppImage src={image} width={380} placeholderType="shop" style={StyleSheet.absoluteFill} />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#fff7ed" }}><Store size={40} color="rgba(255,106,0,0.4)" /></View>
        )}
        <View style={[styles.storeTag, { left: 12 }, isOpen ? { borderWidth: 1, borderColor: "rgba(255,106,0,0.2)" } : { backgroundColor: "rgba(29,41,61,0.8)" }]}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isOpen ? BRAND : tw.slate300 }} />
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, color: isOpen ? BRAND : "#ffffff" }}>{isOpen ? "OPEN NOW" : "CLOSED"}</Text>
        </View>
        {count != null ? (
          <View style={[styles.storeTag, { right: 12 }]}>
            <Package size={12} color={BRAND} />
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", color: tw.slate700 }}>{count} {count === 1 ? "item" : "items"}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 14, gap: 10, opacity: isOpen ? 1 : 0.8 }}>
        <View>
          <Text heading numberOfLines={1} style={{ fontSize: 15, lineHeight: 19, fontWeight: "800", color: tw.slate900 }}>{shop.shopName || shop.name || "Store"}</Text>
          <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "600", color: tw.slate500 }}>{shop.isAdminHub ? "Admin Hub" : shop.businessType || "Local store"}</Text>
          {address ? (
            <View style={[styles.row, { gap: 4, marginTop: 4, alignItems: "flex-start" }]}>
              <MapPin size={14} color={tw.slate400} />
              <Text numberOfLines={2} style={{ flex: 1, fontSize: 11, lineHeight: 16, fontWeight: "500", color: tw.slate500 }}>{address}</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.row, { gap: 12 }]}>
          <View style={[styles.row, { gap: 4 }]}>
            <Star size={14} color="#ffb900" fill="#ffb900" />
            <Text style={styles.storeInfo}>{Number(shop.rating || 0).toFixed(1)}{shop.totalRatings ? ` (${shop.totalRatings})` : ""}</Text>
          </View>
          <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: tw.slate300 }} />
          <View style={[styles.row, { gap: 4, flex: 1 }]}>
            <Clock size={14} color={tw.slate400} />
            <Text numberOfLines={1} style={styles.storeInfo}>{hours ? formatHours(hours) : "24/7"}</Text>
          </View>
        </View>
        <View style={[styles.row, { justifyContent: "space-between", paddingTop: 4, borderTopWidth: 1, borderTopColor: tw.slate100 }]}>
          <Text style={{ fontSize: 11, fontWeight: "500", color: tw.slate400 }}>
            {count != null ? `${count} product${count === 1 ? "" : "s"}` : isOpen ? "Ready for orders" : "Browse only"}
          </Text>
          <View style={[styles.row, { gap: 4 }]}>
            <Text style={{ fontSize: 12, fontWeight: "800", color: isOpen ? BRAND : tw.slate400 }}>{isOpen ? "Shop now" : "View"}</Text>
            <ChevronRight size={16} color={isOpen ? BRAND : tw.slate400} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  miniCart: {
    position: "absolute", right: 16, width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center",
    backgroundColor: "#000000", borderWidth: 2, borderColor: "rgba(255,255,255,0.1)", boxShadow: "0px 15px 45px rgba(0,0,0,0.5)",
  },
  miniBadge: {
    position: "absolute", top: -4, right: -10, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: "#000000",
    backgroundColor: "#FFC107", alignItems: "center", justifyContent: "center",
  },
  miniText: { fontSize: 10, lineHeight: 11, fontWeight: "500", letterSpacing: 0.25, color: "#ffffff" },
  round: { width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  banner: { paddingHorizontal: 16, paddingBottom: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: "hidden" },
  bubble: { position: "absolute", right: -32, top: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: "rgba(255,255,255,0.1)" },
  sidebar: { width: 78, flexGrow: 0, backgroundColor: "#ffffff", borderRightWidth: 1, borderRightColor: tw.gray100 },
  sideItem: { alignItems: "center", gap: 4, paddingHorizontal: 4, paddingVertical: 10 },
  sideBar: { position: "absolute", right: 0, top: 8, bottom: 8, width: 3, borderTopLeftRadius: 3, borderBottomLeftRadius: 3, backgroundColor: ORANGE },
  sideIcon: { width: 44, height: 44, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "#F4F5F7" },
  sideIconOn: { backgroundColor: "#ffffff", boxShadow: "0px 4px 10px rgba(254,85,2,0.18)" },
  sideText: { width: "100%", textAlign: "center", fontSize: 10.5, lineHeight: 13, color: tw.slate600 },
  notice: { marginBottom: 4, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: tw.slate300, backgroundColor: tw.slate100, gap: 4 },
  noticeTag: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: tw.slate800 },
  empty: { paddingVertical: 80, textAlign: "center", fontSize: 13, color: tw.gray400 },
  categoryHeader: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, backgroundColor: ORANGE, zIndex: 10, boxShadow: "0px 6px 18px rgba(15,23,42,0.10)" },
  kicker: { fontSize: 10, lineHeight: 15, fontWeight: "500", letterSpacing: 1.4, color: "rgba(255,255,255,0.8)" },
  storeLogo: { width: 48, height: 48, padding: 2, borderRadius: 14, backgroundColor: "#ffffff" },
  openTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: "#ffffff" },
  storeMeta: { fontSize: 11, lineHeight: 15, color: "rgba(255,255,255,0.9)" },
  store: { borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", ...shadow.sm },
  storeTag: { position: "absolute", top: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.95)" },
  storeInfo: { fontSize: 11, lineHeight: 15, fontWeight: "600", color: tw.slate600 },
});
