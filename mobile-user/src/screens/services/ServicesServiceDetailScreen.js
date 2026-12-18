// One service (web PremiumServiceDetailPage). The web gives a plain service no way to be added
// from here; this page has an "Add to cart" bar for it.
import { router, useLocalSearchParams } from "expo-router";
import { CircleAlert, Star } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs, { buildCartItem } from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { Bones, CheckoutBar, Cover, CoverBack, H, HsButton, hsBack, LoadError, sentence } from "../../components/services/ui";
import { Screen, Text, toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { packageLine, packageOf, toService } from "./catalog";
import { PackageList } from "./PackageParts";
import { applyRules, durationPrice, durationText } from "./pricing";
import ServiceBlocks from "./ServiceBlocks";
import { CustomFields, Durations, OptionGroups, Plans, Variants } from "./ServiceOptions";
import useHsCart from "./useHsCart";

function slidesOf(service, blocks) {
  const banners = blocks.find((b) => b.blockType === "banner_slider" && b.isVisible)?.data?.banners;
  if (banners?.length) return banners.map((b) => (typeof b === "object" ? b : { url: b }));
  const list = [service.images, service.gallery].find((x) => x?.length) || [service.bannerImage || service.image || service.iconUrl || service.icon];
  return list.map((url) => ({ url }));
}

function Slider({ slides }) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const many = slides.length > 1;
  useEffect(() => {
    if (!many) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), 3000);
    return () => clearInterval(timer);
  }, [many, slides.length]);
  const slide = slides[index % slides.length];
  return (
    <Cover src={slide?.url} height={180 + insets.top} dim={false}>
      {slide?.title ? <View style={styles.slideTitle}><Text style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>{slide.title}</Text></View> : null}
      {many ? (
        <View style={styles.dots}>
          {slides.map((_, i) => <Pressable key={i} hitSlop={8} accessibilityLabel={`Go to slide ${i + 1}`} onPress={() => setIndex(i)} style={{ height: 6, borderRadius: 3, width: index === i ? 32 : 8, backgroundColor: index === i ? H.brand : "rgba(255,255,255,0.4)" }} />)}
        </View>
      ) : null}
    </Cover>
  );
}

