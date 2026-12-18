// Building blocks of the Under 250 page (Frontend components/user/under250/*.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { ArrowDownUp, ArrowRight, ChevronDown, Clock, MapPin, Minus, Plus, Star, Timer } from "lucide-react-native";
import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { tw } from "../../theme/tokens";
import HeroBanner from "../home/HeroBanner";
import { AppImage, Skeleton, Text } from "../ui";

const ORANGE = "#FF6A00";
const RUPEE = "₹";

export function Under250Banner({ banners, loading }) {
  return (
    <View style={styles.bannerWrap}>
      {loading || banners.length > 0 ? (
        <HeroBanner banners={banners} loading={loading} style={styles.banner} />
      ) : (
        <LinearGradient colors={["#FF6A00", "#E85D04", "#C84B00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.banner, styles.bannerCopy]}>
          <Text style={styles.bannerTag}>BEST DEALS</Text>
          <Text heading style={styles.bannerTitle}>{`Under ${RUPEE}250`}</Text>
          <Text style={styles.bannerText}>{"Delicious meals that won't break the bank"}</Text>
        </LinearGradient>
      )}
    </View>
  );
}

function RailItem({ label, active, onPress, children }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={styles.railItem}>
      <View style={[styles.railImage, active && styles.railActive]}>{children}</View>
      <Text numberOfLines={1} style={[styles.railLabel, active && { color: ORANGE }]}>{label}</Text>
    </Pressable>
  );
}

export function Under250CategoryRail({ categories, active, onSelect, loading }) {
  return (
    <View style={{ marginTop: 20 }}>
      <View style={styles.railHead}>
        <Text heading style={styles.railTitle}>Browse by category</Text>
        {active ? (
          <Pressable hitSlop={10} onPress={() => onSelect(null)}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: ORANGE }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        <RailItem label="All" active={!active} onPress={() => onSelect(null)}>
          <LinearGradient colors={["#FF6A00", "#C84B00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.railAll}>
            <Text style={{ fontSize: 8, lineHeight: 12, fontWeight: "800", letterSpacing: 0.4, color: "#ffffff" }}>ALL</Text>
            <Text style={{ fontSize: 14, lineHeight: 16, fontWeight: "800", color: "#ffffff" }}>{`${RUPEE}250`}</Text>
          </LinearGradient>
        </RailItem>
        {loading
          ? [0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.railItem}>
                <Skeleton style={{ width: 70, height: 70, borderRadius: 16 }} />
                <Skeleton style={{ width: 48, height: 12 }} />
              </View>
            ))
          : categories.map((c) => (
              <RailItem
                key={c.id}
                label={c.name.length > 8 ? `${c.name.slice(0, 8)}…` : c.name}
                active={active === c.id}
                onPress={() => onSelect(active === c.id ? null : c.id)}
              >
                {c.image ? (
                  <AppImage src={c.image} width={70} style={{ flex: 1 }} />
                ) : (
                  <View style={styles.railLetter}>
                    <Text style={{ fontSize: 18, fontWeight: "800", color: "rgba(255,106,0,0.6)" }}>{c.name.charAt(0)}</Text>
                  </View>
                )}
              </RailItem>
            ))}
      </ScrollView>
    </View>
  );
}

function FilterButton({ active, onPress, children }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.filter, active && styles.filterActive]}>
      {children(active ? "#ffffff" : tw.gray600)}
    </Pressable>
  );
}

