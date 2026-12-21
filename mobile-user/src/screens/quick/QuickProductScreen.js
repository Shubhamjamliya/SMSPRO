// Grocery product page (web quickCommerce/user/pages/ProductDetailPage.jsx).
import { useLocalSearchParams } from "expo-router";
import { ArrowLeft, Clock, Heart, Minus, Package, Plus, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import quick from "../../api/quick";
import { useLoad } from "../../components/kit";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Screen, Text, toast } from "../../components/ui";
import { useQuick } from "../../context/QuickContext";
import { shadow, tw } from "../../theme/tokens";
import { BRAND, goBack, idOf, productIdOf, variantKeyOf } from "./lib";

const NO_TEXT = "No description is available for this product yet.";
const FALLBACK = "https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=1200&auto=format&fit=crop";
const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

// Some sellers paste rich text: drop its control codes.
function cleanText(text) {
  const value = String(text || "").trim();
  if (!value) return NO_TEXT;
  if (!value.startsWith("{\\rtf") && !value.includes("\\par")) return value;
  return value.replace(/\{\\[^}]*\}/g, " ").replace(/\\[a-z]+\d*\s?/gi, " ").replace(/\\'/g, "'").replace(/[{}]/g, " ").replace(/\s+/g, " ").trim() || NO_TEXT;
}
function pricing(variant, p) {
  const source = variant || p;
  const price = num(source.salePrice) > 0 ? num(source.salePrice) : num(source.price);
  const was = variant ? num(variant.price) : num(p.originalPrice ?? p.mrp ?? p.price);
  return { price, was: Math.max(price, was), stock: num(variant?.stock ?? p.stock) };
}
const imagesOf = (p, variant) => {
  const own = (variant?.images || []).filter(Boolean);
  const list = own.length ? own : [p.mainImage, p.image, ...(p.galleryImages || [])].filter(Boolean);
  return list.length ? [...new Set(list)] : [FALLBACK];
};
const storeOf = (p) => p.storeName || p.seller?.shopName || p.seller?.name || p.sellerId?.name || p.store?.name || p.storeId?.name || "Store";

function Chip({ text, orange }) {
  return (
    <View style={[styles.chip, orange && { borderColor: "rgba(255,106,0,0.25)", backgroundColor: "rgba(255,106,0,0.1)" }]}>
      <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, color: orange ? BRAND : tw.slate600 }}>{String(text).toUpperCase()}</Text>
    </View>
  );
}

