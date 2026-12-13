// Web PremiumCategoryPage (/services/category/:slug): sub-category chips and the category's
// services with add / quantity controls and a sticky cart bar.
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Minus, Plus, Star } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { Card, Chips, EmptyState, Loader, Page, PrimaryButton, SLATE, rupees, useLoad, useModuleTheme } from "../../components/kit";
import { useAppLocation } from "../../context/LocationContext";
import { useAuth } from "../../context/AuthContext";
import hs from "../../api/homeservice";
import useHsCart from "./useHsCart";

const priceOf = (s) => {
  const base = Number(s.basePrice || s.price || 0);
  const disc = Number(s.discountPrice);
  return disc > 0 && disc < base ? { price: disc, mrp: base } : { price: base || disc || 0, mrp: null };
};

function ServiceCard({ service, category, cart }) {
  const theme = useModuleTheme();
  const { isAuthenticated } = useAuth();
  const line = cart.lineFor(service.id);
  const busy = cart.busyId === service.id || (line && cart.busyId === (line._id || line.id));
  const { price, mrp } = priceOf(service);

  const add = () => {
    if (!isAuthenticated) return router.push({ pathname: "/login", params: { from: `/services/category/${category.slug}` } });
    cart.add(service, category);
  };

  return (
    <Card style={styles.card} onPress={() => router.push(`/services/service/${service.id}`)}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.title} numberOfLines={2}>{service.title}</Text>
        {service.rating ? (
          <View style={styles.rating}>
            <Star size={12} color="#F59E0B" fill="#F59E0B" />
            <Text style={styles.ratingText}>{service.rating}{service.reviewCount ? ` (${service.reviewCount})` : ""}</Text>
          </View>
        ) : null}
        <View style={styles.priceRow}>
          <Text style={styles.price}>{service.isPriceDisclosed === false ? "Quote on visit" : rupees(price)}</Text>
          {mrp ? <Text style={styles.mrp}>{rupees(mrp)}</Text> : null}
        </View>
        {service.description ? <Text style={styles.desc} numberOfLines={2}>{service.description}</Text> : null}
      </View>
      <View style={{ alignItems: "center", gap: 8 }}>
        <AppImage placeholderType="none" src={service.icon || service.image} style={styles.img} />
        {line ? (
          <View style={[styles.stepper, { borderColor: theme.primary }]}>
            <Pressable hitSlop={6} disabled={busy} onPress={() => cart.setCount(line, (line.serviceCount || 1) - 1)}>
              <Minus size={16} color={theme.primary} />
            </Pressable>
            <Text style={[styles.qty, { color: theme.primary }]}>{line.serviceCount || 1}</Text>
            <Pressable hitSlop={6} disabled={busy} onPress={() => cart.setCount(line, (line.serviceCount || 1) + 1)}>
              <Plus size={16} color={theme.primary} />
            </Pressable>
          </View>
        ) : (
          <Pressable disabled={busy} onPress={add} style={[styles.addBtn, { borderColor: theme.primary }, busy && { opacity: 0.5 }]}>
            <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 13 }}>ADD</Text>
          </Pressable>
        )}
      </View>
    </Card>
  );
}

export default function ServicesCategoryScreen() {
  const { slug } = useLocalSearchParams();
  const { location } = useAppLocation();
  const cart = useHsCart();
  const [sub, setSub] = useState("all");
  const coords = { latitude: location?.latitude, longitude: location?.longitude };

  const { data, loading, refreshing, refresh } = useLoad(
    async () => {
      const cats = await hs.getCategories(coords);
      const category = (cats?.categories || []).find((c) => c.slug === slug);
      if (!category) return { category: null, subs: [], services: [] };
      const [subs, services] = await Promise.all([
        hs.getSubCategories(category.id).catch(() => null),
        hs.getServices({ categoryId: category.id }, coords),
      ]);
      return {
        category,
        subs: subs?.subCategories || [],
        services: (services?.services || []).map((s, i) => ({ ...s, id: s.id || s._id || `s-${i}` })),
      };
    },
    [slug, coords.latitude, coords.longitude],
  );

  const category = data?.category;
  const subs = data?.subs || [];
  const services = useMemo(() => {
    const all = data?.services || [];
    if (sub === "all") return all;
    return all.filter((s) => String(s.subCategoryId?._id || s.subCategoryId?.id || s.subCategoryId || "") === sub);
  }, [data, sub]);

  const footer =
    cart.count > 0 ? (
      <PrimaryButton title={`View cart · ${cart.count} item${cart.count === 1 ? "" : "s"} · ${rupees(cart.total)}`} onPress={() => router.push("/services/cart")} />
    ) : null;

  return (
    <Page title={category?.title || "Services"} backTo="/services" refreshing={refreshing} onRefresh={refresh} footer={footer}>
      {loading && !data ? (
        <Loader />
      ) : !category ? (
        <EmptyState title="Category not found" detail="It may not be available in your area." />
      ) : (
        <>
          {subs.length > 0 ? (
            <Chips
              style={{ marginBottom: 14 }}
              value={sub}
              onChange={setSub}
              options={[{ value: "all", label: "All" }, ...subs.map((s) => ({ value: String(s._id || s.id), label: s.title || s.name }))]}
            />
          ) : null}
          {services.length === 0 ? (
            <EmptyState title="No services here yet" detail="Try another sub-category." />
          ) : (
            <View style={{ gap: 10 }}>
              {services.map((s) => (
                <ServiceCard key={s.id} service={s} category={category} cart={cart} />
              ))}
            </View>
          )}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12 },
  title: { fontSize: 15, fontWeight: "700", color: SLATE[900] },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  ratingText: { fontSize: 12, color: SLATE[500] },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 6 },
  price: { fontSize: 15, fontWeight: "800", color: SLATE[900] },
  mrp: { fontSize: 12, color: SLATE[400], textDecorationLine: "line-through" },
  desc: { fontSize: 12, color: SLATE[500], marginTop: 6 },
  img: { width: 88, height: 88, borderRadius: 12 },
  addBtn: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 22, paddingVertical: 6, backgroundColor: "#fff" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#fff" },
  qty: { fontSize: 14, fontWeight: "800", minWidth: 14, textAlign: "center" },
});
