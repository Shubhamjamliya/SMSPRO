// Dining restaurant page (web Food/pages/user/dining/DiningRestaurantDetails.jsx). The offers,
// "Open now" and "Featured In" texts are fixed on the web too.
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import { ArrowLeft, Bookmark, CheckCircle2, IndianRupee, MapPin, Percent, Share2, Ticket } from "lucide-react-native";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMenuByRestaurantId, getRestaurantById } from "../../api";
import { useLoad } from "../../components/kit";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Screen, Text } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { useProfile } from "../../context/ProfileContext";
import { useAppBack } from "../../navigation/back";
import { tw } from "../../theme/tokens";
import { getMenuFromResponse } from "../browse/lib";
import { formatTimeValue, getNavState, NAV_KEYS, navigateWithState } from "./diningLib";

const PAGE = "#f6f7fb";
const INK = "#23180f";
const RED = "#ef4c62";
const SAND = "#a28868";
const urlOf = (image) => (typeof image === "string" ? image : image?.url || "").trim();

function addressOf(r) {
  const at = r.location || {};
  return at.formattedAddress || at.addressLine1 || at.address || [at.area || r.area, at.city || r.city].filter(Boolean).join(", ") || "Address unavailable";
}
const imagesOf = (r) => [...new Set([r.coverImage, ...[r.coverImages, r.menuImages].flatMap((l) => (Array.isArray(l) ? l : [])), r.profileImage].map(urlOf).filter(Boolean))];
function facilitiesOf(r) {
  const dining = r.diningSettings || {};
  const list = [
    dining.tableBookingEnabled !== false && "Dinner",
    r.isAcceptingOrders !== false && "Lunch",
    (dining.homeDeliveryAvailable || r.homeDeliveryAvailable) && "Home delivery",
    (dining.takeawayAvailable || r.takeawayAvailable) && "Takeaway available",
    (dining.vegOnly || r.vegOnly) && "Vegetarian only",
    (dining.lessNoisy || r.ambience === "quiet") && "Less noisy",
  ].filter(Boolean);
  return list.length ? list : ["Dinner", "Lunch", "Home delivery", "Takeaway available", "Vegetarian only", "Less noisy"];
}
const menuCardsOf = (sections) =>
  sections.slice(0, 2).map((s, i) => ({
    id: `${s?.name || "section"}-${i}`,
    title: s?.name || "Menu",
    pages: (s?.items || []).length + (s?.subsections || []).reduce((n, sub) => n + (sub?.items || []).length, 0) || 1,
  }));
const TABS = [["prebook", "Pre-book offers", "prebook"], ["walkin", "Walk-in offers", "prebook"], ["menu", "Menu", "menu"], ["photos", "Photos", "photos"], ["about", "About", "about"]];

const Title = ({ children }) => <Text heading style={styles.title}>{children}</Text>;
const Round = ({ icon: Icon, size, fill = "none", ...props }) => (
  <Pressable accessibilityRole="button" hitSlop={4} style={styles.round} {...props}><Icon size={size} color="#ffffff" fill={fill} /></Pressable>
);
function Photo({ src, width, style, empty }) {
  if (src) return <AppImage src={src} width={width} placeholderType="none" style={[{ width: "100%" }, style]} />;
  return <View style={[{ alignItems: "center", justifyContent: "center", backgroundColor: "#f6efe4" }, style]}><Text style={{ fontSize: 14, color: SAND }}>{empty}</Text></View>;
}

