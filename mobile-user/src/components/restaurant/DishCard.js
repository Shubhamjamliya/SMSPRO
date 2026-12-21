// One dish row of the restaurant menu (RestaurantMenuItemCard.jsx).
import { Clock, Heart, Minus, Plus, Share2 } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { getMinQuantityLabel, getQuantityLimits } from "../../lib/orderQuantity";
import { getItemPricing, hasFoodVariants, isRecommendedItem, RUPEE } from "../../screens/restaurant/lib";
import { radius, tw } from "../../theme/tokens";
import { AppImage, Text } from "../ui";

const ORANGE = "#FF6A00";

function VegMark({ isVeg }) {
  const color = isVeg ? tw.green600 : tw.red600;
  return (
    <View accessibilityLabel={isVeg ? "Vegetarian" : "Non-vegetarian"} style={[styles.veg, { borderColor: color }]}>
      <View style={[styles.vegDot, { backgroundColor: color }]} />
    </View>
  );
}

function CartControl({ quantity, locked, max, onStep }) {
  const tint = locked ? tw.gray400 : ORANGE;
  return (
    <View style={[styles.control, { borderColor: locked ? tw.gray300 : ORANGE }, locked && { opacity: 0.6 }]}>
      {quantity > 0 ? (
        <>
          <Pressable accessibilityLabel="Decrease quantity" disabled={locked} hitSlop={HIT_LEFT} onPress={(e) => onStep(-1, e)} style={styles.step}>
            <Minus size={13} color={tint} />
          </Pressable>
          <Text style={[styles.qty, { color: tint }]}>{quantity}</Text>
          <Pressable
            accessibilityLabel="Increase quantity"
            disabled={locked || quantity >= max}
            hitSlop={HIT_RIGHT}
            onPress={(e) => onStep(1, e)}
            style={[styles.step, quantity >= max && { opacity: 0.4 }]}
          >
            <Plus size={13} strokeWidth={3} color={tint} />
          </Pressable>
        </>
      ) : (
        <Pressable accessibilityLabel="Add to cart" disabled={locked} hitSlop={8} onPress={(e) => onStep(1, e)} style={styles.add}>
          <Text style={[styles.addText, { color: tint }]}>ADD</Text>
          <Plus size={12} strokeWidth={3} color={tint} />
        </Pressable>
      )}
    </View>
  );
}

const HIT_LEFT = { top: 8, bottom: 8, left: 8 };
const HIT_RIGHT = { top: 8, bottom: 8, right: 8 };

