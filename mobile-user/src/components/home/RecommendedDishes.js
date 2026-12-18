// Port of components/user/home/RecommendedSection.jsx: dishes from the admin's recommended
// restaurants, with a bottom sheet to pick a quantity and add to the cart.
import { Flame, X } from "lucide-react-native";
import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { getMenuByRestaurantId } from "../../api";
import { useCart } from "../../context/CartContext";
import { clampQuantity, getInitialQuantity, getQuantityLimits } from "../../lib/orderQuantity";
import { AppImage, BottomSheet, Text, toast } from "../ui";

const cache = new Map();

async function loadDishes(restaurants) {
  const menus = await Promise.all(
    restaurants.slice(0, 3).map(async (r) => {
      try {
        const res = await getMenuByRestaurantId(r.mongoId || r.id);
        const sections = res?.data?.menu?.sections || [];
        return sections.flatMap((s) => s.items || []).map((item) => ({ ...item, restaurantId: r.mongoId || r.id, restaurant: r.name }));
      } catch {
        return [];
      }
    }),
  );
  return menus.flat().slice(0, 6);
}

function DishSheet({ dish, onClose, onAdd }) {
  const limits = getQuantityLimits(dish);
  const [quantity, setQuantity] = useState(() => getInitialQuantity(dish));
  return (
    <BottomSheet visible onClose={onClose} style={styles.sheet}>
      <View style={styles.sheetImage}>
        <AppImage src={dish.image || dish.imageUrl} width={400} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.close}>
          <X size={20} color="#fff" />
        </Pressable>
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 24, paddingTop: 32 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <VegBox isVeg={dish.isVeg} size={18} style={{ marginTop: 4 }} />
          <Text heading style={styles.sheetName}>{dish.name}</Text>
        </View>
        <Text style={styles.sheetText}>{dish.description || "Delicious food item from our menu."}</Text>
      </ScrollView>
      <View style={styles.sheetFoot}>
        <View style={styles.stepper}>
          <Pressable onPress={() => setQuantity((q) => Math.max(limits.min, q - 1))} style={styles.step} accessibilityLabel="Less">
            <Text style={styles.stepText}>-</Text>
          </Pressable>
          <Text style={styles.quantity}>{quantity}</Text>
          <Pressable onPress={() => setQuantity((q) => Math.min(limits.max, q + 1))} style={styles.step} accessibilityLabel="More">
            <Text style={styles.stepText}>+</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => onAdd(dish, quantity)} style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.98 }] }]}>
          <Text style={styles.addText}>{`Add Item • ₹${(Number(dish.price) || 0) * quantity}`}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

function VegBox({ isVeg, size = 16, style }) {
  const color = isVeg ? "#00a63e" : "#e7000b";
  return (
    <View style={[{ width: size, height: size, borderRadius: 4, borderWidth: 1, borderColor: color, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }, style]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

function RecommendedDishes({ restaurants }) {
  const { addToCart } = useCart();
  const key = useMemo(() => restaurants.map((r) => r.mongoId || r.id).join(","), [restaurants]);
  const [dishes, setDishes] = useState(() => cache.get(key) || []);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const show = (list) => !cancelled && setDishes(list);
    if (cache.has(key)) show(cache.get(key));
    else
      loadDishes(restaurants).then((list) => {
        cache.set(key, list);
        show(list);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key identifies the restaurants
  }, [key]);

  if (!key || dishes.length === 0) return null;

  const add = async (dish, quantity) => {
    const result = await addToCart({ ...dish, id: dish.id || dish._id, quantity: clampQuantity(quantity, dish) });
    if (result?.ok === false) {
      toast.error(result.error || "Could not add this item.");
      return;
    }
    setSelected(null);
  };

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Flame size={16} color="#FF6A00" strokeWidth={2.5} />
        <Text heading style={styles.title}>Recommended for you</Text>
      </View>
      <View style={styles.grid}>
        {dishes.map((dish, i) => (
          <Pressable key={dish._id || dish.id || i} style={styles.card} onPress={() => setSelected(dish)}>
            <View style={styles.image}>
              <AppImage src={dish.image || dish.imageUrl} width={180} style={StyleSheet.absoluteFill} />
              {dish.isVeg !== undefined ? <VegBox isVeg={dish.isVeg} style={{ position: "absolute", top: 8, left: 8 }} /> : null}
            </View>
            <View style={styles.body}>
              <Text heading numberOfLines={2} style={styles.name}>{dish.name}</Text>
              <Text numberOfLines={1} style={styles.restaurant}>{dish.restaurant}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.price}>{`₹${dish.price ?? ""}`}</Text>
                <View style={styles.addBtn}>
                  <Text style={styles.addBtnText}>ADD</Text>
                </View>
              </View>
            </View>
          </Pressable>
        ))}
      </View>
      {selected ? <DishSheet dish={selected} onClose={() => setSelected(null)} onAdd={add} /> : null}
    </View>
  );
}

export default memo(RecommendedDishes);

const styles = StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  title: { fontSize: 16, lineHeight: 24, fontWeight: "800", letterSpacing: -0.4, color: "#101828" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: { width: "47%", flexGrow: 1, maxWidth: "49%", borderRadius: 16, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#fff", overflow: "hidden", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  image: { height: 128, backgroundColor: "#f3f4f6" },
  body: { flex: 1, padding: 12 },
  name: { fontSize: 14, lineHeight: 17.5, fontWeight: "800", color: "#101828" },
  restaurant: { marginTop: 4, marginBottom: "auto", fontSize: 10, lineHeight: 15, fontWeight: "500", color: "#99a1af" },
  priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 },
  price: { fontSize: 14, fontWeight: "900", color: "#101828" },
  addBtn: { borderWidth: 1, borderColor: "#FF6A00", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  addBtnText: { fontSize: 10, lineHeight: 15, fontWeight: "800", color: "#FF6A00" },
  sheet: { padding: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  sheetImage: { height: 256, backgroundColor: "#f3f4f6" },
  close: { position: "absolute", top: 16, left: 16, padding: 8, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.45)" },
  sheetName: { flex: 1, fontSize: 20, lineHeight: 25, fontWeight: "800", color: "#101828" },
  sheetText: { marginTop: 10, fontSize: 14, lineHeight: 23, color: "#6a7282" },
  sheetFoot: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, backgroundColor: "#f9fafb", borderTopWidth: 1, borderTopColor: "#f3f4f6" },
  stepper: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 12, padding: 4, backgroundColor: "#fff" },
  step: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  stepText: { fontSize: 18, fontWeight: "700", color: "#6a7282" },
  quantity: { width: 32, textAlign: "center", fontSize: 16, fontWeight: "800", color: "#1e2939" },
  add: { flex: 1, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#FF6A00", boxShadow: "0px 4px 12px rgba(255,106,0,0.2)" },
  addText: { fontSize: 14, fontWeight: "700", color: "#fff" },
});