function ProductScreen() {
  const { id, variant: wanted } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { add, setQty, findLine, isSaved, toggleSaved } = useQuick();
  const [variantKey, setVariantKey] = useState(String(wanted || ""));
  const [image, setImage] = useState("");
  const [adding, setAdding] = useState(false);
  const { data: p, loading, error } = useLoad(async () => (await quick.getProduct(id))?.result || null, [id], { silent: true });

  if (!p) {
    return (
      <Screen background="#ffffff" style={{ alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}>
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={BRAND} />
            <Text style={{ fontSize: 16, fontWeight: "700", color: tw.slate600 }}>Loading product...</Text>
          </View>
        ) : (
          <>
            <Text heading style={{ fontSize: 24, lineHeight: 32, fontWeight: "800", color: tw.slate900 }}>Product not found</Text>
            <Text style={{ marginTop: 8, textAlign: "center", fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.slate500 }}>
              {error?.message || "This product may have been removed or is no longer available."}
            </Text>
            <Pressable accessibilityRole="button" onPress={goBack} style={[styles.button, { marginTop: 24, paddingHorizontal: 24 }]}><Text style={styles.buttonText}>Go back</Text></Pressable>
          </>
        )}
      </Screen>
    );
  }

  const variants = (p.variants || []).filter((v) => v && typeof v === "object");
  const variant = variants.find((v) => variantKeyOf(v) === variantKey) || variants[0] || null;
  const { price, was, stock } = pricing(variant, p);
  const images = imagesOf(p, variant);
  const shown = images.includes(image) ? image : images[0];
  const line = findLine(productIdOf(p), variant ? variantKeyOf(variant) : undefined);
  const saved = isSaved(p, variant);
  const packing = Math.max(0, num(p.packingAmount));
  const days = num(p.returnWindowDays);
  const unit = p.unit || p.weight;
  const details = [
    p.brand && ["Brand", p.brand],
    unit && ["Unit", unit],
    ["Stock", stock > 0 ? `${stock} available` : "Out of stock"],
    packing > 0 && ["Packing", `₹${packing}`],
    days > 0 && ["Return", `${days} day${days === 1 ? "" : "s"}`],
    variant?.sku && ["SKU", variant.sku],
  ].filter(Boolean);

  const addToCart = async () => {
    if (adding) return;
    setAdding(true);
    const result = await add(p, variant);
    setAdding(false);
    if (result.ok) toast.success(`${p.name} added to cart`);
  };

  return (
    <Screen background="#ffffff">
      <ScrollView refreshControl={<ScreenRefreshControl />} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingBottom: 96 + insets.bottom }}>
        <Pressable accessibilityRole="button" onPress={goBack} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 8, marginBottom: 16 }}>
          <ArrowLeft size={18} color={tw.slate500} />
          <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "700", color: tw.slate500 }}>Back</Text>
        </Pressable>

        <View style={styles.imageBox}>
          <AppImage src={shown} width={360} contentFit="contain" placeholderType="none" style={{ width: "100%", height: "100%", backgroundColor: "#ffffff" }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={saved ? "Remove from wishlist" : "Add to wishlist"}
            hitSlop={6}
            onPress={() => toggleSaved(p, variant)}
            style={[styles.heart, saved && { backgroundColor: "#fff7ed" }]}
          >
            <Heart size={16} color={saved ? BRAND : tw.slate400} fill={saved ? BRAND : "transparent"} />
          </Pressable>
        </View>
        {images.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10, paddingBottom: 4 }}>
            {images.map((src, i) => (
              <Pressable key={src} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1}`} onPress={() => setImage(src)} style={[styles.thumb, src === shown ? { borderColor: BRAND } : { opacity: 0.7 }]}>
                <AppImage src={src} width={52} contentFit="contain" placeholderType="none" style={{ width: "100%", height: "100%", backgroundColor: "#ffffff" }} />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 24, marginBottom: 16 }}>
          <Chip orange text={p.category || p.categoryName || p.categoryId?.name || "Quick Commerce"} />
          {p.brand ? <Chip text={p.brand} /> : null}
        </View>
        <Text heading style={{ fontSize: 18, lineHeight: 23, fontWeight: "800", color: tw.slate900, marginBottom: 6 }}>{p.name}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 16 }}>
          <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: "#ffedd4", alignItems: "center", justifyContent: "center" }}><ShieldCheck size={12} color={BRAND} /></View>
          <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: -0.3, color: tw.slate500 }}>
            SOLD BY: <Text style={styles.store}>{storeOf(p).toUpperCase()}</Text>
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", color: BRAND }}>₹{price}</Text>
          {was > price ? (
            <>
              <Text style={{ fontSize: 12, fontWeight: "700", textDecorationLine: "line-through", color: tw.slate400 }}>₹{was}</Text>
              <View style={{ borderRadius: 10, backgroundColor: "#fff7ed", paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", color: BRAND }}>{Math.round(((was - price) / was) * 100)}% OFF</Text>
              </View>
            </>
          ) : null}
        </View>
        {packing > 0 ? (
          <View style={styles.packing}>
            <Package size={12} color={BRAND} />
            <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "600", color: tw.slate600 }}>Packing charge: ₹{packing}</Text>
          </View>
        ) : null}
        <Text style={{ fontSize: 12, lineHeight: 20, fontWeight: "500", color: tw.slate600 }}>{cleanText(p.description)}</Text>
        {p.tags?.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
            {p.tags.filter(Boolean).map((tag) => (
              <View key={tag} style={styles.tag}><Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "600", color: tw.slate600 }}>#{tag}</Text></View>
            ))}
          </View>
        ) : null}

        {variants.length ? (
          <View style={{ marginTop: 20, gap: 12 }}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", letterSpacing: 1.2, color: tw.slate400 }}>CHOOSE VARIANT</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {variants.map((v, i) => {
                const on = v === variant;
                const cost = pricing(v, p);
                const out = cost.stock <= 0;
                return (
                  <Pressable
                    key={variantKeyOf(v) || i}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, disabled: out }}
                    disabled={out}
                    onPress={() => setVariantKey(variantKeyOf(v))}
                    style={[styles.variant, on && { borderColor: BRAND, backgroundColor: "rgba(255,106,0,0.1)" }, out && { opacity: 0.45 }]}
                  >
                    <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: on ? BRAND : tw.slate800 }}>{String(v.name || "").trim() || "Variant"}</Text>
                    <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "600", color: tw.slate500 }}>₹{cost.price}{out ? " · Out of stock" : ` · ${cost.stock} left`}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.buy}>
          {line ? (
            <View style={[styles.button, { flexDirection: "row", paddingHorizontal: 8 }]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Remove one" onPress={() => setQty(line, line.quantity - 1)} style={styles.step}><Minus size={18} strokeWidth={3} color="#ffffff" /></Pressable>
              <Text style={{ flex: 1, textAlign: "center", fontSize: 14, fontWeight: "800", color: "#ffffff" }}>{line.quantity}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add one"
                disabled={line.quantity >= stock}
                onPress={() => setQty({ ...line, stock }, line.quantity + 1)}
                style={[styles.step, line.quantity >= stock && { opacity: 0.4 }]}
              >
                <Plus size={18} strokeWidth={3} color="#ffffff" />
              </Pressable>
            </View>
          ) : (
            <Pressable accessibilityRole="button" disabled={stock <= 0 || adding} onPress={addToCart} style={[styles.button, { flexDirection: "row", gap: 6 }, (stock <= 0 || adding) && { opacity: 0.5 }]}>
              <Plus size={18} strokeWidth={3} color="#ffffff" />
              <Text style={[styles.buttonText, { fontSize: 12, fontWeight: "800" }]}>{stock <= 0 ? "OUT OF STOCK" : "ADD TO CART"}</Text>
            </Pressable>
          )}
          <View style={{ gap: 4, alignItems: "center" }}>
            <View style={styles.inline}>
              <ShieldCheck size={14} color={BRAND} />
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", letterSpacing: 1.2, color: BRAND }}>HYGIENE GUARANTEED</Text>
            </View>
            <View style={styles.inline}>
              <Clock size={14} color={tw.slate400} />
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.slate400 }}>Delivered in {p.deliveryTime || "8-12 mins"}</Text>
            </View>
          </View>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 20 }}>
          {details.map(([label, value]) => (
            <View key={label} style={styles.detail}>
              <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1, color: tw.slate400, marginBottom: 4 }}>{label.toUpperCase()}</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", textAlign: "center", color: tw.slate900 }}>{idOf(value)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
export default withScreenRefresh(ProductScreen);

const styles = StyleSheet.create({
  loading: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", paddingHorizontal: 24, paddingVertical: 16, ...shadow.sm },
  imageBox: { height: 224, borderRadius: 24, borderWidth: 1, borderColor: "rgba(226,232,240,0.8)", backgroundColor: "#ffffff", padding: 12 },
  heart: { position: "absolute", right: 12, top: 12, padding: 8, borderRadius: 999, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff" },
  thumb: { width: 52, height: 52, borderRadius: 14, borderWidth: 2, borderColor: "rgba(226,232,240,0.8)", padding: 2, overflow: "hidden", backgroundColor: "#ffffff" },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 12, paddingVertical: 4 },
  store: { fontSize: 12, fontWeight: "700", color: tw.slate900, textDecorationLine: "underline", textDecorationColor: "rgba(255,106,0,0.4)" },
  packing: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12, borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 10, paddingVertical: 4 },
  tag: { borderRadius: 999, backgroundColor: tw.slate100, paddingHorizontal: 10, paddingVertical: 4 },
  variant: { minWidth: 120, borderRadius: 24, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", paddingHorizontal: 12, paddingVertical: 10 },
  buy: { marginTop: 20, gap: 12, borderRadius: 24, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, padding: 14 },
  button: { height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: BRAND },
  buttonText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
  step: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  inline: { flexDirection: "row", alignItems: "center", gap: 4 },
  detail: { flexGrow: 1, flexBasis: "40%", alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, padding: 16, ...shadow.sm },
});
