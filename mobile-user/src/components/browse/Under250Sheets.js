// Sort sheet and dish sheet of the Under 250 page.
import { Bookmark, ChevronLeft, ChevronRight, Minus, Plus, Share2, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { getQuantityLimits } from "../../lib/orderQuantity";
import { tw } from "../../theme/tokens";
import { AppImage, BottomSheet, Text } from "../ui";

const ORANGE = "#FF6A00";

export const UNDER250_SORT_OPTIONS = [
  { id: null, label: "Relevance" },
  { id: "rating-high", label: "Rating: High to Low" },
  { id: "delivery-time-low", label: "Estimated Time: Low to High" },
  { id: "distance-low", label: "Distance: Low to High" },
];

// The choice counts only after "Apply".
function SortOptions({ selected, onApply, onClearAll, onClose }) {
  const [draft, setDraft] = useState(selected);
  return (
    <>
      <View style={styles.handle} />
      <View style={styles.sortHead}>
        <Text heading style={{ fontSize: 18, fontWeight: "800", color: tw.gray900 }}>Sort by</Text>
        <Pressable
          hitSlop={10}
          onPress={() => {
            setDraft(null);
            onClearAll();
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "700", color: ORANGE }}>Clear all</Text>
        </Pressable>
      </View>
      <View style={styles.sortList}>
        {UNDER250_SORT_OPTIONS.map((o) => (
          <Pressable key={o.label} onPress={() => setDraft(o.id)} style={[styles.sortOption, draft === o.id && { borderColor: ORANGE, backgroundColor: "#fff7ed" }]}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: draft === o.id ? ORANGE : tw.gray700 }}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.sortFooter}>
        <Pressable onPress={onClose} style={styles.sortButton}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: tw.gray600 }}>Close</Text>
        </Pressable>
        <Pressable onPress={() => onApply(draft)} style={[styles.sortButton, { backgroundColor: ORANGE }]}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}>Apply</Text>
        </Pressable>
      </View>
    </>
  );
}

export function SortSheet({ visible, onClose, ...props }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="75%" style={{ backgroundColor: "#ffffff" }}>
      <SortOptions onClose={onClose} {...props} />
    </BottomSheet>
  );
}

