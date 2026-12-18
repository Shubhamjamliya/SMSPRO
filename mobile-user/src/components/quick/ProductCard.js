// Grocery product card (web components/shared/ProductCard.jsx).
import { router } from "expo-router";
import { Clock, Heart, Minus, Plus } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useQuick } from "../../context/QuickContext";
import { badgeOf, ORANGE, productIdOf, productPath } from "../../screens/quick/lib";
import { shadow, tw } from "../../theme/tokens";
import { AppImage, Text } from "../ui";

const BADGE_PATH =
  "M50 0 C 54 0, 56 4, 61 5 C 66 6, 70 2, 75 5 C 80 8, 81 14, 84 18 C 88 22, 94 23, 96 28 C 98 33, 94 38, 94 43 C 94 48, 98 52, 98 57 C 98 62, 94 66, 92 71 C 90 76, 92 82, 88 86 C 84 90, 78 89, 73 92 C 68 95, 66 100, 61 100 C 56 100, 53 96, 48 96 C 43 96, 40 100, 35 99 C 30 98, 28 92, 23 90 C 18 88, 12 89, 9 84 C 6 79, 10 74, 9 69 C 8 64, 2 61, 2 56 C 2 51, 6 47, 7 42 C 8 37, 4 31, 6 26 C 8 21, 14 20, 18 16 C 22 12, 24 6, 29 4 C 34 2, 38 6, 43 5 C 48 4, 49 0, 53 0";

function Badge({ text }) {
  const [amount, label] = String(text).split(" ");
  return (
    <View style={styles.badge}>
      <Svg viewBox="0 0 100 100" style={StyleSheet.absoluteFill}><Path fill="#A364FF" d={BADGE_PATH} /></Svg>
      <Text style={{ fontSize: amount.includes("%") ? 9 : 8, lineHeight: 11, fontWeight: "800", color: "#ffffff" }}>{amount}</Text>
      {amount.includes("%") ? <Text style={{ fontSize: 6, lineHeight: 8, fontWeight: "800", color: "rgba(255,255,255,0.9)" }}>{(label || "OFF").toUpperCase()}</Text> : null}
    </View>
  );
}

function ProductCard({ product, width = 160, style }) {
  const { items, add, setQty, isSaved, toggleSaved } = useQuick();
  const id = productIdOf(product);
  const line = items.find((l) => productIdOf(l) === id);
  const saved = isSaved(product);
  const badge = badgeOf(product);
  const returnDays = Number(product.returnWindowDays) || 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={product.name} onPress={() => router.push(productPath(product))} style={[styles.card, { width }, style]}>
      <View style={{ height: 90, padding: 4 }}>
        <View style={styles.image}>
          <AppImage src={product.image} width={width} contentFit="contain" placeholderType="none" style={{ width: "100%", height: "100%", backgroundColor: "#ffffff" }} />
        </View>
        {badge ? <Badge text={badge} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? "Remove from wishlist" : "Add to wishlist"}
          hitSlop={8}
          onPress={() => toggleSaved(product)}
          style={styles.heart}
        >
          <Heart size={12} color={saved ? tw.red500 : tw.slate300} fill={saved ? tw.red500 : "transparent"} />
        </Pressable>
      </View>
      <View style={styles.info}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Clock size={7} color="#009966" />
          <Text style={styles.time}>{(product.deliveryTime || "10 MINS").toUpperCase()}</Text>
          {returnDays > 0 ? <Text numberOfLines={1} style={[styles.time, { flex: 1, marginLeft: 4, letterSpacing: 0, color: "#0069a8" }]}>· {returnDays} day return</Text> : null}
        </View>
        <Text heading numberOfLines={1} style={styles.name}>{product.name}</Text>
        <Text numberOfLines={1} style={styles.weight}>{product.weight || "1 unit"}</Text>
        <View style={styles.bottom}>
          <View>
            <Text style={styles.price}>₹{Number(product.price || 0).toLocaleString("en-IN")}</Text>
            {product.originalPrice > product.price ? <Text style={styles.mrp}>₹{Number(product.originalPrice).toLocaleString("en-IN")}</Text> : null}
          </View>
          {line ? (
            <View style={styles.stepper}>
              <Pressable accessibilityRole="button" accessibilityLabel="Remove one" hitSlop={6} onPress={() => setQty(line, line.quantity - 1)} style={styles.step}>
                <Minus size={9} strokeWidth={4} color="#ffffff" />
              </Pressable>
              <Text style={styles.qty}>{line.quantity}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Add one" hitSlop={6} onPress={() => setQty(line, line.quantity + 1)} style={styles.step}>
                <Plus size={9} strokeWidth={4} color="#ffffff" />
              </Pressable>
            </View>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={`Add ${product.name}`} hitSlop={8} onPress={() => add(product)} style={styles.add}>
              <Plus size={14} strokeWidth={3} color={ORANGE} />
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
}

export default memo(ProductCard);

const styles = StyleSheet.create({
  card: { borderRadius: 14, overflow: "hidden", backgroundColor: "#FFF5F5", borderWidth: 1, borderColor: "rgba(255,226,226,0.6)", ...shadow.sm },
  image: { flex: 1, borderRadius: 8, overflow: "hidden", backgroundColor: "#ffffff", padding: 2 },
  badge: { position: "absolute", top: 2, left: 2, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  heart: {
    position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.9)", borderWidth: 1, borderColor: "rgba(241,245,249,0.5)", ...shadow.sm,
  },
  info: { flex: 1, paddingHorizontal: 6, paddingVertical: 4, borderTopWidth: 1, borderTopColor: "rgba(255,226,226,0.3)" },
  time: { fontSize: 7.5, lineHeight: 11, fontWeight: "700", letterSpacing: 0.4, color: tw.slate500 },
  name: { fontSize: 11, lineHeight: 14, fontWeight: "700", color: tw.slate900 },
  weight: { fontSize: 8, lineHeight: 12, fontWeight: "600", color: tw.slate400 },
  bottom: { marginTop: "auto", paddingTop: 3, minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  price: { fontSize: 12.5, lineHeight: 14, fontWeight: "700", color: tw.slate900 },
  mrp: { fontSize: 8.5, lineHeight: 11, fontWeight: "700", textDecorationLine: "line-through", color: tw.slate400 },
  add: { width: 24, height: 24, borderRadius: 10, borderWidth: 1, borderColor: ORANGE, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  stepper: { height: 24, borderRadius: 10, overflow: "hidden", flexDirection: "row", alignItems: "center", backgroundColor: ORANGE },
  step: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  qty: { minWidth: 16, textAlign: "center", fontSize: 10, lineHeight: 14, fontWeight: "800", color: "#ffffff" },
});
