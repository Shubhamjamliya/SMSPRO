// Web Quick Home (/quick/home): search, category rail and a product grid near the user.
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Search, ShoppingCart } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { EmptyState, Loader, Page, PrimaryButton, Section, SLATE, rupees, useLoad } from "../../components/kit";
import { useAppLocation } from "../../context/LocationContext";
import quick from "../../api/quick";
import ProductTile from "./ProductTile";
import useQuickCart from "./useQuickCart";

export const categoryName = (c) => c?.name || c?.title || "Category";
export const categoryImage = (c) => c?.image || c?.icon || c?.imageUrl || "";

export function CategoryRail({ categories }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
      {categories.map((c) => (
        <Pressable key={c._id || c.id} style={styles.cat} onPress={() => router.push(`/quick/category/${c._id || c.id}`)}>
          <AppImage placeholderType="none" src={categoryImage(c)} style={styles.catImg} />
          <Text style={styles.catName} numberOfLines={2}>{categoryName(c)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export default function QuickHomeScreen() {
  const { location } = useAppLocation();
  const cart = useQuickCart();
  const { data, loading, refreshing, refresh } = useLoad(
    async () => {
      const [cats, prods] = await Promise.all([
        quick.getCategories().catch(() => null),
        quick.getProducts({ limit: 40 }, location),
      ]);
      return { categories: cats?.results || [], products: prods?.result?.items || [] };
    },
    [location?.latitude, location?.longitude],
  );

  const footer =
    cart.count > 0 ? (
      <PrimaryButton title={`View cart · ${cart.count} item${cart.count === 1 ? "" : "s"} · ${rupees(cart.total)}`} onPress={() => router.push("/quick/cart")} />
    ) : null;

  return (
    <Page
      title="Groceries"
      backTo="/"
      refreshing={refreshing}
      onRefresh={refresh}
      footer={footer}
      right={
        <Pressable hitSlop={8} onPress={() => router.push("/quick/cart")}>
          <ShoppingCart size={22} color={SLATE[900]} />
        </Pressable>
      }
    >
      <Pressable style={styles.search} onPress={() => router.push("/quick/search")}>
        <Search size={18} color={SLATE[500]} />
        <Text style={{ color: SLATE[500] }}>Search for groceries…</Text>
      </Pressable>
      <View style={{ flexDirection: "row", gap: 18, marginTop: 6 }}>
        <Text style={styles.link} onPress={() => router.push("/quick/orders")}>My orders</Text>
        <Text style={styles.link} onPress={() => router.push("/quick/wishlist")}>Wishlist</Text>
      </View>
      {loading && !data ? (
        <Loader />
      ) : (
        <>
          {data?.categories?.length ? (
            <Section title="Shop by category" action={<Text style={styles.link} onPress={() => router.push("/quick/categories")}>See all</Text>}>
              <CategoryRail categories={data.categories} />
            </Section>
          ) : null}
          <Section title="Near you">
            {data?.products?.length ? (
              <View style={styles.grid}>
                {data.products.map((p) => (
                  <ProductTile key={p._id || p.id} product={p} cart={cart} />
                ))}
              </View>
            ) : (
              <EmptyState title="No products available" detail="Nothing is deliverable to your location yet." />
            )}
          </Section>
        </>
      )}
    </Page>
  );
}

export const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderWidth: 1, borderColor: SLATE[200], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  cat: { width: 76, alignItems: "center" },
  catImg: { width: 64, height: 64, borderRadius: 16, backgroundColor: SLATE[100] },
  catName: { fontSize: 11, fontWeight: "600", color: SLATE[800], textAlign: "center", marginTop: 6 },
  link: { color: "#0C831F", fontWeight: "700", fontSize: 13 },
});