/** `onOpen`, `onStep`, `onBookmark` and `onShare` get the dish as first argument. */
function DishCard({ item, quantity, disabled, updating, isFavorite, highlighted, last, onOpen, onStep, onBookmark, onShare }) {
  const { price, otherPrice, saving } = getItemPricing(item);
  const prep = item.preparationTime ? String(item.preparationTime).trim() : "";
  const minLabel = getMinQuantityLabel(item);
  return (
    <Pressable onPress={() => onOpen(item)} style={[styles.card, last && { borderBottomWidth: 0 }, highlighted && styles.highlight]}>
      <View style={styles.info}>
        <View style={styles.tools}>
          <VegMark isVeg={item.foodType === "Veg" || item.isVeg === true} />
          {item.isSpicy ? <Text style={styles.spicy}>Spicy</Text> : null}
          <Pressable
            accessibilityLabel={isFavorite ? "Remove from favorites" : "Add to favorites"}
            hitSlop={6}
            onPress={() => onBookmark(item)}
            style={[styles.tool, isFavorite && { borderColor: tw.red500, backgroundColor: tw.red50 }]}
          >
            <Heart size={14} color={isFavorite ? tw.red500 : tw.gray600} fill={isFavorite ? tw.red500 : "transparent"} />
          </Pressable>
          <Pressable accessibilityLabel="Share dish" hitSlop={6} onPress={() => onShare(item)} style={styles.tool}>
            <Share2 size={14} color={tw.gray600} />
          </Pressable>
        </View>
        <Text heading numberOfLines={1} style={styles.name}>{item.name}</Text>
        {isRecommendedItem(item) ? (
          <View style={[styles.row8, { marginTop: 4 }]}>
            <View style={styles.bar}>
              <View style={styles.barFill} />
            </View>
            <Text style={styles.reordered}>Highly reordered</Text>
          </View>
        ) : null}
        {item.description ? <Text numberOfLines={2} style={styles.description}>{item.description}</Text> : null}
        <View style={[styles.row8, { flexWrap: "wrap", marginTop: 6 }]}>
          {saving > 0 ? <Text style={styles.strike}>{`${RUPEE}${Math.round(otherPrice)}`}</Text> : null}
          <Text style={[styles.price, saving > 0 && { color: ORANGE }]}>{`${RUPEE}${Math.round(price)}`}</Text>
          {prep ? (
            <View style={styles.prep}>
              <Clock size={12} color={tw.gray500} />
              <Text style={styles.prepText}>{prep}</Text>
            </View>
          ) : null}
        </View>
        {saving > 0 ? (
          <View style={styles.save}>
            <Text style={styles.saveText}>{`SAVE ${RUPEE}${Math.round(saving)}`}</Text>
          </View>
        ) : null}
        {hasFoodVariants(item) ? <Text style={styles.customisable}>Customisable</Text> : null}
      </View>
      <View style={styles.media}>
        {item.image ? (
          <AppImage src={item.image} width={96} style={styles.image} />
        ) : (
          <View style={[styles.image, styles.noImage]}>
            <Text style={{ fontSize: 12, color: tw.gray400 }}>No image</Text>
          </View>
        )}
        <CartControl
          quantity={quantity}
          locked={disabled || updating}
          max={getQuantityLimits(item).max}
          onStep={(delta, e) => onStep(item, delta, e)}
        />
        {minLabel ? (
          <View style={styles.min}>
            <Text style={styles.minText}>{minLabel}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export default memo(DishCard);

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 12, borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  highlight: { backgroundColor: tw.red50, boxShadow: "inset 0px 0px 0px 2px #FF6A00" },
  info: { flex: 1, minWidth: 0 },
  row8: { flexDirection: "row", alignItems: "center", gap: 8 },
  tools: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 6 },
  tool: { padding: 6, borderWidth: 1, borderRadius: radius.md, borderColor: tw.gray300 },
  veg: { width: 16, height: 16, borderWidth: 2, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  vegDot: { width: 8, height: 8, borderRadius: 999 },
  spicy: { fontSize: 12, fontWeight: "600", color: tw.red500 },
  name: { fontSize: 14, lineHeight: 18, fontWeight: "700", color: tw.gray800 },
  bar: { height: 6, width: 64, borderRadius: 999, overflow: "hidden", backgroundColor: tw.gray200 },
  barFill: { height: "100%", width: "75%", backgroundColor: ORANGE },
  reordered: { fontSize: 12, fontWeight: "500", color: tw.gray500 },
  description: { fontSize: 12, lineHeight: 16.5, marginTop: 4, color: tw.gray500 },
  strike: { fontSize: 14, fontWeight: "500", color: tw.gray400, textDecorationLine: "line-through" },
  price: { fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray900 },
  prep: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: tw.gray100 },
  prepText: { fontSize: 12, fontWeight: "500", color: tw.gray600 },
  save: { alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: tw.green100, backgroundColor: tw.green50 },
  saveText: { fontSize: 10, fontWeight: "700", color: tw.green700 },
  customisable: { fontSize: 10, fontWeight: "500", marginTop: 2, color: tw.gray500 },
  media: { width: 96, height: 96, marginBottom: 12 },
  image: { width: 96, height: 96, borderRadius: 12 },
  noImage: { alignItems: "center", justifyContent: "center", backgroundColor: tw.gray200 },
  control: {
    position: "absolute",
    bottom: -8,
    left: 4,
    width: 88,
    height: 32,
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: "#ffffff",
    boxShadow: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)",
  },
  step: { width: 28, alignItems: "center", justifyContent: "center" },
  qty: { flex: 1, textAlign: "center", textAlignVertical: "center", alignSelf: "center", fontSize: 12, fontWeight: "700" },
  add: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2 },
  addText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.3 },
  min: { position: "absolute", bottom: -28, left: 0, right: 0, alignItems: "center" },
  minText: { fontSize: 10, fontWeight: "700", color: ORANGE, backgroundColor: "#FFF3E8", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
});
