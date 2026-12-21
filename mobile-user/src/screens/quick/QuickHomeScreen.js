// Grocery home (web quickCommerce/user/pages/Home.jsx + MainLocationHeader.jsx).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import {
  ArrowRight, Baby, Bell, Carrot, ChevronDown, ChevronRight, CookingPot, Croissant, CupSoda, Drumstick, Dumbbell, Gift, LayoutGrid,
  Luggage, MapPin, Mic, Milk, MonitorSmartphone, PawPrint, PencilRuler, Percent, Pill, Search, Shirt, ShoppingBasket, ShoppingCart,
  Smartphone, Sofa, Sparkles, Watch,
} from "lucide-react-native";
import { memo, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProductCard from "../../components/quick/ProductCard";
import { FooterMessage, MiniCart } from "../../components/quick/QuickParts";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, resolveMediaUrl, Screen, Skeleton, Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { useQuick } from "../../context/QuickContext";
import { shadow, tw } from "../../theme/tokens";
import { cartPath, categoryPath, ORANGE } from "./lib";
import useQuickHome, { clearQuickHomeCache } from "./useQuickHome";

const LOGO = require("../../../assets/images/quick/logo.webp");
const CARD_BANNER = require("../../../assets/images/quick/card-banner.webp");
const CARD_COLORS = ["#FFF4CC", "#E3F7DC", "#FFE6D6", "#DDF3FB", "#FDE2EC", "#EDE7FB"];
const PHRASES = ['"bread"', '"milk"', '"chocolate"', '"eggs"', '"chips"'];
// First match wins, so the more specific words come first.
const TAB_ICONS = [
  [["vegetable", "fruit"], Carrot], [["bakery", "bread", "cake"], Croissant], [["electronic", "gadget"], MonitorSmartphone],
  [["mobile", "phone"], Smartphone], [["fashion", "cloth", "apparel"], Shirt], [["grocery", "grocer", "atta", "rice", "dal"], ShoppingBasket],
  [["home", "household", "cleaning"], Sofa], [["kitchen", "appliance"], CookingPot], [["pharma", "medic", "health"], Pill],
  [["stationar", "stationer", "book", "office"], PencilRuler], [["beauty", "cosmetic", "personal care"], Sparkles], [["baby", "kid", "toy"], Baby],
  [["pet"], PawPrint], [["sport", "fitness"], Dumbbell], [["dairy", "milk"], Milk], [["snack", "drink", "beverage"], CupSoda],
  [["meat", "fish", "chicken"], Drumstick], [["gift", "wedding"], Gift], [["luggage", "bag", "travel"], Luggage], [["watch", "jewel"], Watch],
];
const tabIcon = (tab) => {
  if (tab.id === "all") return LayoutGrid;
  const name = String(tab.name || "").toLowerCase();
  return TAB_ICONS.find(([words]) => words.some((word) => name.includes(word)))?.[1] || Sparkles;
};

// "Search "bread"" typed and deleted letter by letter.
function TypingText() {
  const [text, setText] = useState("");
  useEffect(() => {
    let phrase = 0;
    let length = 0;
    let deleting = false;
    let timer;
    const tick = () => {
      const full = PHRASES[phrase];
      length += deleting ? -1 : 1;
      setText(full.slice(0, length));
      let wait = deleting ? 50 : 100;
      if (!deleting && length === full.length) {
        deleting = true;
        wait = 2000;
      } else if (deleting && length === 0) {
        deleting = false;
        phrase = (phrase + 1) % PHRASES.length;
      }
      timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, 100);
    return () => clearTimeout(timer);
  }, []);
  return <Text numberOfLines={1} style={{ flex: 1, paddingLeft: 12, fontSize: 14, color: tw.slate400 }}>Search {text}</Text>;
}

function AddressRow() {
  const { location, loading } = useAppLocation();
  const { count } = useQuick();
  return (
    <LinearGradient colors={[ORANGE, "#FF6512"]} style={styles.address}>
      <View style={styles.logo}><Image source={LOGO} style={{ width: 32, height: 32, borderRadius: 8 }} contentFit="contain" /></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Change delivery location" onPress={() => router.push("/address-selector")} style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: "600", color: "#ffffff" }}>Delivery in 12-15 mins</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
          <MapPin size={12} strokeWidth={2.4} color="#ffffff" />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 11.5, lineHeight: 16, color: "rgba(255,255,255,0.9)" }}>
            {loading ? "Detecting location..." : [location?.city, location?.state].filter(Boolean).join(", ") || "Select Location"}
          </Text>
          <ChevronDown size={15} strokeWidth={2.4} color="#ffffff" />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} style={styles.bell}>
        <Bell size={21} strokeWidth={2.2} color="#ffffff" fill="#ffffff" />
        <View style={styles.bellDot} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Open cart" onPress={() => router.push(cartPath)} style={styles.cart}>
        <ShoppingCart size={18} strokeWidth={2.4} color={ORANGE} />
        {count > 0 ? <View style={styles.cartCount}><Text style={{ fontSize: 10, lineHeight: 13, fontWeight: "800", color: "#ffffff" }}>{count > 99 ? "99+" : count}</Text></View> : null}
      </Pressable>
    </LinearGradient>
  );
}

