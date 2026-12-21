// Home Services landing page (web pages/Home). The admin decides which sections show and in what
// order (homeContent.sectionOrder).
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { Bell, CalendarDays, ChevronDown, MapPinOff, Plus, Search } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import hs from "../../api/homeservice";
import { useAction, useLoad } from "../../components/kit";
import { Bones, H, HsButton, idOf, LoadError, Media, PASTELS, PictureTile, SectionHead } from "../../components/services/ui";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { useHideModuleNav } from "../../components/shell/ModuleNav";
import { AppImage, Dialog, Screen, Text, toast } from "../../components/ui";
import { useAppLogo } from "../../context/AppSettingsContext";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { openCategory, openLink, openService, openTarget } from "./nav";
import ServicesSearch from "./ServicesSearch";
import useHsCart from "./useHsCart";

const ORDER = ["banners", "categories", "curated", "booked", "ctaBanner", "howItWorks", "bottomSection"];
const CLOSED = ["completed", "cancelled", "rejected", "no_vendors"];
const byOrder = (list) => [...(list || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
const changeLocation = () => router.push({ pathname: "/address-selector", params: { from: "/services" } });

function sectionOrder(content) {
  const order = content?.sectionOrder?.length ? [...content.sectionOrder] : [...ORDER];
  if (!order.includes("howItWorks")) {
    const at = order.indexOf("categorySections");
    order.splice(at < 0 ? order.length : at, 0, "howItWorks");
  }
  if (!order.includes("bottomSection")) order.push("bottomSection");
  return order;
}

function Header({ onSearch, unread }) {
  const logo = useAppLogo();
  const { location } = useAppLocation();
  const { isAuthenticated } = useAuth();
  const place = [location?.area, location?.city].filter(Boolean).slice(0, 2).join(", ") || location?.address?.split(",").slice(0, 2).join(",") || "Select Location";
  const openBell = () => router.push(isAuthenticated ? "/services/notifications" : { pathname: "/login", params: { from: "/services/notifications" } });
  return (
    <View style={styles.header}>
      <AppImage src={logo || require("../../../assets/images/logo.png")} width={36} placeholderType="none" style={styles.logo} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Pressable accessibilityLabel="Change location" hitSlop={8} onPress={changeLocation} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: H.sub, opacity: 0.9, textTransform: "capitalize" }}>{place}</Text>
          <ChevronDown size={14} color={H.sub} opacity={0.8} />
        </Pressable>
        <Text heading numberOfLines={1} style={{ marginTop: 2, fontSize: 12, lineHeight: 15, fontWeight: "700", letterSpacing: -0.3, color: H.text }}>What you are looking for today</Text>
      </View>
      <Pressable accessibilityLabel="Search services" hitSlop={4} onPress={onSearch} style={styles.round}><Search size={14} color={H.sub} strokeWidth={2.4} /></Pressable>
      <Pressable accessibilityLabel="Notifications" hitSlop={4} onPress={openBell} style={styles.round}>
        <Bell size={14} color={H.text} />
        {unread > 0 ? <View style={styles.badge}><Text style={{ fontSize: 9, lineHeight: 12, fontWeight: "700", color: "#fff" }}>{unread > 9 ? "9+" : unread}</Text></View> : null}
      </Pressable>
    </View>
  );
}

function ActiveBooking({ booking }) {
  return (
    <Pressable onPress={() => router.push(`/services/booking/${idOf(booking)}`)} style={styles.active}>
      <View style={styles.activeIcon}><CalendarDays size={20} color={H.brand} /></View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#1e2939" }}>{booking.serviceName || "Active Booking"}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
          <Text style={{ fontSize: 10, fontWeight: "500", color: "#6a7282" }}>Status:</Text>
          <Text style={styles.activeStatus}>{booking.status?.toLowerCase().replace(/_/g, " ")}</Text>
        </View>
      </View>
      <Pressable hitSlop={10} onPress={() => router.push("/services/bookings")}><Text style={{ fontSize: 12, fontWeight: "700", color: H.brand }}>View Bookings</Text></Pressable>
    </Pressable>
  );
}

function pressBanner(b) {
  if (b.link || b.targetLink) openLink(b.link || b.targetLink);
  else if (b.slug) openService(b.slug);
  else if (b.targetCategoryId || b.categoryId) openCategory({ slug: idOf(b.targetCategoryId || b.categoryId) });
}

