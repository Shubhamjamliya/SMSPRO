// One category (web PremiumCategoryPage): cover, sub-category pictures, packages and the services
// grouped under their sub-category, with the cart total at the bottom.
import { router, useLocalSearchParams } from "expo-router";
import { Menu, Star, X } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { Bones, CheckoutBar, Cover, CoverBack, H, HsButton, hsBack, idOf, LoadError, Note, PictureTile, ServiceCard } from "../../components/services/ui";
import { Screen, Text, toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { packagesOf, toService } from "./catalog";
import { openService } from "./nav";
import { PackageList } from "./PackageParts";
import useHsCart from "./useHsCart";

// Two categories may share a title, so the slug or id decides first.
const findCategory = (list, key) => {
  const k = String(key || "").toLowerCase();
  return list.find((c) => String(c.slug || "").toLowerCase() === k || String(c.id) === String(key)) || list.find((c) => c.title?.toLowerCase() === k);
};

/** Adds a service, sending guests to sign in and services with options to their own page. */
export function useAddService(category, brand) {
  const cart = useHsCart();
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const [checking, setChecking] = useState(null);
  /** Sends a guest to sign in and says so. */
  const requireLogin = () => {
    if (!isAuthenticated) router.push({ pathname: "/login", params: { from: category ? `/services/category/${category.slug || category.id}` : "/services" } });
    return !isAuthenticated;
  };
  const add = async (service) => {
    if (requireLogin() || checking) return;
    setChecking(service.id);
    const details = await hs.getServiceDetails(service.id, location).catch(() => null);
    const choices = details?.variants?.length || details?.fields?.some((f) => f.showToUser !== false) || ["minute_base", "subscription_base", "image_base"].includes(service.serviceType) || service.serviceGroups?.length;
    if (choices) openService(service.id);
    else if (await cart.add(service, category, brand)) toast.success(`${service.title} added to cart!`);
    setChecking(null);
  };
  const cardProps = (service) => ({
    service,
    quantity: cart.quantityOf(service.id),
    busy: checking === service.id || cart.busyId === service.id,
    onAdd: () => add(service),
    onIncrease: () => cart.step(service, 1),
    onDecrease: () => cart.step(service, -1),
    onOpen: () => openService(service.id),
  });
  return { cart, cardProps, requireLogin };
}

function SubMenu({ visible, subs, onClose, onPick }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} style={styles.menuShade}>
        <Pressable style={styles.menuCard}>
          <ScrollView contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 20, padding: 20 }}>
            {subs.map((s) => <PictureTile key={idOf(s)} title={s.title} src={s.iconUrl || s.icon || s.image} width={91} onPress={() => onPick(s)} />)}
          </ScrollView>
        </Pressable>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.menuClose}><X size={20} color={H.text} strokeWidth={2.5} /></Pressable>
      </Pressable>
    </Modal>
  );
}