const SearchAndTabs = memo(function SearchAndTabs({ tabs, active, onSelect }) {
  return (
    <LinearGradient colors={["#FF6512", "#FF8A4A"]} style={{ paddingTop: 8 }}>
      <Pressable accessibilityRole="search" accessibilityLabel="Search products" onPress={() => router.push("/quick/search")} style={styles.search}>
        <Search size={19} strokeWidth={2.6} color={ORANGE} />
        <TypingText />
        <View style={styles.mic}><Mic size={16} strokeWidth={2.4} color="#ffffff" /></View>
      </Pressable>
      <View style={styles.tabs}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 4 }}>
          {tabs.map((tab) => {
            const on = tab.id === active;
            const Icon = tabIcon(tab);
            return (
              <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onSelect(tab)} style={{ width: 66, height: 94, alignItems: "center" }}>
                <View style={[styles.tabIcon, on && styles.tabIconOn]}><Icon size={24} strokeWidth={1.9} color={on ? "#ffffff" : ORANGE} /></View>
                <Text numberOfLines={2} style={{ marginTop: 4, width: "100%", textAlign: "center", fontSize: 11.5, lineHeight: 13, fontWeight: on ? "600" : "400", color: on ? tw.slate900 : tw.slate700 }}>
                  {tab.name}
                </Text>
                {on ? <View style={styles.tabLine} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </LinearGradient>
  );
});

function Banners({ banners }) {
  const width = useWindowDimensions().width - 24;
  const [ratio, setRatio] = useState(1200 / 519);
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);
  const count = banners.length;
  useEffect(() => {
    if (count < 2) return undefined;
    const timer = setInterval(() => {
      setIndex((now) => {
        const next = (now + 1) % count;
        listRef.current?.scrollTo({ x: next * width, animated: next !== 0 });
        return next;
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [count, width]);
  if (!count) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Browse categories" onPress={() => router.push("/quick/categories")} style={styles.banner}>
        <Image source={CARD_BANNER} style={{ width: "100%", height: 174 }} contentFit="cover" />
      </Pressable>
    );
  }
  return (
    <View style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
      <ScrollView
        ref={listRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ borderRadius: 20 }}
      >
        {banners.map((b, i) => (
          <Image
            key={b._id || i}
            source={resolveMediaUrl(b.imageUrl)}
            accessibilityLabel={b.title || "Banner"}
            contentFit="cover"
            onLoad={i === 0 ? ({ source }) => source?.width && source?.height && setRatio(source.width / source.height) : undefined}
            style={{ width, height: width / ratio, borderRadius: 20, backgroundColor: tw.slate100 }}
          />
        ))}
      </ScrollView>
      {count > 1 ? (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 12, paddingBottom: 4 }}>
          {banners.map((b, i) => <View key={b._id || i} style={{ height: 4, width: i === index ? 16 : 6, borderRadius: 2, backgroundColor: i === index ? "#000000" : tw.gray200 }} />)}
        </View>
      ) : null}
    </View>
  );
}

const Rail = memo(function Rail({ products, width, empty }) {
  return (
    <FlatList
      horizontal
      data={products}
      initialNumToRender={4}
      windowSize={5}
      showsHorizontalScrollIndicator={false}
      keyExtractor={(p) => p.id}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      renderItem={({ item }) => <ProductCard product={item} width={width} />}
      ListEmptyComponent={empty}
    />
  );
});

function LoadingHome() {
  return (
    <View style={{ padding: 16, gap: 16 }}>
      <Skeleton style={{ height: 174, borderRadius: 20 }} />
      <View style={{ flexDirection: "row", gap: 12, overflow: "hidden" }}>
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} style={{ width: 84, height: 96, borderRadius: 22 }} />)}
      </View>
      <View style={{ flexDirection: "row", gap: 12, overflow: "hidden" }}>
        {[0, 1, 2].map((i) => <Skeleton key={i} style={{ width: 140, height: 190, borderRadius: 20 }} />)}
      </View>
    </View>
  );
}

