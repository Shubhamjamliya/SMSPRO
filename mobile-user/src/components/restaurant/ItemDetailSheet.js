// Dish sheet of the restaurant page: photos, variant, add-ons, quantity and "Add".
// Mount it with key={item.id} so every dish starts with a clean selection.
import { ChevronLeft, ChevronRight, Heart, Minus, Plus, Share2, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { MAX_ADDON_QUANTITY } from "../../screens/cart/cartUtils";
import { getDefaultFoodVariant, getFoodVariantLabel, getFoodVariants, isRecommendedItem, RUPEE } from "../../screens/restaurant/lib";
import { getQuantityLimitMessage, getQuantityLimits } from "../../lib/orderQuantity";
import { tw } from "../../theme/tokens";
import { AppImage, BottomSheet, Text } from "../ui";

const ORANGE = "#FF6A00";
const idOf = (addon) => String(addon.id || addon._id);

const imagesOf = (item) => {
  const list = (Array.isArray(item.images) ? item.images : []).filter((v) => v && typeof v === "string");
  return item.image && !list.includes(item.image) ? [item.image, ...list] : list;
};

function Photos({ item, isFavorite, onBookmark, onShare }) {
  const [index, setIndex] = useState(0);
  const { width } = useWindowDimensions();
  const images = imagesOf(item);
  const go = (step) => setIndex((i) => (i + step + images.length) % images.length);
  return (
    <View style={styles.photo}>
      {images.length > 0 ? (
        <AppImage key={index} src={images[index]} width={width} style={StyleSheet.absoluteFill} />
      ) : (
        <View style={styles.noPhoto}>
          <Text style={{ fontSize: 14, color: tw.gray400 }}>No image available</Text>
        </View>
      )}
      {images.length > 1 ? (
        <>
          <Pressable accessibilityLabel="Previous photo" hitSlop={8} onPress={() => go(-1)} style={[styles.arrow, { left: 12 }]}>
            <ChevronLeft size={16} color={tw.gray900} />
          </Pressable>
          <Pressable accessibilityLabel="Next photo" hitSlop={8} onPress={() => go(1)} style={[styles.arrow, { right: 12 }]}>
            <ChevronRight size={16} color={tw.gray900} />
          </Pressable>
          <View style={styles.counter}>
            <Text style={{ fontSize: 10, fontWeight: "600", color: "#ffffff" }}>{`${index + 1} / ${images.length}`}</Text>
          </View>
          <View style={styles.dots} pointerEvents="none">
            {images.map((src, i) => (
              <View key={src} style={[styles.dot, i === index && { backgroundColor: "#ffffff", transform: [{ scale: 1.25 }] }]} />
            ))}
          </View>
        </>
      ) : null}
      <View style={styles.photoActions}>
        <Pressable
          accessibilityLabel={isFavorite ? "Remove from favorites" : "Add to favorites"}
          onPress={onBookmark}
          style={[styles.round, isFavorite && { borderColor: tw.red500, backgroundColor: tw.red50 }]}
        >
          <Heart size={20} color={isFavorite ? tw.red500 : tw.gray600} fill={isFavorite ? tw.red500 : "transparent"} />
        </Pressable>
        <Pressable accessibilityLabel="Share dish" onPress={onShare} style={styles.round}>
          <Share2 size={20} color={tw.gray600} />
        </Pressable>
      </View>
    </View>
  );
}

function AddonRow({ addon, quantity, onChange }) {
  const mark = addon.foodType === "Non-Veg" ? tw.red600 : tw.green600;
  return (
    <View style={styles.addon}>
      <View style={styles.addonInfo}>
        <View style={[styles.addonVeg, { borderColor: mark }]}>
          <View style={[styles.addonVegDot, { backgroundColor: mark }]} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "500", color: tw.gray900 }}>{addon.name}</Text>
          <Text style={{ fontSize: 11, color: tw.gray500 }}>{`${RUPEE}${Number(addon.price || 0).toFixed(2)}`}</Text>
        </View>
      </View>
      {quantity > 0 ? (
        <View style={styles.addonStepper}>
          <Pressable accessibilityLabel={`Remove one ${addon.name}`} hitSlop={8} onPress={() => onChange(quantity - 1)} style={styles.addonStep}>
            <Minus size={14} color={ORANGE} />
          </Pressable>
          <Text style={styles.addonQty}>{quantity}</Text>
          <Pressable
            accessibilityLabel={`Add one ${addon.name}`}
            hitSlop={8}
            disabled={quantity >= MAX_ADDON_QUANTITY}
            onPress={() => onChange(quantity + 1)}
            style={[styles.addonStep, quantity >= MAX_ADDON_QUANTITY && { opacity: 0.4 }]}
          >
            <Plus size={14} color={ORANGE} />
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityLabel={`Add ${addon.name}`} hitSlop={8} onPress={() => onChange(1)} style={styles.addonAdd}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: ORANGE }}>ADD</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function ItemDetailSheet({ visible, onClose, item, addons, loadingAddons, disabled, isFavorite, onBookmark, onShare, onAdd }) {
  const limits = getQuantityLimits(item);
  const variants = getFoodVariants(item);
  const [variantId, setVariantId] = useState(() => getDefaultFoodVariant(item)?.id || "");
  const [quantity, setQuantity] = useState(limits.min);
  const [selected, setSelected] = useState({});

  const variant = variants.find((v) => v.id === variantId) || variants[0] || null;
  const chosen = addons
    .map((addon) => ({
      addonId: idOf(addon),
      quantity: selected[idOf(addon)] || 0,
      name: addon.name || "",
      price: Number(addon.price) || 0,
    }))
    .filter((a) => a.quantity > 0);
  // The server prices a line the same way: (dish + add-ons) x quantity.
  const unit = Number(variant?.price ?? item.price ?? 0) + chosen.reduce((sum, a) => sum + a.price * a.quantity, 0);
  const total = `${RUPEE}${Math.round(unit * quantity)}`;
  const limitMessage = getQuantityLimitMessage(item, item.name || "This item");
  const atMin = disabled || quantity <= limits.min;
  const atMax = disabled || quantity >= limits.max;

  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="90%" style={{ backgroundColor: "#ffffff", overflow: "visible" }}>
      <View style={styles.closeWrap} pointerEvents="box-none">
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.close}>
          <X size={20} color="#ffffff" />
        </Pressable>
      </View>
      <Photos item={item} isFavorite={isFavorite} onBookmark={onBookmark} onShare={onShare} />
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 0 }}>
        <View style={styles.titleRow}>
          <View style={styles.mark}>
            <View style={styles.markDot} />
          </View>
          <Text heading style={styles.title}>{item.name}</Text>
        </View>
        <Text style={styles.description}>{item.description}</Text>
        {isRecommendedItem(item) ? (
          <View style={styles.reordered}>
            <View style={styles.track}>
              <View style={styles.trackFill} />
            </View>
            <Text style={{ fontSize: 12, fontWeight: "500", color: tw.gray600 }}>highly reordered</Text>
          </View>
        ) : null}
        {item.notEligibleForCoupons ? <Text style={styles.noCoupon}>NOT ELIGIBLE FOR COUPONS</Text> : null}
        {variants.length > 0 ? (
          <View style={{ marginBottom: 16 }}>
            <Text style={[styles.group, { marginBottom: 8 }]}>Choose a variant</Text>
            <View style={styles.chips}>
              {variants.map((v) => {
                const active = v.id === variant?.id;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => setVariantId(v.id)}
                    style={[styles.chip, active && { borderColor: tw.red500, backgroundColor: tw.red50 }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: "500", color: active ? tw.red600 : tw.gray700 }}>
                      {`${getFoodVariantLabel(v)} · ${RUPEE}${Math.round(v.price)}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {loadingAddons ? (
          <Text style={{ fontSize: 12, marginBottom: 16, color: tw.gray400 }}>Loading add-ons…</Text>
        ) : addons.length > 0 ? (
          <View style={{ marginBottom: 16 }}>
            <Text style={[styles.group, { marginBottom: 4 }]}>Add-ons</Text>
            <Text style={{ fontSize: 11, marginBottom: 8, color: tw.gray500 }}>Charged for each unit of this item</Text>
            <View style={{ gap: 8 }}>
              {addons.map((addon) => (
                <AddonRow
                  key={idOf(addon)}
                  addon={addon}
                  quantity={selected[idOf(addon)] || 0}
                  onChange={(next) => setSelected((prev) => ({ ...prev, [idOf(addon)]: next }))}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {limitMessage ? <Text style={styles.limit}>{limitMessage}</Text> : null}
        <View style={styles.footerRow}>
          <View style={[styles.stepper, disabled && { opacity: 0.5 }]}>
            <Pressable accessibilityLabel="Decrease quantity" hitSlop={10} disabled={atMin} onPress={() => setQuantity(quantity - 1)}>
              <Minus size={16} color={atMin ? tw.gray300 : tw.gray600} />
            </Pressable>
            <Text style={[styles.quantity, disabled && { color: tw.gray400 }]}>{quantity}</Text>
            <Pressable accessibilityLabel="Increase quantity" hitSlop={10} disabled={atMax} onPress={() => setQuantity(quantity + 1)}>
              <Plus size={16} color={atMax ? tw.gray300 : tw.gray600} />
            </Pressable>
          </View>
          <Pressable
            disabled={disabled}
            onPress={(e) => onAdd(item, quantity, e, variant, chosen)}
            style={({ pressed }) => [
              styles.addButton,
              { backgroundColor: disabled ? tw.gray300 : pressed ? tw.red600 : tw.red500 },
              disabled && { opacity: 0.5 },
            ]}
          >
            <Text style={[styles.addLabel, disabled && { color: tw.gray500 }]}>Add</Text>
            <Text numberOfLines={1} style={[styles.addTotal, disabled && { color: tw.gray500 }]}>
              {variant ? `${getFoodVariantLabel(variant)} · ${total}` : total}
            </Text>
          </Pressable>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  closeWrap: { position: "absolute", top: -44, left: 0, right: 0, alignItems: "center", zIndex: 20 },
  close: { height: 40, width: 40, borderRadius: 999, backgroundColor: tw.gray800, alignItems: "center", justifyContent: "center" },
  photo: { height: 192, width: "100%", overflow: "hidden", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: tw.gray100 },
  noPhoto: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: tw.gray200 },
  arrow: { position: "absolute", top: 80, height: 32, width: 32, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.85)" },
  counter: { position: "absolute", top: 16, left: 16, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "rgba(0,0,0,0.6)" },
  dots: { position: "absolute", bottom: 16, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { height: 6, width: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.5)" },
  photoActions: { position: "absolute", bottom: 16, right: 16, flexDirection: "row", gap: 12 },
  round: { height: 40, width: 40, borderRadius: 999, borderWidth: 1, borderColor: "#ffffff", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.9)" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  mark: { height: 20, width: 20, borderRadius: 4, borderWidth: 2, borderColor: "#bb4d00", backgroundColor: "#fffbeb", alignItems: "center", justifyContent: "center" },
  markDot: { height: 10, width: 10, borderRadius: 999, backgroundColor: "#bb4d00" },
  title: { flex: 1, fontSize: 20, fontWeight: "700", color: tw.gray900 },
  description: { fontSize: 14, lineHeight: 23, marginBottom: 16, color: tw.gray600 },
  reordered: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  track: { flex: 1, height: 2, borderRadius: 999, overflow: "hidden", backgroundColor: tw.gray200 },
  trackFill: { height: "100%", width: "50%", backgroundColor: tw.green500 },
  noCoupon: { fontSize: 12, fontWeight: "500", marginBottom: 16, color: tw.gray500 },
  group: { fontSize: 14, fontWeight: "600", color: tw.gray900 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff", paddingHorizontal: 12, paddingVertical: 6 },
  addon: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: 8, borderWidth: 1, borderColor: tw.gray200, paddingHorizontal: 12, paddingVertical: 8 },
  addonInfo: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  addonVeg: { height: 14, width: 14, borderRadius: 3, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  addonVegDot: { height: 6, width: 6, borderRadius: 999 },
  addonStepper: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 8, borderWidth: 1, borderColor: ORANGE, paddingHorizontal: 6, paddingVertical: 4 },
  addonStep: { paddingHorizontal: 4 },
  addonQty: { minWidth: 16, textAlign: "center", fontSize: 12, fontWeight: "700", color: ORANGE },
  addonAdd: { borderRadius: 8, borderWidth: 1, borderColor: ORANGE, paddingHorizontal: 12, paddingVertical: 4 },
  footer: { borderTopWidth: 1, borderTopColor: tw.gray200, paddingHorizontal: 12, paddingVertical: 12 },
  limit: { fontSize: 11, fontWeight: "600", marginBottom: 8, color: ORANGE },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepper: { height: 44, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 8, borderWidth: 2, borderColor: tw.gray300, paddingHorizontal: 8 },
  quantity: { minWidth: 24, textAlign: "center", fontSize: 16, fontWeight: "600", color: tw.gray900 },
  addButton: { flex: 1, minWidth: 0, height: 44, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 12 },
  addLabel: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  addTotal: { flexShrink: 1, fontSize: 14, fontWeight: "700", color: "#ffffff" },
});