/** Mount with key={item.id}. `quantity`: how many are in the cart already. */
export function Under250DishSheet({ visible, onClose, item, restaurantName, quantity: inCart, disabled, bookmarked, onBookmark, onShare, onAdd }) {
  const { width } = useWindowDimensions();
  const limits = getQuantityLimits(item);
  const [photo, setPhoto] = useState(0);
  const [quantity, setQuantity] = useState(inCart || limits.min);
  const list = (Array.isArray(item.images) ? item.images : []).filter((v) => v && typeof v === "string");
  const photos = item.image && !list.includes(item.image) ? [item.image, ...list] : list;
  const go = (step) => setPhoto((i) => (i + step + photos.length) % photos.length);
  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="90%" style={{ backgroundColor: "#ffffff", overflow: "visible" }}>
      <View style={styles.closeWrap} pointerEvents="box-none">
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.close}>
          <X size={20} color="#ffffff" />
        </Pressable>
      </View>
      <View style={styles.photo}>
        {photos.length > 0 ? (
          <AppImage key={photo} src={photos[photo]} width={width} style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={{ fontSize: 14, color: tw.gray400 }}>No image available</Text>
        )}
        {photos.length > 1 ? (
          <>
            <Pressable accessibilityLabel="Previous photo" hitSlop={8} onPress={() => go(-1)} style={[styles.arrow, { left: 12 }]}>
              <ChevronLeft size={16} color={tw.gray900} />
            </Pressable>
            <Pressable accessibilityLabel="Next photo" hitSlop={8} onPress={() => go(1)} style={[styles.arrow, { right: 12 }]}>
              <ChevronRight size={16} color={tw.gray900} />
            </Pressable>
            <View style={styles.dots} pointerEvents="none">
              {photos.map((src, i) => (
                <View key={src} style={[styles.dot, i === photo && { backgroundColor: "#ffffff" }]} />
              ))}
            </View>
          </>
        ) : null}
        <View style={styles.photoActions}>
          <Pressable
            accessibilityLabel={bookmarked ? "Remove from favorites" : "Add to favorites"}
            onPress={onBookmark}
            style={[styles.round, bookmarked && { borderColor: tw.red500, backgroundColor: tw.red50 }]}
          >
            <Bookmark size={16} color={bookmarked ? tw.red500 : tw.gray600} fill={bookmarked ? tw.red500 : "transparent"} />
          </Pressable>
          <Pressable accessibilityLabel="Share dish" onPress={onShare} style={styles.round}>
            <Share2 size={16} color={tw.gray600} />
          </Pressable>
        </View>
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16 }}>
        <View style={styles.titleRow}>
          {item.isVeg ? (
            <View style={styles.veg}>
              <View style={styles.vegDot} />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text heading style={{ fontSize: 20, lineHeight: 25, fontWeight: "800", color: tw.gray900 }}>{item.name}</Text>
            <Text style={{ fontSize: 12, fontWeight: "600", marginTop: 2, color: tw.gray400 }}>{`from ${restaurantName}`}</Text>
          </View>
        </View>
        <Text style={{ fontSize: 14, lineHeight: 23, color: tw.gray500 }}>{item.description || `${item.name} from ${restaurantName}`}</Text>
        {item.notEligibleForCoupons ? <Text style={styles.noCoupon}>NOT ELIGIBLE FOR COUPONS</Text> : null}
      </ScrollView>
      <View style={styles.footer}>
        <View style={[styles.stepper, disabled && { opacity: 0.5 }]}>
          <Pressable accessibilityLabel="Decrease quantity" hitSlop={10} disabled={disabled || quantity <= limits.min} onPress={() => setQuantity(quantity - 1)} style={quantity <= limits.min && { opacity: 0.4 }}>
            <Minus size={20} color={tw.gray500} />
          </Pressable>
          <Text style={styles.quantity}>{quantity}</Text>
          <Pressable accessibilityLabel="Increase quantity" hitSlop={10} disabled={disabled || quantity >= limits.max} onPress={() => setQuantity(quantity + 1)} style={quantity >= limits.max && { opacity: 0.4 }}>
            <Plus size={20} color={tw.gray500} />
          </Pressable>
        </View>
        <Pressable disabled={disabled} onPress={(e) => onAdd(quantity, e)} style={[styles.addButton, disabled && { backgroundColor: tw.gray200 }]}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: disabled ? tw.gray400 : "#ffffff" }}>Add item</Text>
          <Text style={{ fontSize: 14, fontWeight: "800", color: disabled ? tw.gray400 : "#ffffff" }}>{`₹${Math.round(item.price)}`}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  handle: { alignSelf: "center", width: 48, height: 4, borderRadius: 2, marginTop: 12, marginBottom: 8, backgroundColor: tw.gray200 },
  sortHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  sortList: { gap: 10, paddingHorizontal: 20, paddingVertical: 16 },
  sortOption: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderWidth: 1, borderColor: tw.gray200 },
  sortFooter: { flexDirection: "row", gap: 12, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: tw.gray100 },
  sortButton: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 16 },
  closeWrap: { position: "absolute", top: -44, left: 0, right: 0, alignItems: "center", zIndex: 20 },
  close: { height: 40, width: 40, borderRadius: 999, backgroundColor: tw.gray800, alignItems: "center", justifyContent: "center" },
  photo: { height: 224, overflow: "hidden", borderTopLeftRadius: 24, borderTopRightRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: tw.gray100 },
  arrow: { position: "absolute", top: 96, height: 32, width: 32, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.85)" },
  dots: { position: "absolute", bottom: 16, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { height: 6, width: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.5)" },
  photoActions: { position: "absolute", bottom: 16, right: 16, flexDirection: "row", gap: 8 },
  round: { height: 36, width: 36, borderRadius: 999, borderWidth: 1, borderColor: "#ffffff", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.9)" },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 12 },
  veg: { marginTop: 4, height: 20, width: 20, borderRadius: 4, borderWidth: 2, borderColor: tw.green600, backgroundColor: tw.green50, alignItems: "center", justifyContent: "center" },
  vegDot: { height: 10, width: 10, borderRadius: 999, backgroundColor: tw.green600 },
  noCoupon: { marginTop: 12, fontSize: 10, fontWeight: "700", letterSpacing: 0.25, color: tw.gray400 },
  footer: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: tw.gray100 },
  stepper: { height: 48, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 2, borderColor: tw.gray200, paddingHorizontal: 12 },
  quantity: { minWidth: 24, textAlign: "center", fontSize: 18, fontWeight: "700", color: tw.gray900 },
  addButton: { flex: 1, height: 48, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: ORANGE },
});