function QuickHomeScreen() {
  const insets = useSafeAreaInsets();
  const home = useQuickHome();
  const { tab, products, categories, sections } = home;
  const seeAll = () => router.push("/quick/categories");
  return (
    <Screen edges={[]} background="#F5F7F8" statusBarStyle="light">
      <View style={{ height: insets.top, backgroundColor: ORANGE }} />
      <ScrollView stickyHeaderIndices={[1]} showsVerticalScrollIndicator={false} refreshControl={<ScreenRefreshControl />}>
        <AddressRow />
        <SearchAndTabs tabs={home.tabs} active={tab.id} onSelect={home.setTab} />
        {home.loading ? <LoadingHome /> : home.failed ? (
          <View style={{ paddingVertical: 96, alignItems: "center", gap: 16 }}>
            <Text style={{ fontSize: 14, color: tw.slate500 }}>Could not load the store. Please check your connection.</Text>
            <Pressable accessibilityRole="button" onPress={home.retry} style={styles.retry}><Text style={{ fontWeight: "700", color: "#ffffff" }}>Try again</Text></Pressable>
          </View>
        ) : (
          <View>
            <Banners key={tab.id} banners={home.banners} />
            {categories.length ? (
              <View style={styles.quickCats}>
                <View style={styles.sectionHead}>
                  <Text heading style={{ fontSize: 18, lineHeight: 27, fontWeight: "700", color: tw.gray900 }}>Quick categories</Text>
                  <Pressable accessibilityRole="button" onPress={seeAll} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={{ fontSize: 14, fontWeight: "500", color: "#1d4ed8" }}>See all</Text>
                    <ArrowRight size={18} strokeWidth={2.4} color="#1d4ed8" />
                  </Pressable>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, gap: 10 }}>
                  {categories.map((cat, i) => (
                    <Pressable key={cat.id} accessibilityRole="button" onPress={() => router.push(categoryPath(cat.id))} style={[styles.catCard, { backgroundColor: CARD_COLORS[i % CARD_COLORS.length] }]}>
                      <AppImage src={cat.image} width={70} contentFit="contain" placeholderType="none" style={{ width: "100%", height: 58, backgroundColor: "transparent" }} />
                      <Text numberOfLines={2} style={styles.catName}>{cat.name}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.lowest}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                  <LinearGradient colors={["#FFB300", ORANGE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.percent}>
                    <Percent size={22} strokeWidth={3} color="#ffffff" style={{ transform: [{ rotate: "8deg" }] }} />
                  </LinearGradient>
                  <View style={{ flex: 1 }}>
                    <Text heading numberOfLines={1} style={{ fontSize: 18, lineHeight: 20, fontWeight: "700", letterSpacing: -0.45, color: "#0b2a6f" }}>LOWEST PRICE EVER</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE }} />
                      <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, color: tw.slate500 }}>Unbeatable Savings • Updated Hourly</Text>
                    </View>
                  </View>
                </View>
                <Pressable accessibilityRole="button" onPress={seeAll} hitSlop={8} style={styles.seeAll}>
                  <Text style={{ fontSize: 9, lineHeight: 14, fontWeight: "700", color: "#004b91" }}>See all</Text>
                  <ChevronRight size={12} strokeWidth={3} color="#004b91" />
                </Pressable>
              </View>
              {products === null ? (
                <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, overflow: "hidden" }}>
                  {[0, 1, 2].map((i) => <Skeleton key={i} style={{ width: 125, height: 160, borderRadius: 20 }} />)}
                </View>
              ) : (
                <Rail
                  products={products}
                  width={125}
                  empty={<Text style={styles.none}>{tab.id === "all" ? "Curating the best deals for you..." : `No products found in ${tab.name}`}</Text>}
                />
              )}
            </View>

            {sections.length ? (
              <View style={styles.sections}>
                {sections.map((section) => (
                  <View key={section.id}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12, paddingHorizontal: 18 }}>
                      <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate900 }}>{section.name}</Text>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: tw.slate400 }}>{section.products.length} items</Text>
                    </View>
                    <Rail products={section.products} width={165} />
                  </View>
                ))}
              </View>
            ) : null}
            <FooterMessage />
          </View>
        )}
      </ScrollView>
      <MiniCart />
    </Screen>
  );
}

