// A brand and its services (web BrandPage).
import { router, useLocalSearchParams } from "expo-router";
import { ShieldCheck, Star } from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { Bones, CheckoutBar, Cover, CoverBack, H, HsButton, hsBack, idOf, LoadError, Note, ServiceCard } from "../../components/services/ui";
import { Screen, Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { toService } from "./catalog";
import { useAddService } from "./ServicesCategoryScreen";

const Chip = ({ icon: Icon, children }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: H.border, backgroundColor: H.card }}>
    <Icon size={13} color={H.brand} />
    <Text style={{ fontSize: 12, fontWeight: "600", color: H.text }}>{children}</Text>
  </View>
);

export default function ServicesBrandScreen() {
  const { slug } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { location } = useAppLocation();
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const res = await hs.getBrandBySlug(slug, location).catch((err) => {
      if (err.status === 404) return null;
      throw err;
    });
    const brand = res?.brand || res?.data;
    if (!brand) return { missing: true };
    const list = await hs.getServices({ brandId: idOf(brand) }, location);
    return { brand, services: (list?.services || []).map(toService) };
  }, [slug, location?.latitude, location?.longitude], { silent: true });
  const brand = data?.brand;
  const { cart, cardProps } = useAddService(undefined, brand);

  if (!brand) {
    return (
      <Screen background="#fff" statusBarStyle="dark" edges={[]}>
        {!data && error ? <LoadError onRetry={refresh} /> : !data ? <Bones style={{ padding: 0 }} shapes={[["100%", 300, 0], ["60%", 28], ["92%", 60]]} /> : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>
            <Text heading style={{ fontSize: 20, fontWeight: "600", color: H.text }}>Brand not available</Text>
            <HsButton title="Back to services" onPress={() => hsBack()} />
          </View>
        )}
        <CoverBack />
      </Screen>
    );
  }
  return (
    <Screen background="#fff" statusBarStyle="light" edges={[]}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} progressViewOffset={insets.top} />} contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}>
        <Cover src={brand.bannerImage || brand.icon || brand.iconUrl} height={292} />
        <View style={{ gap: 12, padding: 16, paddingTop: 20 }}>
          <Text heading style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", color: H.text }}>{brand.title || brand.name}</Text>
          {brand.description ? <Text style={{ lineHeight: 22, color: H.sub }}>{brand.description}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {brand.rating > 0 ? <Chip icon={Star}>{brand.rating}</Chip> : null}
            <Chip icon={ShieldCheck}>Verified</Chip>
          </View>
          <Text heading style={{ marginTop: 16, fontSize: 18, fontWeight: "600", color: H.text }}>All services</Text>
          <View style={{ gap: 16 }}>{data.services.map((s) => <ServiceCard key={s.id} {...cardProps(s)} />)}</View>
          {!data.services.length ? <Note>No services available from this brand right now.</Note> : null}
        </View>
      </ScrollView>
      <CoverBack />
      {cart.count ? <CheckoutBar total={cart.total} originalTotal={cart.originalTotal} onPress={() => router.push("/services/cart")} /> : null}
    </Screen>
  );
}