export default function ServicesCategoryScreen() {
  const { slug } = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { location } = useAppLocation();
  const scroll = useRef(null);
  const tops = useRef({});
  const [menu, setMenu] = useState(false);
  const [pastGrid, setPastGrid] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const { data, error, refreshing, refresh } = useLoad(
    async () => {
      const cats = await hs.getCategories(location);
      const category = findCategory(cats?.categories || [], slug);
      if (!category) return { missing: true };
      const [subs, services] = await Promise.all([hs.getSubCategories(category.id).catch(() => null), hs.getServices({ categoryId: category.id }, location)]);
      return { category, subs: subs?.subCategories || [], services: (services?.services || []).map(toService) };
    },
    [slug, location?.latitude, location?.longitude],
    { silent: true },
  );
  const category = data?.category;
  const { cart, cardProps, requireLogin } = useAddService(category);

  const subs = data?.subs || [];
  const packages = useMemo(() => packagesOf(data?.services || []), [data]);
  const sections = useMemo(() => {
    const services = data?.services || [];
    const known = new Set((data?.subs || []).map(idOf));
    return [
      ...(data?.subs || []).map((s) => ({ id: idOf(s), title: s.title, list: services.filter((x) => x.subCategoryId === idOf(s)) })),
      { id: "other", title: "General Services", list: services.filter((x) => !known.has(x.subCategoryId)) },
    ].filter((s) => s.list.length);
  }, [data]);

  const goToSub = (sub) => {
    setMenu(false);
    const y = tops.current[idOf(sub)];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, (tops.current.list || 0) + y - insets.top - 60), animated: true });
  };

  if (!data || data.missing) {
    return (
      <Screen background="#fff" statusBarStyle="dark" edges={[]}>
        {!data && error ? <LoadError onRetry={refresh} /> : !data ? (
          <Bones style={{ padding: 0 }} shapes={[["100%", 180, 0], [120, 20], ["92%", 54], ["92%", 120, 8], ["92%", 120, 8]]} />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
            <Text heading style={{ fontSize: 18, fontWeight: "600", color: H.text }}>Category not available</Text>
            <Text style={{ textAlign: "center", color: H.sub }}>It may not be offered at your location.</Text>
            <HsButton title="Back to services" onPress={() => hsBack()} />
          </View>
        )}
        <CoverBack />
      </Screen>
    );
  }

  return (
    <Screen background="#fff" statusBarStyle={scrolled ? "dark" : "light"} edges={[]}>
      <ScrollView
        ref={scroll}
        scrollEventThrottle={100}
        onScroll={({ nativeEvent: { contentOffset } }) => {
          setPastGrid(contentOffset.y > (tops.current.list || 600));
          setScrolled(contentOffset.y > 150);
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} progressViewOffset={insets.top} />}
        contentContainerStyle={{ paddingBottom: 40 + (cart.count ? 0 : insets.bottom) }}
      >
        <Cover src={category.bannerImage || category.icon} height={180 + insets.top} />
        <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
          <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: H.text }}>{category.title}</Text>
          {category.rating > 0 || category.ratingCount ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
              {category.rating > 0 ? <><Star size={16} color="#fe9a00" fill="#fe9a00" /><Text style={{ fontSize: 12, fontWeight: "600", color: "#fe9a00" }}>{category.rating}</Text></> : null}
              {category.ratingCount ? <Text style={{ fontSize: 12, fontWeight: "600", color: H.sub }}>{category.ratingCount}</Text> : null}
            </View>
          ) : null}
          <Text style={{ marginTop: 12, fontSize: 12, lineHeight: 19.5, color: H.sub }}>
            {category.description || `Our ${category.title?.toLowerCase()} caters to everyone, providing a fun and comfortable atmosphere with premium, certified home expert styling and custom packages tailored for you.`}
          </Text>
          {subs.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
              {subs.map((s) => <PictureTile key={idOf(s)} title={s.title} src={s.iconUrl} width={(width - 32 - 24) / 3 - 0.1} onPress={() => goToSub(s)} />)}
            </View>
          ) : null}
          {packages.length ? <PackageList entries={packages} category={category} cart={cart} requireLogin={requireLogin} /> : null}
        </View>
        <View onLayout={(e) => { tops.current.list = e.nativeEvent.layout.y; }} style={{ gap: 40, paddingHorizontal: 16, marginTop: 32 }}>
          {sections.map((s) => (
            <View key={s.id} onLayout={(e) => { tops.current[s.id] = e.nativeEvent.layout.y; }} style={{ gap: 16 }}>
              <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: H.text }}>{s.title}</Text>
              {s.list.map((x) => <ServiceCard key={x.id} {...cardProps(x)} />)}
            </View>
          ))}
          {!sections.length ? <Note>No services available here right now.</Note> : null}
        </View>
      </ScrollView>
      <CoverBack scrolled={scrolled} />
      {pastGrid && subs.length ? (
        <Pressable onPress={() => setMenu(true)} style={[styles.menuButton, { bottom: (cart.count ? 112 : 24) + insets.bottom }]}>
          <Menu size={16} color="#000" strokeWidth={2.5} />
          <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.3, color: "#000" }}>Menu</Text>
        </Pressable>
      ) : null}
      {cart.count ? <CheckoutBar total={cart.total} originalTotal={cart.originalTotal} onPress={() => router.push("/services/cart")} /> : null}
      <SubMenu visible={menu} subs={subs} onClose={() => setMenu(false)} onPick={goToSub} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  menuButton: { position: "absolute", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, borderColor: "#000", backgroundColor: "#fff", boxShadow: "0px 8px 25px rgba(0,0,0,0.15)" },
  menuShade: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16, backgroundColor: "rgba(0,0,0,0.75)" },
  menuCard: { width: "100%", maxWidth: 340, maxHeight: "65%", borderRadius: 28, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  menuClose: { width: 44, height: 44, marginTop: 16, borderRadius: 22, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, alignItems: "center", justifyContent: "center" },
});