export default function ServicesServiceDetailScreen() {
  const { id } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const cart = useHsCart();
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const [answers, setAnswers] = useState({});
  const [minutes, setMinutes] = useState(null);
  const [scrolled, setScrolled] = useState(false);

  const { data, error, refreshing, refresh } = useLoad(async () => {
    const res = await hs.getServiceDetails(id, location).catch((err) => {
      if (err.status === 404 || err.status === 400) return null;
      throw err;
    });
    if (!res?.service) return { missing: true };
    const consult = res.service.serviceType === "image_base"
      ? (await hs.getConsultantPage(res.service.categoryId?._id || res.service.categoryId, location).catch(() => null))?.consultation
      : null;
    return { service: toService(res.service), variants: res.variants || [], fields: (res.fields || []).filter((f) => f.showToUser !== false), rules: res.pricingRules || [], blocks: res.pageBlocks || [], consult };
  }, [id, location?.latitude, location?.longitude], { silent: true });

  const service = data?.service;
  const slides = useMemo(() => (service ? slidesOf(service, data.blocks) : []), [service, data]);

  if (!service) {
    return (
      <Screen background="#fff" statusBarStyle="dark" edges={[]}>
        {!data && error ? <LoadError onRetry={refresh} /> : !data ? (
          <Bones style={{ padding: 0 }} shapes={[["100%", 180, 0], ["70%", 24], ["45%", 16], ["92%", 120, 14]]} />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
            <Text heading style={{ fontSize: 20, fontWeight: "600", color: H.text }}>Service not available</Text>
            <Text style={{ textAlign: "center", color: H.sub }}>It may not be offered at your location.</Text>
            <HsButton title="Back to services" onPress={() => hsBack()} />
          </View>
        )}
        <CoverBack size={28} />
      </Screen>
    );
  }

  const { variants, fields, rules, blocks, consult } = data;
  const type = service.serviceType;
  const category = typeof service.categoryId === "object" ? service.categoryId : undefined;
  const groups = type === "package_base" ? service.serviceGroups || [] : [];
  const packages = type === "package_base" && !groups.length && !variants.length ? (service.packages || []).map((pack) => ({ pack, service })) : [];
  const plans = type === "subscription_base" ? service.packages || [] : [];
  const duration = minutes || Number(service.minimumMinutes) || 30;
  // Options, variants, packages and plans go to the cart one by one; everything else is added whole.
  const whole = !groups.length && !variants.length && !packages.length && !plans.length && !service.notPricedForZone && (type !== "image_base" || consult?.available);
  const plain = buildCartItem(service, category);
  const start = type === "minute_base" ? durationPrice(service, duration) : type === "image_base" ? Number(consult?.fee) || 0 : type === "dynamic_base" ? 0 : plain.price;
  const price = applyRules(start, rules, answers);
  const lines = cart.linesFor(service.id);

  const requireLogin = () => {
    if (!isAuthenticated) router.push({ pathname: "/login", params: { from: `/services/service/${id}` } });
    return !isAuthenticated;
  };
  const lineNamed = (title) => cart.lineNamed(service.id, title);

  const stepVariant = (variant, by, line) => {
    if (requireLogin()) return;
    if (line) cart.setCount(line, (line.serviceCount || 1) + by, String(variant._id || variant.id));
    else cart.addVariant(service, category, variant);
  };
  // A whole package and loose options of one service cannot sit in the cart together.
  const stepOption = async (item, by) => {
    if (requireLogin()) return;
    const key = `group:${item.title}`;
    const line = lineNamed(item.title);
    if (line) {
      cart.setCount(line, (line.serviceCount || 1) + by, key);
      return;
    }
    const isOption = (l) => l.isGroupSubItem || groups.some((g) => g.items?.some((x) => x.title === l.title));
    if (lines.some((l) => !isOption(l)) && !(await cart.removeService(service.id))) return;
    const originalPrice = item.originalPrice || item.price;
    cart.addLine(key, { ...plain, title: item.title, price: item.price, unitPrice: item.price, originalPrice, isGroupSubItem: true, card: { ...plain.card, title: item.title, price: item.price, originalPrice, description: item.description || "" } });
  };
  const choosePlan = async (plan) => {
    if (requireLogin()) return;
    if (lines.length && !(await cart.removeService(service.id))) return;
    if (await cart.addLine(plan.title, packageLine(plain, service, plan, {}))) toast.success(`${plan.title} added to cart!`);
  };
  const addWhole = async () => {
    if (requireLogin()) return;
    const missing = fields.find((f) => f.isRequired && !answers[f.name]);
    if (missing) {
      toast.error(`Please fill out required field: ${missing.label}`);
      return;
    }
    const dynamicFields = fields.filter((f) => answers[f.name] !== undefined && answers[f.name] !== "").map((f) => ({ fieldId: f._id || f.id, name: f.name, label: f.label || f.name, value: answers[f.name] }));
    const line = { ...plain, price, unitPrice: price, originalPrice: plain.originalPrice && plain.originalPrice > price ? plain.originalPrice : price, dynamicFields };
    if (type === "minute_base") {
      dynamicFields.push({ name: "Duration", label: "Duration", value: `${duration} Minutes` });
      line.card = { ...line.card, duration: `${duration} Minutes` };
    }
    line.card = { ...line.card, price, originalPrice: line.originalPrice };
    // The same service with other answers or another duration replaces the earlier choice.
    if (lines.length && (dynamicFields.length || rules.length) && !(await cart.removeService(service.id))) return;
    if (await cart.addLine(service.id, line)) {
      toast.success("Added to cart");
      router.push("/services/cart");
    }
  };

  // A plain service already in the cart shows the cart instead of being added twice.
  const canAdd = whole && !(lines.length && !fields.length && type !== "minute_base") && (price > 0 || service.isPriceDisclosed === false);
  return (
    <Screen background="#fff" statusBarStyle={scrolled ? "dark" : "light"} edges={[]}>
      <ScrollView scrollEventThrottle={100} onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 150)} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} progressViewOffset={insets.top} />} contentContainerStyle={{ paddingBottom: 32 + (canAdd || cart.count ? 0 : insets.bottom) }}>
        <Slider slides={slides} />
        <View style={{ padding: 14, paddingTop: 16 }}>
          <Text heading style={{ fontSize: 16, lineHeight: 20, fontWeight: "600", letterSpacing: -0.4, color: H.text }}>{sentence(service.title)}</Text>
          {service.rating > 0 || service.reviewCount > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
              {service.rating > 0 ? <><Star size={14} color="#ffb900" fill="#ffb900" /><Text style={{ fontWeight: "600", color: H.text }}>{service.rating}</Text></> : null}
              {service.reviewCount > 0 ? <Text style={{ fontWeight: "600", color: H.sub }}>({service.reviewCount} reviews)</Text> : null}
            </View>
          ) : null}
          {service.description ? <Text style={{ marginTop: 12, lineHeight: 22.75, color: H.sub }}>{service.description}</Text> : null}
          {service.notPricedForZone || (type === "image_base" && !consult?.available) ? (
            <View style={styles.alert}>
              <CircleAlert size={16} color="#e7000b" />
              <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#c10007" }}>
                {service.notPricedForZone ? "This service isn't priced for your zone yet. Please contact support or check back later." : "Consultation booking is not available in your area yet."}
              </Text>
            </View>
          ) : null}
          {groups.length ? <OptionGroups groups={groups} lineNamed={lineNamed} busyId={cart.busyId} onStep={stepOption} /> : null}
          {variants.length ? <Variants service={service} variants={variants} lineNamed={lineNamed} busyId={cart.busyId} onStep={stepVariant} /> : null}
          {type === "minute_base" ? <Durations service={service} value={duration} onChange={setMinutes} /> : null}
          {packages.length ? <PackageList entries={packages} category={category} cart={cart} requireLogin={requireLogin} /> : null}
          {plans.length ? <Plans plans={plans} isAdded={(p) => lines.some((l) => packageOf(l) === p.title)} busyId={cart.busyId} onSelect={choosePlan} /> : null}
          {whole && fields.length ? <CustomFields fields={fields} answers={answers} onAnswer={(name, value) => setAnswers((a) => ({ ...a, [name]: value }))} /> : null}
          {blocks.length ? <View style={{ gap: 24, marginTop: 24 }}><ServiceBlocks blocks={blocks} service={service} /></View> : null}
        </View>
      </ScrollView>
      <CoverBack size={28} scrolled={scrolled} />
      {canAdd ? (
        <CheckoutBar
          total={service.isPriceDisclosed === false ? 0 : price}
          originalTotal={plain.originalPrice}
          title={type === "image_base" ? "Book Consultation" : "Add to cart"}
          note={service.isPriceDisclosed === false ? "Price is set after the visit" : type === "minute_base" ? durationText(duration) : undefined}
          busy={cart.busyId === service.id}
          onPress={addWhole}
        />
      ) : cart.count ? (
        <CheckoutBar total={cart.total} originalTotal={cart.originalTotal} note={`${cart.count} item${cart.count === 1 ? "" : "s"} in cart`} onPress={() => router.push("/services/cart")} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  slideTitle: { position: "absolute", left: 20, bottom: 40, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(0,0,0,0.6)" },
  dots: { position: "absolute", left: 20, bottom: 16, flexDirection: "row", gap: 6 },
  alert: { flexDirection: "row", gap: 8, marginTop: 20, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: "#fef2f2" },
});
