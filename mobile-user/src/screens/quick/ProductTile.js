// Grocery product card with ADD / quantity stepper (web ProductCard). Products with variants open
// the detail screen to pick one instead of adding blindly.
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Minus, Plus } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { SLATE, rupees, useModuleTheme } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { priceOf } from "../../api/quick";

export function productPath(p) {
  return `/quick/product/${p._id || p.id}`;
}

export default function ProductTile({ product, cart }) {
  const theme = useModuleTheme();
  const { isAuthenticated } = useAuth();
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const { price, mrp } = priceOf(hasVariants ? product.variants[0] : product);
  const qty = cart.qtyOf(product._id || product.id);
  const line = !hasVariants ? cart.lineFor(product._id || product.id) : null;
  const out = Number(product.stock) <= 0;
  const busy = cart.busyKey && String(cart.busyKey).startsWith(String(product._id || product.id));

  const onAdd = () => {
    if (!isAuthenticated) return router.push({ pathname: "/login", params: { from: productPath(product) } });
    if (hasVariants) return router.push(productPath(product));
    cart.add(product);
  };

  return (
    <Pressable style={styles.tile} onPress={() => router.push(productPath(product))}>
      <AppImage placeholderType="none" src={product.mainImage || product.image} style={styles.img} />
      <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
      {product.unit || product.weight ? <Text style={styles.unit}>{product.unit || product.weight}</Text> : null}
      <View style={styles.bottom}>
        <View>
          <Text style={styles.price}>{rupees(price)}</Text>
          {mrp ? <Text style={styles.mrp}>{rupees(mrp)}</Text> : null}
        </View>
        {out ? (
          <Text style={styles.out}>Out of stock</Text>
        ) : line ? (
          <View style={[styles.stepper, { borderColor: theme.accent }]}>
            <Pressable hitSlop={6} disabled={busy} onPress={() => cart.setQty(line, line.quantity - 1)}>
              <Minus size={15} color={theme.accent} />
            </Pressable>
            <Text style={[styles.qty, { color: theme.accent }]}>{line.quantity}</Text>
            <Pressable hitSlop={6} disabled={busy} onPress={() => cart.setQty(line, line.quantity + 1)}>
              <Plus size={15} color={theme.accent} />
            </Pressable>
          </View>
        ) : (
          <Pressable disabled={busy} onPress={onAdd} style={[styles.add, { borderColor: theme.accent }, busy && { opacity: 0.5 }]}>
            <Text style={{ color: theme.accent, fontWeight: "800", fontSize: 12 }}>{hasVariants && qty ? `${qty} ✓` : "ADD"}</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { width: "48%", backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: SLATE[200], padding: 10 },
  img: { width: "100%", height: 110, borderRadius: 10, backgroundColor: SLATE[100] },
  name: { fontSize: 13, fontWeight: "700", color: SLATE[900], marginTop: 8, minHeight: 34 },
  unit: { fontSize: 11, color: SLATE[500], marginTop: 2 },
  bottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  price: { fontSize: 14, fontWeight: "800", color: SLATE[900] },
  mrp: { fontSize: 11, color: SLATE[400], textDecorationLine: "line-through" },
  add: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 5, backgroundColor: "#fff" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: "#fff" },
  qty: { fontSize: 13, fontWeight: "800", minWidth: 12, textAlign: "center" },
  out: { fontSize: 11, color: "#DC2626", fontWeight: "700" },
});