export default withScreenRefresh(QuickHomeScreen, clearQuickHomeCache);

const styles = StyleSheet.create({
  address: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  logo: { width: 36, height: 36, borderRadius: 10, padding: 2, backgroundColor: "#ffffff", boxShadow: "0px 6px 16px rgba(0,0,0,0.12)" },
  bell: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  bellDot: { position: "absolute", top: 4, right: 4, width: 8, height: 8, borderRadius: 4, borderWidth: 2, borderColor: "#ffffff", backgroundColor: tw.red500 },
  cart: { width: 34, height: 34, borderRadius: 10, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 16px rgba(0,0,0,0.12)" },
  cartCount: {
    position: "absolute", top: -6, right: -6, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, borderWidth: 2, borderColor: "#ffffff",
    backgroundColor: "#E53935", alignItems: "center", justifyContent: "center",
  },
  search: { marginHorizontal: 16, height: 40, borderRadius: 20, paddingLeft: 12, paddingRight: 4, flexDirection: "row", alignItems: "center", backgroundColor: "#ffffff" },
  mic: { width: 32, height: 32, borderRadius: 16, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center" },
  tabs: { marginTop: 10, paddingTop: 10, backgroundColor: "#ffffff", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  tabIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF1E7" },
  tabIconOn: { backgroundColor: ORANGE, boxShadow: "0px 8px 18px rgba(254,85,2,0.35)" },
  tabLine: { marginTop: 4, width: 32, height: 3, borderRadius: 2, backgroundColor: ORANGE },
  banner: { marginHorizontal: 12, marginVertical: 8, height: 174, borderRadius: 20, overflow: "hidden", backgroundColor: "#ffffff", ...shadow.md },
  quickCats: { backgroundColor: "#ffffff", marginBottom: 20 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  catCard: { width: 78, height: 104, borderRadius: 14, paddingHorizontal: 6, paddingTop: 8, paddingBottom: 6, boxShadow: "0px 6px 16px rgba(15,23,42,0.08)" },
  catName: { marginTop: "auto", textAlign: "center", fontSize: 11, lineHeight: 14, fontWeight: "500", color: tw.slate700 },
  lowest: { backgroundColor: "#e7f3ff", paddingTop: 24, paddingBottom: 20, marginBottom: 16 },
  percent: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-8deg" }] },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "#ffffff", ...shadow.sm },
  none: { paddingVertical: 40, fontSize: 14, fontWeight: "700", color: tw.slate400 },
  sections: { backgroundColor: "#F0F9FF", paddingTop: 16, paddingBottom: 40, gap: 24, borderWidth: 2, borderTopWidth: 0, borderColor: "rgba(184,230,254,0.5)" },
  retry: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 999, backgroundColor: ORANGE },
});
