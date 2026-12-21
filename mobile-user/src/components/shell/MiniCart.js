// Port of components/user/MiniCart.jsx: the floating orange "View cart" pill on Food's home.
import { router } from "expo-router";
import { ChevronRight, ShoppingCart } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useCart } from "../../context/CartContext";
import AppImage from "../ui/AppImage";
import Text from "../ui/Text";
import { useFloatingBottom } from "./floating";

export default function MiniCart() {
  const { cart } = useCart();
  const items = (cart || []).filter((i) => (i?.orderType || "food") !== "quick");
  const count = items.reduce((n, i) => n + (Number(i.quantity) || 0), 0);
  const bottom = useFloatingBottom(88);
  const [anim] = useState(() => new Animated.Value(0));
  const shown = count > 0;
  useEffect(() => {
    if (!shown) return;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, stiffness: 400, damping: 30, mass: 1, useNativeDriver: true }).start();
  }, [shown, anim]);
  if (!shown) return null;
  const image = items[0]?.image || items[0]?.imageUrl;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { bottom, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }) }] },
      ]}
    >
      <Pressable onPress={() => router.push("/food/cart")} style={({ pressed }) => [styles.pill, pressed && { transform: [{ scale: 0.95 }] }]}>
        <View style={styles.image}>
          {image ? <AppImage src={image} width={32} style={StyleSheet.absoluteFill} placeholderType="none" /> : <ShoppingCart size={16} color="#FF6A00" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>VIEW CART</Text>
          <Text style={styles.count}>{`${count} ${count === 1 ? "item" : "items"}`}</Text>
        </View>
        <View style={styles.arrow}>
          <ChevronRight size={16} color="#fff" strokeWidth={3} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  pill: {
    width: 170,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    backgroundColor: "#FF6A00",
    boxShadow: "0px 12px 40px rgba(0,0,0,0.3)",
  },
  image: { width: 32, height: 32, borderRadius: 16, overflow: "hidden", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  title: { fontSize: 13, lineHeight: 16, fontWeight: "700", letterSpacing: -0.6, color: "#fff" },
  count: { fontSize: 9, lineHeight: 11, fontWeight: "700", color: "rgba(255,255,255,0.95)" },
  arrow: { width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" },
});