function DiningRestaurantDetailsScreen() {
  const { slug, diningType } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const { addFavorite, removeFavorite, isFavorite } = useProfile();
  const [passed] = useState(() => getNavState(NAV_KEYS.details(slug))?.restaurant || null);
  const [tab, setTab] = useState("prebook");
  const scrollRef = useRef(null);
  const offsetsRef = useRef({ body: 0 });
  const { data, loading } = useLoad(async () => {
    const res = await getRestaurantById(passed?._id || passed?.restaurantId || passed?.id || slug);
    const restaurant = res?.data?.restaurant || res?.data;
    if (!res?.success || !restaurant) return null;
    const menu = await getMenuByRestaurantId(restaurant._id || restaurant.id || slug).catch(() => null);
    const sections = menu ? getMenuFromResponse(menu)?.sections : null;
    return { restaurant, sections: Array.isArray(sections) ? sections : [] };
  }, [slug], { silent: true });

  if (loading && !data) return <Screen background={PAGE} style={styles.center}><ActivityIndicator size="large" color="#FF6A00" /></Screen>;
  if (!data) {
    return (
      <Screen background={PAGE} style={styles.center}>
        <Text heading style={{ fontSize: 24, lineHeight: 32, fontWeight: "700", color: INK }}>Restaurant not found</Text>
        <Pressable accessibilityRole="button" onPress={goBack} style={styles.outline}><Text style={{ fontSize: 14, fontWeight: "500", color: tw.gray900 }}>Go Back</Text></Pressable>
      </Screen>
    );
  }

  const r = data.restaurant;
  const name = r.name || r.restaurantName || "Restaurant";
  const address = addressOf(r);
  const images = imagesOf(r);
  const menuCards = menuCardsOf(data.sections);
  const cuisines = r.cuisines?.length ? r.cuisines.join(", ") : "Asian, Italian, Continental, Chinese, North Indian, Desserts, Beverages, Coffee";
  const cost = `₹${r.costForTwo || 1900} for two`;
  const rating = Number(r.rating || r.avgRating || 0).toFixed(1);
  const opens = formatTimeValue(r.openingTime || r.diningSettings?.openingTime || "12:00");
  const closes = formatTimeValue(r.closingTime || r.diningSettings?.closingTime || "23:59");
  const on = r.diningSettings?.isEnabled !== false;
  const favoriteSlug = r.restaurantNameNormalized || r.slug || slug;
  const favorite = isFavorite(favoriteSlug);
  const toggleFavorite = () => (favorite ? removeFavorite(favoriteSlug) : addFavorite({ slug: favoriteSlug, name, cuisine: cuisines, rating, image: images[0] || "" }));
  const share = () => Share.share({ title: name, message: `Check out ${name}\n${WEB_ORIGIN}/food/user/dining/${diningType || "all"}/${slug}` }).catch(() => {});
  const book = () => on && navigateWithState(`/food/dining/book/${slug}`, NAV_KEYS.book(slug), { guestCount: 2, restaurant: r });
  const mark = (key, e) => {
    offsetsRef.current[key] = e.nativeEvent.layout.y;
  };
  const jump = (id, target) => {
    setTab(id);
    scrollRef.current?.scrollTo({ y: Math.max(0, offsetsRef.current.body + offsetsRef.current[target] - 66), animated: true });
  };
  const bookLabel = on ? "Book a table" : "Dining paused";

  return (
    <Screen background={PAGE}>
      <ScrollView ref={scrollRef} stickyHeaderIndices={[1]} refreshControl={<ScreenRefreshControl />} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 112 + insets.bottom }}>
        <View>
          <View style={{ height: 392 }}>
            {images[0] ? <AppImage src={images[0]} width={420} placeholderType="none" style={StyleSheet.absoluteFill} /> : <LinearGradient colors={["#eadcc7", "#a09279", "#655749"]} locations={[0, 0.58, 1]} style={StyleSheet.absoluteFill} />}
            <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.18)", "rgba(0,0,0,0.78)"]} style={StyleSheet.absoluteFill} />
            <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 12 }}>
              <Round icon={ArrowLeft} size={20} accessibilityLabel="Go back" onPress={goBack} />
              <View style={{ flex: 1 }} />
              <Round icon={Bookmark} size={16} fill={favorite ? "#ffffff" : "none"} accessibilityLabel={favorite ? "Remove bookmark" : "Bookmark"} onPress={toggleFavorite} />
              <Round icon={Share2} size={16} accessibilityLabel="Share" onPress={share} />
            </View>
            <View style={styles.heroText}>
              <View style={{ flex: 1 }}>
                <Text heading style={{ fontSize: 36, lineHeight: 37, fontWeight: "700", letterSpacing: -1.1, color: "#ffffff" }}>{name}</Text>
                <Text style={{ marginTop: 8, maxWidth: "94%", fontSize: 14, lineHeight: 20, color: "rgba(255,255,255,0.92)" }}>{address}</Text>
                <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 21, color: "rgba(255,255,255,0.9)" }}>{cost}  <Text style={{ fontSize: 14, color: "rgba(255,255,255,0.65)" }}>•</Text>  {cuisines}</Text>
                <View style={styles.open}>
                  <CheckCircle2 size={16} color="#48d597" />
                  <Text style={styles.openText}>Open now</Text>
                  <Text style={[styles.openText, { color: "rgba(255,255,255,0.7)" }]}>|</Text>
                  <Text style={styles.openText}>{opens} to {closes}</Text>
                </View>
              </View>
              <View style={styles.rating}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={{ fontSize: 31, lineHeight: 33, fontWeight: "700", color: "#1f2328" }}>{rating}</Text>
                  <Text style={{ fontSize: 18, lineHeight: 24, color: "#18b54f" }}>★</Text>
                </View>
                <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 16, color: "#6e7481" }}>{r.totalRatings || r.reviewCount || r.reviewsCount || 0} Reviews</Text>
              </View>
            </View>
          </View>
          <View style={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 }}>
            <Pressable accessibilityRole="button" disabled={!on} onPress={book} style={[styles.book, !on && styles.paused]}>
              <Ticket size={15} color={RED} />
              <Text style={{ fontSize: 15, fontWeight: "500", color: on ? "#2b2118" : "#c06a79" }}>{bookLabel}</Text>
            </Pressable>
            {on ? null : <View style={styles.off}><Text style={{ fontSize: 14, lineHeight: 20, color: "#973c00" }}>Dining bookings are currently turned off by the restaurant.</Text></View>}
            <LinearGradient colors={["#fff0ce", "#fff8ea"]} style={styles.cashback}>
              <View style={styles.percent}><Percent size={20} color="#7f69eb" /></View>
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 33, lineHeight: 35, fontWeight: "700", letterSpacing: -1.3, color: "#2c2352" }}>20% CASHBACK</Text>
                <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 21, fontWeight: "500", color: "#4a4068" }}>on every dining bill</Text>
              </View>
              <View style={styles.percent}><Percent size={20} color="#7f69eb" /></View>
            </LinearGradient>
          </View>
        </View>

        <View style={styles.tabs}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16 }}>
            {TABS.map(([id, label, target]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === tab }} onPress={() => jump(id, target)} style={[styles.tab, id === tab && { borderColor: "#ef6b73", backgroundColor: "#ffffff" }]}>
                <Text style={{ fontSize: 14, lineHeight: 20, color: id === tab ? "#2a2018" : "#8b8881" }}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View onLayout={(e) => mark("body", e)} style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <View onLayout={(e) => mark("prebook", e)}>
            <Title>Pre-book offers</Title>
            <Text style={{ marginTop: 4, fontSize: 15, lineHeight: 22, color: RED }}>Limited slots with extra offers</Text>
            <LinearGradient colors={["#0f4a87", "#0b2954"]} locations={[0, 0.7]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.offer}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 }}>
                <View>
                  <Text style={{ fontSize: 28, lineHeight: 30, fontWeight: "700", color: "#ffffff" }}>Flat 50% OFF</Text>
                  <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 21, color: "rgba(255,255,255,0.8)" }}>Dining Carnival offer</Text>
                </View>
                <Pressable accessibilityRole="button" disabled={!on} onPress={book} style={{ borderRadius: 999, backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 16, paddingVertical: 8 }}>
                  <Text style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: "#ffffff" }}>Book now</Text>
                </Pressable>
              </View>
              <View style={{ borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)", paddingVertical: 8 }}><Text style={{ textAlign: "center", fontSize: 12, lineHeight: 18, color: "rgba(255,255,255,0.75)" }}>3 slots available from 3:30 PM today</Text></View>
            </LinearGradient>
          </View>

          <View onLayout={(e) => mark("menu", e)} style={styles.section}>
            <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
              <View>
                <Title>Menu</Title>
                <Text style={{ marginTop: 8, fontSize: 13, lineHeight: 20, color: "#e19135" }}>Last updated a month ago</Text>
              </View>
              <View style={{ borderRadius: 999, backgroundColor: "#fff3e6", paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ fontSize: 12, fontWeight: "600", color: "#e58a2c" }}>{menuCards.length || 2} dishes</Text></View>
            </View>
            <View style={styles.grid}>
              {(menuCards.length ? menuCards : [{ id: "food", title: "Food", pages: 16 }, { id: "beverages", title: "Beverages", pages: 10 }]).map((card, i) => (
                <View key={card.id} style={styles.menu}>
                  <Photo src={images[i]} width={200} empty="Menu preview" style={{ aspectRatio: 0.88 }} />
                  <View style={{ paddingHorizontal: 8, paddingTop: 8, paddingBottom: 12 }}>
                    <Text style={{ textAlign: "center", fontSize: 16, lineHeight: 20, fontWeight: "500", color: "#2b2218" }}>{card.title}</Text>
                    <Text style={{ marginTop: 4, textAlign: "center", fontSize: 12, lineHeight: 18, color: "#7f7a73" }}>{card.pages} pages</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View onLayout={(e) => mark("photos", e)} style={styles.section}>
            <Title>Photos</Title>
            <View style={styles.grid}>
              {(images.length ? images.slice(0, 4) : [""]).map((src, i) => (
                <View key={`${src}-${i}`} style={{ flexBasis: i ? "48%" : "100%", maxWidth: i ? "48.5%" : "100%", borderRadius: 18, overflow: "hidden" }}>
                  <Photo src={src} width={i ? 200 : 400} empty="Photo coming soon" style={{ aspectRatio: i ? 1.08 : 1.72 }} />
                </View>
              ))}
            </View>
          </View>

          <View onLayout={(e) => mark("about", e)} style={styles.section}>
            <Title>About the restaurant</Title>
            <View style={styles.about}>
              <View style={styles.fact}><IndianRupee size={16} color="#f0b500" style={{ marginTop: 2 }} /><Text style={styles.factText}>{cost}</Text></View>
              <View style={styles.fact}><View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: "#8a8f9d" }} /><Text style={styles.factText}>{cuisines}</Text></View>
              <View style={styles.fact}><MapPin size={16} color={RED} style={{ marginTop: 2 }} /><Text style={styles.factText}>{address}</Text></View>
              <View style={styles.part}>
                <Text heading style={styles.partTitle}>Featured In</Text>
                <View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#ffffff" }}>
                  <Photo src={images[0]} width={360} empty="Featured image" style={{ aspectRatio: 1.2 }} />
                  <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.72)"]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 12, paddingTop: 40 }}>
                    <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#ffffff" }}>Pan-Asian Restaurants</Text>
                  </LinearGradient>
                </View>
              </View>
              <View style={styles.part}>
                <Text heading style={styles.partTitle}>Facilities</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
                  {facilitiesOf(r).slice(0, 6).map((f) => (
                    <View key={f} style={{ width: "50%", flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, borderWidth: 1, borderColor: "#8a8f9d" }} />
                      <Text style={{ flex: 1, fontSize: 14, lineHeight: 21, color: "#5f6474" }}>{f}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: 16 + insets.bottom }]}>
        <Pressable accessibilityRole="button" disabled={!on} onPress={book} style={[styles.barButton, !on && styles.paused]}>
          <Text style={{ fontSize: 17, fontWeight: "500", color: on ? RED : "#c06a79" }}>{bookLabel}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
export default withScreenRefresh(DiningRestaurantDetailsScreen);

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 16 },
  outline: { borderRadius: 8, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingVertical: 8 },
  title: { fontSize: 28, lineHeight: 31, fontWeight: "700", color: INK },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(81,88,106,0.75)" },
  heroText: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "flex-end", gap: 12, paddingHorizontal: 12, paddingBottom: 16 },
  open: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.28)", paddingHorizontal: 10, paddingVertical: 4 },
  openText: { fontSize: 13, lineHeight: 20, fontWeight: "500", color: "#ffffff" },
  rating: { marginBottom: 4, alignItems: "center", borderRadius: 18, backgroundColor: "#ffffff", paddingHorizontal: 12, paddingVertical: 8, boxShadow: "0px 12px 24px rgba(0,0,0,0.15)" },
  book: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999, borderWidth: 1, borderColor: "#f1ebee", backgroundColor: "#ffffff", boxShadow: "0px 10px 24px rgba(15,23,42,0.05)" },
  paused: { borderColor: "#f2d7da", backgroundColor: "#fff5f6", opacity: 0.8 },
  off: { marginTop: 12, borderRadius: 18, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb", paddingHorizontal: 16, paddingVertical: 12 },
  cashback: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 16, boxShadow: "0px 8px 24px rgba(238,184,68,0.22)" },
  percent: { padding: 8, borderRadius: 999, backgroundColor: "rgba(142,119,255,0.1)" },
  tabs: { borderBottomWidth: 1, borderBottomColor: "#ececf3", backgroundColor: "#ffffff" },
  tab: { borderRadius: 999, borderWidth: 1, borderColor: "#ece9e1", backgroundColor: "#fafafa", paddingHorizontal: 16, paddingVertical: 8 },
  offer: { marginTop: 12, borderRadius: 18, overflow: "hidden", boxShadow: "0px 10px 26px rgba(8,52,95,0.25)" },
  section: { marginTop: 20, borderTopWidth: 1, borderTopColor: "#e8e8ef", paddingTop: 16 },
  grid: { marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 12 },
  menu: { flex: 1, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: "#ede8dd", backgroundColor: "#ffffff" },
  about: { marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: "#ececf4", backgroundColor: "#fafbff", padding: 16 },
  fact: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 16 },
  factText: { flex: 1, fontSize: 14, lineHeight: 20, color: "#5f6474" },
  part: { marginTop: 4, marginBottom: 16, borderTopWidth: 1, borderTopColor: "#e8e8ef", paddingTop: 16, gap: 12 },
  partTitle: { fontSize: 20, lineHeight: 30, fontWeight: "600", color: INK },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopColor: "#ebe5da", backgroundColor: "rgba(255,255,255,0.97)", paddingHorizontal: 16, paddingTop: 16 },
  barButton: { height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#f3b4be", backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
});
