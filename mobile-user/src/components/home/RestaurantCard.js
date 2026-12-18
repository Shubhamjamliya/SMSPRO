// Port of components/user/home/RestaurantGrid.jsx's FoodRestaurantCard + RestaurantImageCarousel.jsx.
import { router } from "expo-router";
import { BadgePercent, Clock, Heart, MapPin, Star, Timer } from "lucide-react-native";
import { memo, useState } from "react";
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { getRestaurantAvailabilityStatus, resolveRestaurantSlug } from "../restaurant-cards";
import { AppImage, Text } from "../ui";

function displayLocation(r) {
  const loc = r?.location;
  if (typeof loc === "string" && loc.trim()) return loc.trim();
  return [loc?.area || r?.area, loc?.city || r?.city].filter(Boolean).join(", ") || loc?.formattedAddress || loc?.address || null;
}

function ImageCarousel({ images, width, priority, onPress }) {
  const [index, setIndex] = useState(0);
  if (!images.length) {
    return (
      <View style={[styles.media, styles.noImage]}>
        <Text style={styles.noImageText}>Image unavailable</Text>
      </View>
    );
  }
  return (
    <View style={styles.media}>
      <FlatList
        horizontal
        pagingEnabled
        data={images}
        scrollEnabled={images.length > 1}
        keyExtractor={(uri, i) => `${uri}-${i}`}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        initialNumToRender={1}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          <Pressable onPress={onPress}>
            <AppImage src={item} width={width} style={{ width, height: 192 }} priority={priority && i === 0} />
          </Pressable>
        )}
      />
      {images.length > 1 ? (
        <View pointerEvents="none" style={styles.dots}>
          {images.map((uri, i) => (
            <View key={`${uri}-${i}`} style={styles.dotHit}>
              <View style={[styles.dot, i === index && styles.dotActive]} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function RestaurantCard({ restaurant, index, now, isOutOfService, favorite, onToggleFavorite }) {
  const { width: screen } = useWindowDimensions();
  const width = screen - 34;
  const slug = resolveRestaurantSlug(restaurant, index);
  const availability = getRestaurantAvailabilityStatus(restaurant, now);
  const place = displayLocation(restaurant);
  const rating = Number(restaurant.rating) || 0;
  const closed = isOutOfService || !availability.isOpen;
  const open = () => router.push(`/food/restaurants/${slug}`);
  return (
    <Pressable onPress={open} style={[styles.card, closed && styles.closed]}>
      <View>
        <ImageCarousel images={restaurant.images || []} width={width} priority={index < 3} onPress={open} />
        {restaurant.featuredDish ? (
          <View pointerEvents="none" style={styles.dish}>
            <Text numberOfLines={1} style={styles.dishText}>
              {`${restaurant.featuredDish}${restaurant.featuredPrice ? ` • ₹${restaurant.featuredPrice}` : ""}`}
            </Text>
          </View>
        ) : null}
        <Pressable
          hitSlop={8}
          accessibilityLabel={favorite ? "Remove from favorites" : "Add to favorites"}
          onPress={() => onToggleFavorite(restaurant, slug, favorite)}
          style={styles.heart}
        >
          <Heart size={16} color="#fb2c36" fill={favorite ? "#fb2c36" : "none"} />
        </Pressable>
        <View
          pointerEvents="none"
          style={[styles.rating, { backgroundColor: rating >= 4 ? "rgba(0,153,102,0.95)" : rating > 0 ? "rgba(255,106,0,0.95)" : "rgba(153,161,175,0.95)" }]}
        >
          <Text style={styles.ratingText}>{rating > 0 ? rating.toFixed(1) : "NEW"}</Text>
          {rating > 0 ? <Star size={12} color="#fff" fill="#fff" strokeWidth={0} /> : null}
        </View>
      </View>
      <View style={styles.body}>
        <Text heading numberOfLines={1} style={styles.name}>{restaurant.name}</Text>
        {place ? (
          <View style={styles.row}>
            <MapPin size={12} color="#99a1af" strokeWidth={2} />
            <Text numberOfLines={1} style={styles.place}>{place}</Text>
          </View>
        ) : null}
        <View style={[styles.row, { gap: 6, marginTop: 4 }]}>
          <View style={styles.row}>
            <Clock size={12} color="#99a1af" strokeWidth={2} />
            <Text style={styles.meta}>{restaurant.deliveryTime}</Text>
          </View>
          {restaurant.distance ? (
            <>
              <View style={styles.bullet} />
              <Text style={styles.meta}>{restaurant.distance}</Text>
            </>
          ) : null}
          {availability.isOpen && availability.closingCountdownLabel ? (
            <View style={styles.closing}>
              <Timer size={10} color="#fb2c36" strokeWidth={2.5} />
              <Text style={styles.closingText}>{availability.closingCountdownLabel}</Text>
            </View>
          ) : null}
        </View>
        {restaurant.offer ? (
          <View style={styles.offer}>
            <BadgePercent size={14} color="#FF6A00" strokeWidth={2.5} />
            <Text numberOfLines={1} style={styles.offerText}>{restaurant.offer}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export default memo(RestaurantCard);

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(243,244,246,0.9)",
    backgroundColor: "#fff",
    overflow: "hidden",
    boxShadow: "0px 4px 20px rgba(0,0,0,0.03)",
  },
  closed: { opacity: 0.75, filter: [{ grayscale: 1 }] },
  media: { height: 192, backgroundColor: "#e5e7eb" },
  noImage: { alignItems: "center", justifyContent: "center", backgroundColor: "#f3f4f6" },
  noImageText: { fontSize: 12, color: "#6a7282" },
  dots: { position: "absolute", bottom: 8, left: 0, right: 0, height: 40, flexDirection: "row", justifyContent: "center", alignItems: "center" },
  dotHit: { width: 32, alignItems: "center" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.5)" },
  dotActive: { width: 24, backgroundColor: "#fff" },
  dish: { position: "absolute", left: 12, top: 12, maxWidth: "75%", borderRadius: 999, backgroundColor: "rgba(0,0,0,0.85)", paddingHorizontal: 12, paddingVertical: 6 },
  dishText: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: -0.25, color: "#fff" },
  heart: { position: "absolute", right: 12, top: 12, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.1)" },
  rating: { position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  ratingText: { fontSize: 10, lineHeight: 12, fontWeight: "900", letterSpacing: 0.5, color: "#fff" },
  body: { padding: 10 },
  name: { fontSize: 14, lineHeight: 18, fontWeight: "800", letterSpacing: -0.35, color: "#101828" },
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  place: { flexShrink: 1, marginTop: 2, fontSize: 10, lineHeight: 15, fontWeight: "600", color: "#6a7282" },
  meta: { fontSize: 10, lineHeight: 15, fontWeight: "700", color: "#364153" },
  bullet: { width: 4, height: 4, borderRadius: 2, backgroundColor: "#d1d5dc" },
  closing: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 4, borderWidth: 1, borderColor: "#ffe2e2", backgroundColor: "#fef2f2", paddingHorizontal: 6, paddingVertical: 2 },
  closingText: { fontSize: 9, lineHeight: 12, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", color: "#fb2c36" },
  offer: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, paddingTop: 4, borderTopWidth: 1, borderStyle: "dashed", borderColor: "#f3f4f6" },
  offerText: { flexShrink: 1, fontSize: 10, lineHeight: 15, fontWeight: "800", color: "#E85D04" },
});
