// Web PremiumServiceDetailPage (/services/service/:id): service info with its variants, each
// added to the cart as its own line. The web's package and consultation sections are switched
// off in the current web release, so they are not ported.
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Minus, Plus, Star } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { Card, EmptyState, Loader, Page, PrimaryButton, Section, SLATE, rupees, useLoad, useModuleTheme } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import hs from "../../api/homeservice";
import useHsCart from "./useHsCart";

function Stepper({ line, busy, onChange, theme }) {
  return (
    <View style={[styles.stepper, { borderColor: theme.primary }]}>
      <Pressable hitSlop={6} disabled={busy} onPress={() => onChange((line.serviceCount || 1) - 1)}>
        <Minus size={16} color={theme.primary} />
      </Pressable>
      <Text style={[styles.qty, { color: theme.primary }]}>{line.serviceCount || 1}</Text>
      <Pressable hitSlop={6} disabled={busy} onPress={() => onChange((line.serviceCount || 1) + 1)}>
        <Plus size={16} color={theme.primary} />
      </Pressable>
    </View>
  );
}

export default function ServicesServiceDetailScreen() {
  const { id } = useLocalSearchParams();
  const theme = useModuleTheme();
  const { isAuthenticated } = useAuth();
  const cart = useHsCart();
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const res = await hs.getServiceDetails(id);
    if (!res?.service) return null;
    return { service: { ...res.service, id: res.service.id || res.service._id || id }, variants: res.variants || [] };
  }, [id]);

  const service = data?.service;
  const variants = [...(data?.variants || [])].sort((a, b) => (Number(a.extraPrice) || 0) - (Number(b.extraPrice) || 0));
  const requireLogin = () => router.push({ pathname: "/login", params: { from: `/services/service/${id}` } });

  const footer =
    cart.count > 0 ? (
      <PrimaryButton title={`View cart · ${cart.count} item${cart.count === 1 ? "" : "s"} · ${rupees(cart.total)}`} onPress={() => router.push("/services/cart")} />
    ) : null;

  const base = Number(service?.basePrice || service?.price || 0);
  const disc = Number(service?.discountPrice);
  const price = disc > 0 && disc < base ? disc : base || disc || 0;
  const plainLine = service ? cart.lineFor(service.id) : null;

  return (
    <Page title={service?.title || "Service"} backTo="/services" refreshing={refreshing} onRefresh={refresh} footer={footer}>
      {loading && !data ? (
        <Loader />
      ) : !service?.title ? (
        <EmptyState title="Service not found" detail="It may not be available in your area." />
      ) : (
        <>
          {service.bannerImage || service.image || service.icon ? (
            <AppImage placeholderType="none" src={service.bannerImage || service.image || service.icon} style={styles.hero} />
          ) : null}
          <Text style={styles.title}>{service.title}</Text>
          {service.rating ? (
            <View style={styles.rating}>
              <Star size={13} color="#F59E0B" fill="#F59E0B" />
              <Text style={{ fontSize: 12, color: SLATE[500] }}>{service.rating}{service.reviewCount ? ` (${service.reviewCount})` : ""}</Text>
            </View>
          ) : null}
          {service.description ? <Text style={styles.desc}>{service.description}</Text> : null}

          {variants.length > 0 ? (
            <Section title="Choose an option">
              <View style={{ gap: 10 }}>
                {variants.map((v) => {
                  const key = String(v._id || v.id);
                  const line = cart.variantLine(service, v);
                  const busy = cart.busyId === key || (line && cart.busyId === (line._id || line.id));
                  return (
                    <Card key={key} style={styles.row}>
                      <AppImage placeholderType="none" src={v.iconUrl || v.image || service.icon} style={styles.vImg} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.vTitle} numberOfLines={2}>{v.title}</Text>
                        <Text style={styles.vPrice}>{rupees(v.extraPrice || 0)}</Text>
                      </View>
                      {line ? (
                        <Stepper line={line} busy={busy} theme={theme} onChange={(n) => cart.setCount(line, n)} />
                      ) : (
                        <Pressable
                          disabled={busy}
                          onPress={() => (isAuthenticated ? cart.addVariant(service, service.categoryId, v) : requireLogin())}
                          style={[styles.addBtn, { borderColor: theme.primary }, busy && { opacity: 0.5 }]}
                        >
                          <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 13 }}>ADD</Text>
                        </Pressable>
                      )}
                    </Card>
                  );
                })}
              </View>
            </Section>
          ) : (
            <Card style={[styles.row, { marginTop: 16 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.vPrice}>{service.isPriceDisclosed === false ? "Quote on visit" : rupees(price)}</Text>
              </View>
              {plainLine ? (
                <Stepper line={plainLine} busy={cart.busyId === (plainLine._id || plainLine.id)} theme={theme} onChange={(n) => cart.setCount(plainLine, n)} />
              ) : (
                <Pressable
                  disabled={cart.busyId === service.id}
                  onPress={() => (isAuthenticated ? cart.add(service, service.categoryId) : requireLogin())}
                  style={[styles.addBtn, { borderColor: theme.primary }]}
                >
                  <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 13 }}>ADD</Text>
                </Pressable>
              )}
            </Card>
          )}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { width: "100%", height: 180, borderRadius: 16, marginBottom: 14 },
  title: { fontSize: 20, fontWeight: "800", color: SLATE[900] },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  desc: { fontSize: 13, color: SLATE[600], marginTop: 10, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  vImg: { width: 56, height: 56, borderRadius: 10 },
  vTitle: { fontSize: 14, fontWeight: "700", color: SLATE[900] },
  vPrice: { fontSize: 15, fontWeight: "800", color: SLATE[900], marginTop: 2 },
  addBtn: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 22, paddingVertical: 6, backgroundColor: "#fff" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#fff" },
  qty: { fontSize: 14, fontWeight: "800", minWidth: 14, textAlign: "center" },
});
