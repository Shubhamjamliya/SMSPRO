// Web CategoriesPage, CategoryProductsPage, SearchPage, ProductDetailPage and WishlistPage (/quick/*).
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Heart, Minus, Plus } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { Card, Chips, EmptyState, Field, Loader, Page, PrimaryButton, Section, SLATE, rupees, useLoad, useModuleTheme } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import quick, { priceOf, variantKeyOf } from "../../api/quick";
import ProductTile from "./ProductTile";
import useQuickCart from "./useQuickCart";
import { categoryImage, categoryName, styles as homeStyles } from "./QuickHomeScreen";

function CartBar({ cart }) {
  return cart.count > 0 ? (
    <PrimaryButton title={`View cart · ${cart.count} item${cart.count === 1 ? "" : "s"} · ${rupees(cart.total)}`} onPress={() => router.push("/quick/cart")} />
  ) : null;
}

function Grid({ products, cart }) {
  return products.length === 0 ? (
    <EmptyState title="No products found" detail="Try another category or search." />
  ) : (
    <View style={homeStyles.grid}>
      {products.map((p) => (
        <ProductTile key={p._id || p.id} product={p} cart={cart} />
      ))}
    </View>
  );
}

export function QuickCategoriesScreen() {
  const { data, loading, refreshing, refresh } = useLoad(async () => (await quick.getCategories())?.results || []);
  return (
    <Page title="Categories" backTo="/quick" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? (
        <Loader />
      ) : (
        <View style={homeStyles.grid}>
          {(data || []).map((c) => (
            <Pressable key={c._id || c.id} style={styles.catCard} onPress={() => router.push(`/quick/category/${c._id || c.id}`)}>
              <AppImage placeholderType="none" src={categoryImage(c)} style={styles.catImg} />
              <Text style={styles.catName} numberOfLines={2}>{categoryName(c)}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Page>
  );
}

export function QuickCategoryScreen() {
  const { id } = useLocalSearchParams();
  const { location } = useAppLocation();
  const cart = useQuickCart();
  const { data, loading, refreshing, refresh } = useLoad(
    async () => {
      const [cats, prods] = await Promise.all([
        quick.getCategories().catch(() => null),
        quick.getProducts({ categoryId: id, limit: 60 }, location),
      ]);
      const find = (list) => (list || []).reduce((hit, c) => hit || (String(c._id || c.id) === String(id) ? c : find(c.children || c.subcategories)), null);
      return { category: find(cats?.results), products: prods?.result?.items || [] };
    },
    [id, location?.latitude, location?.longitude],
  );
  return (
    <Page title={categoryName(data?.category)} backTo="/quick" refreshing={refreshing} onRefresh={refresh} footer={<CartBar cart={cart} />}>
      {loading && !data ? <Loader /> : <Grid products={data?.products || []} cart={cart} />}
    </Page>
  );
}

export function QuickSearchScreen() {
  const params = useLocalSearchParams();
  const { location } = useAppLocation();
  const cart = useQuickCart();
  const [text, setText] = useState(String(params.q || ""));
  const [term, setTerm] = useState(text);
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);
  const { data, loading } = useLoad(
    async () => (term ? (await quick.getProducts({ search: term, limit: 60 }, location))?.result?.items || [] : []),
    [term, location?.latitude, location?.longitude],
  );
  return (
    <Page title="Search" backTo="/quick" footer={<CartBar cart={cart} />}>
      <Field placeholder="Search for groceries…" value={text} onChangeText={setText} autoFocus returnKeyType="search" />
      <View style={{ marginTop: 12 }}>
        {!term ? null : loading && !data ? <Loader /> : <Grid products={data || []} cart={cart} />}
      </View>
    </Page>
  );
}

export function QuickProductScreen() {
  const { id } = useLocalSearchParams();
  const theme = useModuleTheme();
  const { isAuthenticated } = useAuth();
  const cart = useQuickCart();
  const { data: p, loading } = useLoad(async () => (await quick.getProduct(id))?.result, [id]);
  const [variantKey, setVariantKey] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    quick
      .getWishlist({ idsOnly: true })
      .then((res) => setSaved((res?.result?.products || []).some((e) => String(e.productId) === String(id))))
      .catch(() => {});
  }, [id, isAuthenticated]);

  const toggleSaved = async () => {
    if (!isAuthenticated) return router.push({ pathname: "/login", params: { from: `/quick/product/${id}` } });
    setSaved((v) => !v);
    try {
      await quick.toggleWishlist({ productId: id });
    } catch {
      setSaved((v) => !v);
      toast.error("Could not update your wishlist.");
    }
  };

  const variants = Array.isArray(p?.variants) ? p.variants : [];
  const variant = variants.find((v) => variantKeyOf(v) === variantKey) || variants[0] || null;
  const { price, mrp } = priceOf(variant || p || {});
  const stock = variant ? Number(variant.stock) : Number(p?.stock);
  const line = p ? cart.lineFor(p._id || p.id, variant) : null;
  const busy = Boolean(cart.busyKey) && p && String(cart.busyKey).startsWith(String(p._id || p.id));

  const add = async () => {
    if (!isAuthenticated) return router.push({ pathname: "/login", params: { from: `/quick/product/${id}` } });
    await cart.add(p, variant);
  };

  return (
    <Page
      title={p?.name || "Product"}
      backTo="/quick"
      footer={<CartBar cart={cart} />}
      right={
        <Pressable hitSlop={8} onPress={toggleSaved} accessibilityLabel={saved ? "Remove from wishlist" : "Add to wishlist"}>
          <Heart size={22} color={saved ? "#DC2626" : SLATE[700]} fill={saved ? "#DC2626" : "transparent"} />
        </Pressable>
      }
    >
      {loading && !p ? (
        <Loader />
      ) : !p ? (
        <EmptyState title="Product not found" />
      ) : (
        <>
          <AppImage placeholderType="none" src={variant?.images?.[0] || p.mainImage || p.image} style={styles.hero} />
          <Text style={styles.title}>{p.name}</Text>
          {p.storeName ? <Text style={styles.store}>Sold by {p.storeName}{p.isShopOpen === false ? " · closed now" : ""}</Text> : null}
          <View style={styles.priceRow}>
            <Text style={styles.price}>{rupees(price)}</Text>
            {mrp ? <Text style={styles.mrp}>{rupees(mrp)}</Text> : null}
            {p.unit || p.weight ? <Text style={styles.store}>{p.unit || p.weight}</Text> : null}
          </View>
          {variants.length > 0 ? (
            <Section title="Choose size">
              <Chips
                value={variantKeyOf(variant)}
                onChange={setVariantKey}
                options={variants.map((v) => ({ value: variantKeyOf(v), label: `${v.name} · ${rupees(priceOf(v).price)}` }))}
              />
            </Section>
          ) : null}
          {p.description ? (
            <Section title="About this product">
              <Text style={{ color: SLATE[600], lineHeight: 20 }}>{p.description}</Text>
            </Section>
          ) : null}
          <View style={{ marginTop: 20 }}>
            {stock <= 0 ? (
              <Card><Text style={{ color: "#DC2626", fontWeight: "700", textAlign: "center" }}>Out of stock</Text></Card>
            ) : line ? (
              <View style={[styles.stepper, { borderColor: theme.accent }]}>
                <Pressable hitSlop={8} disabled={busy} onPress={() => cart.setQty(line, line.quantity - 1)}>
                  <Minus size={20} color={theme.accent} />
                </Pressable>
                <Text style={[styles.qty, { color: theme.accent }]}>{line.quantity}</Text>
                <Pressable hitSlop={8} disabled={busy} onPress={() => cart.setQty(line, line.quantity + 1)}>
                  <Plus size={20} color={theme.accent} />
                </Pressable>
              </View>
            ) : (
              <PrimaryButton title="Add to cart" loading={busy} onPress={add} />
            )}
          </View>
        </>
      )}
    </Page>
  );
}

export function QuickWishlistScreen() {
  const cart = useQuickCart();
  const { data, loading, refreshing, refresh } = useLoad(async () => (await quick.getWishlist())?.result?.products || []);
  return (
    <Page title="Wishlist" backTo="/quick" refreshing={refreshing} onRefresh={refresh} footer={<CartBar cart={cart} />}>
      {loading && !data ? <Loader /> : <Grid products={data || []} cart={cart} />}
    </Page>
  );
}

const styles = StyleSheet.create({
  catCard: { width: "31%", alignItems: "center", marginBottom: 12 },
  catImg: { width: "100%", aspectRatio: 1, borderRadius: 16, backgroundColor: SLATE[100] },
  catName: { fontSize: 12, fontWeight: "600", color: SLATE[800], textAlign: "center", marginTop: 6 },
  hero: { width: "100%", height: 240, borderRadius: 16, backgroundColor: SLATE[100], marginBottom: 14 },
  title: { fontSize: 20, fontWeight: "800", color: SLATE[900] },
  store: { fontSize: 12, color: SLATE[500], marginTop: 4 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 8 },
  price: { fontSize: 22, fontWeight: "800", color: SLATE[900] },
  mrp: { fontSize: 14, color: SLATE[400], textDecorationLine: "line-through" },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28, borderWidth: 1.5, borderRadius: 12, paddingVertical: 12 },
  qty: { fontSize: 18, fontWeight: "800", minWidth: 24, textAlign: "center" },
});