export function Under250FilterBar({ sortLabel, under30, onOpenSort, onToggleUnder30 }) {
  return (
    <View style={styles.filterBar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <FilterButton active={Boolean(sortLabel)} onPress={onOpenSort}>
          {(color) => (
            <>
              <ArrowDownUp size={14} color={color} style={{ transform: [{ rotate: "90deg" }] }} />
              <Text style={[styles.filterText, { color }]}>{sortLabel || "Sort"}</Text>
              <ChevronDown size={12} color={color} />
            </>
          )}
        </FilterButton>
        <FilterButton active={under30} onPress={onToggleUnder30}>
          {(color) => (
            <>
              <Timer size={14} color={color} />
              <Text style={[styles.filterText, { color }]}>Under 30 mins</Text>
            </>
          )}
        </FilterButton>
      </ScrollView>
    </View>
  );
}

export const RestaurantHead = memo(function RestaurantHead({ restaurant, divided }) {
  const { totalRatings } = restaurant;
  return (
    <View style={[styles.section, divided && styles.divided]}>
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text heading numberOfLines={1} style={styles.headName}>{restaurant.name}</Text>
          <View style={styles.headMeta}>
            <View style={styles.row4}>
              <Clock size={14} color={ORANGE} />
              <Text style={styles.metaText}>{restaurant.deliveryTime}</Text>
            </View>
            {restaurant.distance ? (
              <View style={styles.row4}>
                <MapPin size={14} color={ORANGE} />
                <Text style={styles.metaText}>{restaurant.distance}</Text>
              </View>
            ) : null}
            <Text style={{ fontSize: 11, color: tw.gray300 }}>·</Text>
            <Text style={styles.metaText}>{`${restaurant.menuItems.length} dishes`}</Text>
          </View>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <View style={styles.rating}>
            <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "700", color: "#ffffff" }}>
              {restaurant.rating ? restaurant.rating.toFixed(1) : "—"}
            </Text>
            <Star size={12} color="#ffffff" fill="#ffffff" />
          </View>
          {totalRatings > 0 ? (
            <Text style={styles.ratings}>{totalRatings >= 1000 ? `${(totalRatings / 1000).toFixed(1)}K+` : `${totalRatings}+`}</Text>
          ) : null}
        </View>
      </View>
    </View>
  );
});

function VegMark({ size }) {
  return (
    <View style={[styles.veg, { width: size, height: size, borderWidth: size > 12 ? 2 : 1 }]}>
      <View style={{ width: size / 2, height: size / 2, borderRadius: 999, backgroundColor: tw.green600 }} />
    </View>
  );
}

/** `onOpen(item, restaurant)`, `onStep(item, restaurant, delta, event)`. */
export const Under250DishCard = memo(function Under250DishCard({ item, restaurant, quantity, disabled, onOpen, onStep }) {
  return (
    <Pressable onPress={() => onOpen(item, restaurant)} style={styles.dish}>
      <View style={styles.dishImage}>
        {item.image ? (
          <AppImage src={item.image} width={190} style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={styles.noImage}>Image unavailable</Text>
        )}
        {item.isVeg ? (
          <View style={styles.dishVeg}>
            <VegMark size={16} />
          </View>
        ) : null}
        <View style={styles.price}>
          <Text style={styles.priceText}>{`${RUPEE}${Math.round(item.price)}`}</Text>
        </View>
        {quantity > 0 ? (
          <View style={[styles.control, disabled && { opacity: 0.5 }]}>
            <Pressable accessibilityLabel="Decrease quantity" hitSlop={8} disabled={disabled} onPress={(e) => onStep(item, restaurant, -1, e)} style={styles.step}>
              <Minus size={14} color={ORANGE} />
            </Pressable>
            <Text style={styles.qty}>{quantity}</Text>
            <Pressable accessibilityLabel="Increase quantity" hitSlop={8} disabled={disabled} onPress={(e) => onStep(item, restaurant, 1, e)} style={styles.step}>
              <Plus size={14} color={ORANGE} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityLabel={`Add ${item.name}`}
            hitSlop={8}
            disabled={disabled}
            onPress={(e) => onStep(item, restaurant, 1, e)}
            style={[styles.control, styles.add, disabled && { opacity: 0.5 }]}
          >
            <Plus size={12} color={ORANGE} />
            <Text style={styles.addText}>ADD</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.dishInfo}>
        {item.isVeg ? (
          <View style={{ marginTop: 2 }}>
            <VegMark size={12} />
          </View>
        ) : null}
        <Text heading numberOfLines={2} style={styles.dishName}>{item.name}</Text>
      </View>
      {item.bestPrice ? <Text style={styles.best}>BEST PRICE</Text> : null}
    </Pressable>
  );
});

export function FullMenuLink({ onPress }) {
  return (
    <View style={styles.section}>
      <Pressable onPress={onPress} style={styles.fullMenu}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: tw.gray500 }}>View full menu</Text>
        <ArrowRight size={16} color={tw.gray500} />
      </Pressable>
    </View>
  );
}