function Banners({ list }) {
  const { width: screen } = useWindowDimensions();
  const width = screen - 24;
  const listRef = useRef(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (list.length < 2) return undefined;
    const t = setTimeout(() => {
      const next = (at + 1) % list.length;
      listRef.current?.scrollToOffset({ offset: next * width, animated: next > 0 });
      setAt(next);
    }, 3000);
    return () => clearTimeout(t);
  }, [at, list.length, width]);
  return (
    <View style={[styles.banner, { width, height: width / 2.5 }]}>
      <FlatList
        ref={listRef}
        data={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(b, i) => idOf(b) || String(i)}
        onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item: b }) => {
          const label = (b.text || b.title || b.subtitle || "").trim();
          return (
            <Pressable onPress={() => pressBanner(b)} style={{ width, height: width / 2.5 }}>
              <Media src={b.mobileImageUrl || b.imageUrl} width={width} style={StyleSheet.absoluteFill} />
              {label && label.toLowerCase() !== "offer banner" ? (
                <View style={styles.bannerLabel}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>{label}</Text></View>
              ) : null}
            </Pressable>
          );
        }}
      />
      {list.length > 1 ? (
        <View pointerEvents="none" style={styles.dots}>
          {list.map((_, i) => <View key={i} style={[styles.dot, { backgroundColor: i === at ? "#2874f0" : "rgba(0,0,0,0.25)" }]} />)}
        </View>
      ) : null}
    </View>
  );
}

function Grid({ title, list, onPress }) {
  const { width } = useWindowDimensions();
  if (!list.length) return null;
  return (
    <View style={styles.section}>
      <SectionHead style={{ marginBottom: 10 }}>{title}</SectionHead>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 20, paddingBottom: 8 }}>
        {list.map((c, i) => <PictureTile key={c.id} title={c.title} src={c.icon || c.image} color={PASTELS[i % PASTELS.length]} width={(width - 48) / 3 - 0.1} onPress={() => onPress(c)} />)}
      </View>
    </View>
  );
}

