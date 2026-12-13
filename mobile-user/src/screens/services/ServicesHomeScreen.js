// Web Home (/services/home): location, banners, category grid, curated / most-booked rows.
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { CalendarClock, ChevronDown, Gift, MapPin, ShoppingCart, Star, Wrench } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { Card, EmptyState, Loader, Page, Section, SLATE, rupees, useLoad, useModuleTheme } from "../../components/kit";
import { useAppLocation } from "../../context/LocationContext";
import { useAuth } from "../../context/AuthContext";
import hs from "../../api/homeservice";
import useHsCart from "./useHsCart";

const label = (loc) => {
  const v = [loc?.city, loc?.state].filter(Boolean).join(", ") || loc?.area || "";
  return v && v !== "Current Location" ? v : "Set location";
};

function CategoryTile({ category, onPress }) {
  return (
    <Pressable onPress={onPress} style={styles.tile}>
      <View style={styles.tileIcon}>
        {category.icon ? <AppImage src={category.icon} style={{ width: 44, height: 44 }} contentFit="contain" placeholderType="none" /> : <Wrench size={24} color={SLATE[400]} />}
      </View>
      <Text style={styles.tileText} numberOfLines={2}>{category.title}</Text>
      {category.badge ? <Text style={styles.badge}>{category.badge}</Text> : null}
    </Pressable>
  );
}

function ServiceRow({ items }) {
  if (!items?.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {items.map((s, i) => (
        <Card
          key={s.id || s._id || i}
          padded={false}
          style={{ width: 150, overflow: "hidden" }}
          onPress={() => s.categorySlug && router.push(`/services/category/${s.categorySlug}`)}
        >
          <AppImage placeholderType="none" src={s.imageUrl || s.image || s.icon} style={{ width: 150, height: 100 }} />
          <View style={{ padding: 10 }}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: SLATE[900] }} numberOfLines={2}>{s.title}</Text>
            {s.price != null ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>from {rupees(s.price)}</Text> : null}
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

export default function ServicesHomeScreen() {
  const theme = useModuleTheme();
  const { location } = useAppLocation();
  const { isAuthenticated } = useAuth();
  const cart = useHsCart();
  const coords = { latitude: location?.latitude, longitude: location?.longitude };

  const { data, loading, refreshing, refresh } = useLoad(
    async () => {
      const [cats, content] = await Promise.all([
        hs.getCategories(coords),
        hs.getHomeContent(coords).catch(() => null),
      ]);
      return { cats, content: content?.homeContent || null };
    },
    [coords.latitude, coords.longitude],
    { silent: true },
  );

  const cats = data?.cats;
  const content = data?.content;
  const categories = (cats?.categories || []).filter((c) => c.status !== "inactive");
  const outside = cats?.outsideZone || cats?.isComingSoonMode;
  const requireLogin = (path) => router.push(isAuthenticated ? path : { pathname: "/login", params: { from: path } });

  const open = (c) => {
    if (c.status && c.status !== "active") return toast("This category is coming soon in your area.");
    router.push(`/services/category/${c.slug}`);
  };

  return (
    <Page
      title="Home Services"
      backTo="/"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <Pressable hitSlop={8} onPress={() => requireLogin("/services/cart")} style={{ padding: 6 }}>
          <ShoppingCart size={22} color={SLATE[900]} />
          {cart.count > 0 ? (
            <View style={[styles.cartDot, { backgroundColor: theme.primary }]}>
              <Text style={styles.cartDotText}>{cart.count}</Text>
            </View>
          ) : null}
        </Pressable>
      }
    >
      <Pressable style={styles.loc} onPress={() => router.push({ pathname: "/address-selector", params: { from: "/services" } })}>
        <MapPin size={16} color={theme.primary} />
        <Text style={styles.locText} numberOfLines={1}>{label(location)}</Text>
        <ChevronDown size={14} color={SLATE[500]} />
      </Pressable>

      {loading && !data ? (
        <Loader />
      ) : outside ? (
        <EmptyState icon={MapPin} title="We're not in your area yet" detail="Home Services is coming soon to your location. Try changing the location above." />
      ) : (
        <>
          {content?.banners?.[0]?.imageUrl ? (
            <AppImage placeholderType="none" src={content.banners[0].imageUrl} style={styles.banner} />
          ) : null}

          <Section title={content?.sectionHeaders?.sectionsTitle || "Categories"}>
            {categories.length === 0 ? (
              <EmptyState title="No services yet" detail="Check back soon." />
            ) : (
              <View style={styles.grid}>
                {categories.map((c) => (
                  <CategoryTile key={c.id} category={c} onPress={() => open(c)} />
                ))}
              </View>
            )}
          </Section>

          {content?.isCuratedVisible !== false && content?.curated?.length ? (
            <Section title={content?.sectionHeaders?.curatedTitle || "Curated for you"}>
              <ServiceRow items={content.curated} />
            </Section>
          ) : null}
          {content?.isBookedVisible !== false && content?.booked?.length ? (
            <Section title={content?.sectionHeaders?.bookedTitle || "Most booked"}>
              <ServiceRow items={content.booked} />
            </Section>
          ) : null}

          <Pressable style={styles.bookings} onPress={() => requireLogin("/services/bookings")}>
            <CalendarClock size={18} color={theme.primary} />
            <Text style={styles.bookingsText}>My bookings</Text>
          </Pressable>
          <Pressable style={styles.bookings} onPress={() => requireLogin("/services/my-rating")}>
            <Star size={18} color={theme.primary} />
            <Text style={styles.bookingsText}>My ratings</Text>
          </Pressable>
          <Pressable style={styles.bookings} onPress={() => requireLogin("/services/rewards")}>
            <Gift size={18} color={theme.primary} />
            <Text style={styles.bookingsText}>Refer & earn</Text>
          </Pressable>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  loc: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginBottom: 12 },
  locText: { fontSize: 13, fontWeight: "600", color: SLATE[800], maxWidth: 220 },
  banner: { width: "100%", height: 150, borderRadius: 16 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  tile: { width: "25%", alignItems: "center", paddingHorizontal: 4 },
  tileIcon: { width: 64, height: 64, borderRadius: 16, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: SLATE[100] },
  tileText: { fontSize: 11, color: SLATE[700], textAlign: "center", marginTop: 6, fontWeight: "500" },
  badge: { fontSize: 9, color: "#B91C1C", fontWeight: "700", marginTop: 2 },
  cartDot: { position: "absolute", top: 0, right: 0, minWidth: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  cartDotText: { color: "#fff", fontSize: 9, fontWeight: "700" },
  bookings: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 24, padding: 14, backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: SLATE[100] },
  bookingsText: { fontSize: 14, fontWeight: "600", color: SLATE[800] },
});