export function Under250Skeleton() {
  return [0, 1].map((i) => (
    <View key={i} style={[styles.section, { paddingTop: 24, gap: 16 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View style={{ gap: 8 }}>
          <Skeleton style={{ width: 160, height: 20 }} />
          <Skeleton style={{ width: 96, height: 14 }} />
        </View>
        <Skeleton style={{ width: 56, height: 28 }} />
      </View>
      {[0, 1].map((r) => (
        <View key={r} style={{ flexDirection: "row", gap: 12 }}>
          <Skeleton style={{ flex: 1, height: 190, borderRadius: 16 }} />
          <Skeleton style={{ flex: 1, height: 190, borderRadius: 16 }} />
        </View>
      ))}
    </View>
  ));
}

const styles = StyleSheet.create({
  bannerWrap: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  banner: { height: 220, borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,237,212,0.5)", boxShadow: "0px 12px 40px -12px rgba(255,106,0,0.25)" },
  bannerCopy: { justifyContent: "flex-end", alignItems: "flex-start", padding: 20, overflow: "hidden" },
  bannerTag: { fontSize: 9, fontWeight: "800", letterSpacing: 0.45, color: "#ffffff", backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 6, paddingHorizontal: 10, paddingVertical: 2, marginBottom: 8, overflow: "hidden" },
  bannerTitle: { fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.6, color: "#ffffff" },
  bannerText: { fontSize: 12, fontWeight: "500", marginTop: 4, color: "rgba(255,255,255,0.8)" },
  railHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, marginBottom: 12 },
  railTitle: { fontSize: 16, lineHeight: 24, fontWeight: "800", letterSpacing: -0.4, color: tw.gray900 },
  rail: { gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  railItem: { alignItems: "center", gap: 8 },
  railImage: { width: 70, height: 70, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: tw.gray100, backgroundColor: tw.gray50 },
  railActive: { borderWidth: 2, borderColor: ORANGE },
  railAll: { flex: 1, alignItems: "center", justifyContent: "center" },
  railLetter: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#fff7ed" },
  railLabel: { maxWidth: 70, fontSize: 11, lineHeight: 16, fontWeight: "700", textAlign: "center", color: tw.gray600 },
  filterBar: { marginTop: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff" },
  filterRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  filter: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff" },
  filterActive: { borderColor: ORANGE, backgroundColor: ORANGE },
  filterText: { fontSize: 12, lineHeight: 18, fontWeight: "700" },
  section: { paddingHorizontal: 16 },
  divided: { marginTop: 32 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 24,
    marginBottom: 16,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tw.gray100,
    backgroundColor: "#ffffff",
    boxShadow: "0px 1px 3px rgba(0,0,0,0.1)",
  },
  headName: { fontSize: 15, lineHeight: 22, fontWeight: "800", letterSpacing: -0.375, color: tw.gray900 },
  headMeta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4, marginTop: 6 },
  row4: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 11, fontWeight: "600", color: tw.gray400 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: "#128C7E" },
  ratings: { fontSize: 10, fontWeight: "500", marginTop: 2, color: tw.gray400 },
  dish: { flex: 1, minWidth: 0, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff" },
  dishImage: { height: 128, alignItems: "center", justifyContent: "center", backgroundColor: tw.gray100 },
  noImage: { fontSize: 12, color: tw.gray400 },
  dishVeg: { position: "absolute", top: 10, left: 10 },
  veg: { borderRadius: 4, borderColor: tw.green600, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  price: { position: "absolute", left: 10, bottom: 10, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: "rgba(0,0,0,0.55)" },
  priceText: { fontSize: 11, lineHeight: 16, fontWeight: "800", color: "#ffffff" },
  control: { position: "absolute", right: 10, bottom: 10, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 12, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff", boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.1), 0px 4px 6px -4px rgba(0,0,0,0.1)" },
  step: { padding: 6 },
  qty: { minWidth: 20, fontSize: 12, fontWeight: "700", textAlign: "center", color: tw.gray900 },
  add: { gap: 2, paddingHorizontal: 12, paddingVertical: 6, borderColor: "rgba(255,106,0,0.2)" },
  addText: { fontSize: 11, lineHeight: 16, fontWeight: "800", color: ORANGE },
  dishInfo: { flexDirection: "row", alignItems: "flex-start", gap: 6, padding: 12 },
  dishName: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "700", color: tw.gray900 },
  best: { marginTop: -8, paddingHorizontal: 12, paddingBottom: 10, fontSize: 10, fontWeight: "700", letterSpacing: 0.25, color: "#009966" },
  fullMenu: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: tw.gray200 },
});