function Reels({ title, subtitle, list, onPress }) {
  if (!list.length) return null;
  return (
    <View style={[styles.section, { marginTop: 2, marginBottom: 12 }]}>
      <SectionHead>{title || "Thoughtful Curations"}</SectionHead>
      <Text style={{ marginTop: 4, marginBottom: 10, lineHeight: 20, fontWeight: "500", color: H.muted }}>{subtitle || "Of our finest experiences"}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ gap: 10, paddingHorizontal: 12, paddingBottom: 8 }}>
        {list.map((item) => (
          <Pressable key={idOf(item)} onPress={() => onPress(item)} style={styles.reel}>
            <Media src={item.gifUrl} width={124} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={["transparent", "rgba(0,0,0,0.4)", "rgba(0,0,0,0.8)"]} style={styles.reelText}>
              <Text heading style={{ fontSize: 17, lineHeight: 25.5, fontWeight: "700", letterSpacing: 0.4, textAlign: "center", color: "#fff" }}>{item.title}</Text>
            </LinearGradient>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Booked({ title, list, onPress }) {
  if (!list.length) return null;
  return (
    <View style={[styles.section, { marginVertical: 12 }]}>
      <SectionHead style={{ marginBottom: 10 }}>{title || "Most booked services"}</SectionHead>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 16 }}>
        {list.map((s) => {
          const tag = s.discount ? String(s.discount) : "";
          const amount = String(s.price ?? "").replace(/,/g, "");
          return (
            <Pressable key={idOf(s)} onPress={() => onPress(s)} style={({ pressed }) => [{ width: 124 }, pressed && { transform: [{ scale: 0.95 }] }]}>
              <View style={styles.bookedImage}>
                <Media src={s.imageUrl} width={124} style={StyleSheet.absoluteFill} />
                {tag ? <Text style={styles.off}>{/off/i.test(tag) ? tag : `${tag}% OFF`}</Text> : null}
              </View>
              {s.title ? <Text heading numberOfLines={1} style={{ marginTop: 12, paddingHorizontal: 4, fontSize: 13, lineHeight: 18, fontWeight: "500", color: H.text }}>{s.title}</Text> : <View style={{ height: 12 }} />}
              {s.rating ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, paddingHorizontal: 4 }}>
                  <Text style={{ fontSize: 10, color: "#f0b100" }}>★</Text>
                  <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: "#364153" }}>{s.rating}</Text>
                  {/ac|repair|waxing/i.test(s.title || "") ? <Text style={{ fontSize: 10, fontWeight: "500", color: "#6a7282" }}><Text style={{ fontSize: 10, color: "#d1d5dc" }}>•</Text> ⚡ Instant</Text> : null}
                </View>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, height: 20, marginTop: 6, paddingHorizontal: 4 }}>
                <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: "800", color: H.text }}>{amount && !Number.isNaN(Number(amount)) ? `₹${s.price}` : s.price || "Contact for price"}</Text>
                {s.originalPrice ? <Text style={{ fontSize: 10, textDecorationLine: "line-through", color: H.muted }}>₹{s.originalPrice}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function CtaBanner({ data, onPress }) {
  return (
    <Pressable onPress={onPress} style={styles.cta}>
      {data.imageUrl ? <Media src={data.imageUrl} width={400} style={StyleSheet.absoluteFill} /> : null}
      <LinearGradient colors={["rgba(0,0,0,0.85)", "rgba(0,0,0,0.5)", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <Text style={styles.ctaTag}>Limited Offer</Text>
      <Text heading style={{ marginBottom: 8, fontSize: 20, lineHeight: 25, fontWeight: "800", letterSpacing: -0.5, color: "#fff" }}>{data.title}</Text>
      {data.subtitle ? <Text style={{ marginBottom: 20, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: "rgba(229,231,235,0.9)" }}>{data.subtitle}</Text> : null}
      {data.buttonText ? <Text style={styles.ctaButton}>{data.buttonText}</Text> : null}
    </Pressable>
  );
}

function HowItWorks({ title = "How it works", steps }) {
  return (
    <View style={{ paddingHorizontal: 16, marginTop: 24, marginBottom: 32 }}>
      {title ? <SectionHead style={{ marginBottom: 16, paddingHorizontal: 4 }}>{title}</SectionHead> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {steps.map((step, i) => (
          <View key={idOf(step) || i} style={styles.how}>
            <View style={styles.howIcon}><Text style={{ fontSize: 18, fontWeight: "700", color: H.brand }}>{step.icon || i + 1}</Text></View>
            <View style={{ flex: 1, marginTop: 2 }}>
              <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "800", letterSpacing: -0.28, color: H.text }}>{i + 1}. {step.title}</Text>
              {step.description ? <Text style={{ marginTop: 2, fontSize: 9.5, lineHeight: 13, fontWeight: "600", color: H.sub }}>{step.description}</Text> : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function GroupDialog({ group, onClose, onPress }) {
  const [shown, setShown] = useState(group);
  if (group && group !== shown) setShown(group); // keep the content while it fades out
  const list = shown?.mappedCategories || [];
  const { width } = useWindowDimensions();
  const tile = (Math.min(width - 32, 576) - 32 - 24) / 3 - 0.1;
  return (
    <Dialog visible={Boolean(group)} onClose={onClose} style={{ padding: 0, borderWidth: 0, borderRadius: 8, maxWidth: 576 }}>
      <View style={styles.groupHead}>
        {shown?.icon ? <Media src={shown.icon} width={40} style={styles.groupIcon} /> : null}
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 17, lineHeight: 25.5, fontWeight: "700", color: H.text }}>{shown?.title}</Text>
          <Text style={{ fontSize: 12, lineHeight: 16, color: H.sub }}>{list.length} service{list.length === 1 ? "" : "s"} available</Text>
        </View>
        <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
          <Plus size={20} color={H.sub} strokeWidth={2.4} style={{ transform: [{ rotate: "45deg" }] }} />
        </Pressable>
      </View>
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 16, paddingTop: 12 }}>
        {list.map((c, i) => <PictureTile key={c.id || i} title={c.title} src={c.icon} color={PASTELS[i % PASTELS.length]} width={tile} onPress={() => onPress(c)} />)}
        {!list.length ? <Text style={{ flex: 1, paddingVertical: 40, textAlign: "center", fontWeight: "500", color: "#6a7282" }}>No services configured yet.</Text> : null}
      </ScrollView>
    </Dialog>
  );
}

function ComingSoonDialog({ category, onClose, onInterested }) {
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const [busy, run] = useAction();
  const done = category?.isInterested;
  const submit = () => {
    if (!isAuthenticated) {
      onClose();
      router.push({ pathname: "/login", params: { from: "/services" } });
      return;
    }
    run(async () => {
      const res = await hs.registerInterest(category.id, location);
      if (!res?.success) throw new Error(res?.message || "Failed to register interest");
      toast.success(res.message || "We'll let you know!");
      onInterested(category);
    });
  };
  return (
    <Dialog visible={Boolean(category)} onClose={onClose} style={{ maxWidth: 384, borderRadius: 8, alignItems: "center" }}>
      <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={{ position: "absolute", top: 16, right: 16 }}>
        <Plus size={22} color="#99a1af" strokeWidth={2.5} style={{ transform: [{ rotate: "45deg" }] }} />
      </Pressable>
      <View style={styles.soonIcon}><Plus size={32} color="#fe9a00" /></View>
      <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", textAlign: "center", color: "#101828" }}>{category?.title}</Text>
      <Text style={{ marginTop: 8, marginBottom: 24, lineHeight: 20, fontWeight: "500", textAlign: "center", color: "#6a7282" }}>
        {"We are launching this category soon in your area. Click below to show your interest, and we'll notify you!"}
      </Text>
      <HsButton title={done ? "✓ Interest Registered" : "I'm Interested!"} color={done ? "#22c55e" : H.brand} busy={busy} disabled={false} onPress={done ? undefined : submit} style={{ alignSelf: "stretch", height: 52, borderRadius: 8 }} textStyle={{ fontSize: 16 }} />
    </Dialog>
  );
}

/** Address outside every service zone, or a zone that has not opened yet. */
function NoService({ soon, image, nearest }) {
  if (soon && image) {
    return (
      <View style={{ flex: 1 }}>
        <Media src={image} contentPosition="top" style={StyleSheet.absoluteFill} />
        <Pressable onPress={changeLocation} style={styles.soonPill}><Text style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>📍 Change Location</Text></Pressable>
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: soon ? "flex-start" : "center", paddingHorizontal: 24, paddingTop: 40, paddingBottom: NAV_CLEARANCE }}>
      {soon ? (
        <>
          <LinearGradient colors={["#ff6900", "#ffb900"]} style={styles.soonArt}><Text style={{ fontSize: 60, lineHeight: 72 }}>🛠️</Text></LinearGradient>
          <Text style={styles.soonTag}>Coming Soon</Text>
          <Text heading style={[styles.bigTitle, { color: "#441306", marginTop: 16 }]}>Coming Soon to Your City</Text>
          <Text style={styles.bigText}>{"We're working hard to bring trusted home services to your doorstep. Stay tuned, or change your location to see where we're already live."}</Text>
        </>
      ) : (
        <>
          <View style={styles.pinOff}><MapPinOff size={48} color="#fb2c36" strokeWidth={1.8} /></View>
          <Text heading style={styles.bigTitle}>You are not in a service zone</Text>
          <Text style={styles.bigText}>Our doorstep home services are currently not available at your selected location. Please change your address to explore available services in active zones.</Text>
        </>
      )}
      {nearest?.name ? (
        <View style={styles.nearest}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#f54900" }} />
          <Text style={{ fontSize: 12, fontWeight: "600", color: "#314158" }}>Nearest active zone: <Text style={{ fontSize: 12, fontWeight: "700", color: "#ca3500" }}>{nearest.name}</Text> ({nearest.distanceKm} km away)</Text>
        </View>
      ) : null}
      <HsButton title="📍 Change Location" color="#f54900" onPress={changeLocation} style={{ height: 48, paddingHorizontal: 32, borderRadius: 24, marginTop: 24 }} textStyle={{ fontSize: 14 }} />
    </ScrollView>
  );
}

export default function ServicesHomeScreen() {
  const { location } = useAppLocation();
  const { isAuthenticated } = useAuth();
  const [searching, setSearching] = useState(false);
  const [group, setGroup] = useState(null);
  const [soon, setSoon] = useState(null);
  const [booking, setBooking] = useState(null);
  const [unread, setUnread] = useState(0);
  useHsCart(); // keeps the cart badge of the bottom bar right
  useHideModuleNav(searching || Boolean(group));

  const { data, setData, error, refreshing, refresh } = useLoad(
    async () => {
      const [cats, content, banners] = await Promise.all([
        hs.getCategories(location),
        hs.getHomeContent(location).catch(() => null),
        hs.getBanners(location).catch(() => null),
      ]);
      const home = content?.homeContent || {};
      return { zone: cats, categories: cats?.categories || [], home, banners: banners?.data?.length ? banners.data : home.banners || [] };
    },
    [location?.latitude, location?.longitude],
    { silent: true },
  );

  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) {
        setBooking(null);
        setUnread(0);
        return undefined;
      }
      let live = true;
      hs.getBookings({ limit: 20 })
        .then((res) => live && setBooking((res?.data || []).find((b) => b.status && !CLOSED.includes(b.status.toLowerCase()) && !b.consultantRecommendation?.submittedAt) || null))
        .catch(() => {});
      hs.getNotifications().then((res) => live && setUnread(res?.unreadCount || 0)).catch(() => {});
      return () => { live = false; };
    }, [isAuthenticated]),
  );

  const categories = data?.categories || [];
  const pick = (category) => {
    if (category.status === "coming_soon") return setSoon(category);
    if (!category.isGroupCategory) return openCategory(category);
    const mapped = category.mappedCategories || [];
    if (mapped.length !== 1) return setGroup(category);
    const only = categories.find((c) => c.id === mapped[0].id || c.slug === mapped[0].slug) || mapped[0];
    return only.status === "coming_soon" ? setSoon(only) : openCategory(only);
  };
  const interested = (category) => {
    setSoon({ ...category, isInterested: true });
    setData((d) => ({ ...d, categories: d.categories.map((c) => (c.id === category.id ? { ...c, isInterested: true } : c)) }));
  };
  const target = (item) => openTarget(item, categories, pick);

  const home = data?.home || {};
  const heads = home.sectionHeaders || {};
  const services = categories.filter((c) => c.categoryType === "service" || !c.categoryType);
  const groups = services.filter((c) => c.isGroupCategory);
  const sections = {
    banners: () => home.isBannersVisible !== false && data.banners.length > 0 && <Banners list={data.banners} />,
    categories: () => home.isCategoriesVisible !== false && (
      <>
        <Grid title={heads.sectionsTitle || "Categories"} list={groups.length ? groups : services} onPress={pick} />
        <Grid title="Products & Materials" list={categories.filter((c) => c.categoryType === "product" && c.status !== "coming_soon")} onPress={pick} />
      </>
    ),
    curated: () => home.isCuratedVisible !== false && <Reels title={heads.curatedTitle} subtitle={heads.curatedSubtitle} list={byOrder(home.curated)} onPress={target} />,
    booked: () => home.isBookedVisible !== false && <Booked title={heads.bookedTitle} list={byOrder(home.booked)} onPress={target} />,
    ctaBanner: () => home.ctaBanner?.title && <CtaBanner data={home.ctaBanner} onPress={() => target(home.ctaBanner)} />,
    howItWorks: () => home.isHowItWorksVisible !== false && home.howItWorks?.steps?.length > 0 && <HowItWorks title={home.howItWorks.title} steps={home.howItWorks.steps} />,
    bottomSection: () => {
      const b = home.bottomSection;
      if (!b || b.isVisible === false || !(b.title || b.subtitle || b.description)) return null;
      return (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16, marginTop: 8, gap: 6 }}>
          {b.title ? <SectionHead>{b.title}</SectionHead> : null}
          {b.subtitle ? <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: H.sub }}>{b.subtitle}</Text> : null}
          {b.description ? <Text style={{ fontSize: 12, lineHeight: 19.5, color: H.muted }}>{b.description}</Text> : null}
        </View>
      );
    },
  };

  let body;
  if (!data && error) body = <LoadError onRetry={refresh} />;
  else if (!data) body = <Bones shapes={[["100%", 146, 8], [110, 18], ["100%", 150, 8], [110, 18], ["100%", 175, 8]]} />;
  else if (data.zone?.outsideZone || data.zone?.isComingSoonMode) {
    body = <NoService soon={data.zone.isComingSoonMode} image={data.zone.comingSoonImage || data.zone.zone?.comingSoonImage} nearest={data.zone.nearestZone} />;
  } else {
    body = (
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}
        contentContainerStyle={{ paddingTop: 14, paddingBottom: NAV_CLEARANCE }}
      >
        {booking ? <ActiveBooking booking={booking} /> : null}
        {sectionOrder(home).map((key) => <View key={key}>{sections[key]?.() || null}</View>)}
      </ScrollView>
    );
  }

  return (
    <Screen background="#fff" statusBarStyle="dark">
      <Header unread={unread} onSearch={() => setSearching(true)} />
      {body}
      <GroupDialog group={group} onClose={() => setGroup(null)} onPress={(c) => { setGroup(null); pick(categories.find((x) => x.id === c.id) || c); }} />
      <ComingSoonDialog category={soon} onClose={() => setSoon(null)} onInterested={interested} />
      <ServicesSearch visible={searching} onClose={() => setSearching(false)} categories={categories} onCategory={pick} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { height: 54, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 4, borderBottomWidth: 1, borderBottomColor: H.border, backgroundColor: "#fff" },
  logo: { width: 36, height: 36, borderRadius: 10, marginRight: 2 },
  round: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", boxShadow: "0px 4px 12px rgba(0,0,0,0.06)" },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: "center", justifyContent: "center", backgroundColor: "#fb2c36" },
  active: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 12, marginBottom: 16, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: "#e5e7eb", backgroundColor: "#fff" },
  activeIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: "rgba(255,106,0,0.1)", alignItems: "center", justifyContent: "center" },
  activeStatus: { fontSize: 8, lineHeight: 12, fontWeight: "700", textTransform: "capitalize", color: H.brand, backgroundColor: "rgba(255,106,0,0.05)", paddingHorizontal: 6, borderRadius: 4 },
  banner: { marginHorizontal: 12, marginBottom: 12, borderRadius: 8, overflow: "hidden", backgroundColor: H.card },
  bannerLabel: { position: "absolute", bottom: 12, left: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(0,0,0,0.6)" },
  dots: { position: "absolute", bottom: 10, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  section: { paddingHorizontal: 12, marginVertical: 8 },
  bleed: { marginHorizontal: -12 },
  reel: { width: 124, height: 175, borderRadius: 8, borderWidth: 1, borderColor: H.border, overflow: "hidden", backgroundColor: "#e5e7eb" },
  reelText: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 20 },
  bookedImage: { width: 124, height: 124, borderRadius: 8, borderWidth: 1, borderColor: H.border, overflow: "hidden", backgroundColor: "#f9fafb" },
  off: { position: "absolute", top: 0, left: 0, paddingHorizontal: 10, paddingVertical: 4, borderBottomRightRadius: 8, overflow: "hidden", fontSize: 9, lineHeight: 13.5, fontWeight: "700", color: "#fff", backgroundColor: "#0F8A5F" },
  cta: { minHeight: 220, margin: 16, padding: 24, borderRadius: 8, overflow: "hidden", backgroundColor: "#000", alignItems: "flex-start", justifyContent: "flex-end" },
  ctaTag: { marginBottom: 16, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, overflow: "hidden", fontSize: 10.5, fontWeight: "800", letterSpacing: 0.26, textTransform: "uppercase", color: "#fff", backgroundColor: "#E05206" },
  ctaButton: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8, overflow: "hidden", fontSize: 13, fontWeight: "800", color: "#000", backgroundColor: "#fff" },
  how: { width: "48%", flexGrow: 1, flexDirection: "row", gap: 12, padding: 12, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  howIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,106,0,0.08)", alignItems: "center", justifyContent: "center" },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: H.border },
  groupIcon: { width: 40, height: 40, borderRadius: 8, borderWidth: 1, borderColor: H.border },
  soonIcon: { width: 64, height: 64, borderRadius: 32, marginBottom: 16, backgroundColor: "#fffbeb", alignItems: "center", justifyContent: "center" },
  soonPill: { position: "absolute", top: 12, right: 12, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.4)", backgroundColor: "#f54900" },
  soonArt: { width: 112, height: 112, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  soonTag: { marginTop: 24, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: "hidden", fontSize: 11, fontWeight: "700", letterSpacing: 0.55, textTransform: "uppercase", color: "#9f2d00", backgroundColor: "#ffedd4" },
  pinOff: { width: 96, height: 96, borderRadius: 32, marginBottom: 24, borderWidth: 1, borderColor: "#ffe2e2", backgroundColor: "#fef2f2", alignItems: "center", justifyContent: "center" },
  bigTitle: { fontSize: 24, lineHeight: 32, fontWeight: "800", letterSpacing: -0.6, textAlign: "center", color: "#0f172b" },
  bigText: { marginTop: 12, lineHeight: 22.75, fontWeight: "500", textAlign: "center", color: "#62748e" },
  nearest: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 24, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#fff7ed" },
});
