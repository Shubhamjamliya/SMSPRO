// Offers teaser under the restaurant card (RestaurantOffersBanner.jsx).
import { Percent, Star } from "lucide-react-native";
import { memo, useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { tw } from "../../theme/tokens";
import { Text } from "../ui";

function Slide({ text }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [v]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }] }}>
      <Text heading numberOfLines={2} style={styles.title}>{text}</Text>
    </Animated.View>
  );
}

function OffersBanner({ offers, offerText, rating, reviews, onPress }) {
  const slides = useMemo(() => {
    const seen = new Set();
    const titles = Array.isArray(offers) ? offers.map((o) => o?.title || o?.name) : [];
    return ["Upto 50% OFF", offerText, ...titles]
      .map((v) => String(v || "").trim())
      .filter((v) => v && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()));
  }, [offers, offerText]);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (slides.length <= 1) return undefined;
    const id = setInterval(() => setIndex((i) => i + 1), 2800);
    return () => clearInterval(id);
  }, [slides.length]);
  const active = index % slides.length;
  const dots = Math.min(slides.length, 4);
  return (
    <Pressable accessibilityLabel="View all offers" onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Percent size={24} color="#FF6A00" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ height: 40, overflow: "hidden" }}>
            <Slide key={active} text={slides[active]} />
          </View>
          <Text style={styles.hint}>Tap to view all offers</Text>
        </View>
        <View style={styles.side}>
          <View style={styles.rating}>
            <Star size={12} color="#ffffff" fill="#ffffff" />
            <Text style={styles.ratingText}>{rating}</Text>
          </View>
          <Text style={styles.reviews}>{`${reviews}+ ratings`}</Text>
        </View>
      </View>
      <View style={styles.dots}>
        {Array.from({ length: dots }, (_, i) => (
          <View key={i} style={[styles.dot, i === active % dots && { backgroundColor: "#FF6A00" }]} />
        ))}
      </View>
    </Pressable>
  );
}

export default memo(OffersBanner);

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff", padding: 16, boxShadow: "0px 8px 30px rgba(0,0,0,0.04)" },
  row: { height: 60, flexDirection: "row", alignItems: "center", gap: 16 },
  icon: { height: 48, width: 48, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: tw.red50 },
  title: { fontSize: 14, lineHeight: 20, fontWeight: "700", letterSpacing: -0.35, textTransform: "uppercase", color: tw.gray900 },
  hint: { fontSize: 11, fontWeight: "500", marginTop: 2, color: tw.gray400 },
  side: { alignItems: "flex-end", gap: 4, opacity: 0.6, transform: [{ scale: 0.9 }], transformOrigin: "right" },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: "#FF6A00" },
  ratingText: { fontSize: 12, fontWeight: "700", color: "#ffffff" },
  reviews: { fontSize: 10, fontWeight: "500", color: tw.gray400 },
  dots: { marginTop: 12, flexDirection: "row", gap: 4, paddingHorizontal: 4 },
  dot: { height: 6, width: 6, borderRadius: 999, backgroundColor: tw.gray200 },
});
