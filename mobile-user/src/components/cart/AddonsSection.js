// "Complete your meal": the restaurant's extras, attached to the first dish in the cart.
import { Minus, Plus, Sparkles } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { MAX_ADDON_QUANTITY } from "../../screens/cart/cartUtils";
import { AppImage, Text } from "../ui";
import { C, cs } from "./cartStyles";

export default function AddonsSection({ addons, quantityOf, busyId, onChange }) {
  if (addons.length === 0) return null;
  return (
    <View style={[cs.card, cs.pad]}>
      <View style={[cs.row, { gap: 8, marginBottom: 8 }]}>
        <View style={styles.icon}>
          <Sparkles size={14} color={C.orange} />
        </View>
        <Text style={[cs.t14, { fontWeight: "600", color: C.g800 }]}>Complete your meal</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.list}>
        {addons.map((addon) => {
          const id = String(addon.id || addon._id);
          const qty = quantityOf(id);
          const busy = busyId === id;
          const mark = addon.foodType === "Non-Veg" ? "#e7000b" : C.green;
          return (
            <View key={id} style={{ width: 112 }}>
              <View>
                <AppImage src={addon.image || addon.images?.[0]} width={112} style={styles.image} />
                <View style={[styles.veg, { borderColor: mark }]}>
                  <View style={[styles.dot, { backgroundColor: mark }]} />
                </View>
                {qty > 0 ? (
                  <View style={[styles.stepper, busy && { opacity: 0.4 }]}>
                    <Pressable accessibilityLabel={`Remove one ${addon.name}`} disabled={busy} hitSlop={6} style={styles.step} onPress={() => onChange(addon, -1)}>
                      <Minus size={12} color={C.orange} />
                    </Pressable>
                    <Text style={[cs.t11, cs.bold, cs.orange]}>{qty}</Text>
                    <Pressable
                      accessibilityLabel={`Add one more ${addon.name}`}
                      disabled={busy || qty >= MAX_ADDON_QUANTITY}
                      hitSlop={6}
                      style={styles.step}
                      onPress={() => onChange(addon, 1)}
                    >
                      <Plus size={12} color={C.orange} />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable accessibilityLabel={`Add ${addon.name}`} disabled={busy} hitSlop={10} style={[styles.add, busy && { opacity: 0.4 }]} onPress={() => onChange(addon, 1)}>
                    <Plus size={14} color={C.orange} />
                  </Pressable>
                )}
              </View>
              <Text numberOfLines={2} style={[cs.t12, { fontWeight: "500", color: C.g800, marginTop: 6 }]}>{addon.name}</Text>
              {addon.description ? <Text numberOfLines={1} style={[cs.t12, { color: C.g500, marginTop: 2 }]}>{addon.description}</Text> : null}
              <Text style={[cs.t12, { fontWeight: "600", color: C.g800, marginTop: 2 }]}>{`₹${addon.price}`}</Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 24, height: 24, borderRadius: 4, backgroundColor: C.g100, alignItems: "center", justifyContent: "center" },
  bleed: { marginHorizontal: -14 },
  list: { gap: 12, paddingHorizontal: 14, paddingBottom: 8 },
  image: { width: 112, height: 112, borderRadius: 8 },
  veg: { position: "absolute", left: 4, top: 4, width: 14, height: 14, borderRadius: 4, borderWidth: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  add: { position: "absolute", right: 4, bottom: 4, width: 24, height: 24, borderRadius: 4, borderWidth: 1, borderColor: C.orange, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  stepper: { position: "absolute", right: 4, bottom: 4, height: 24, flexDirection: "row", alignItems: "center", borderRadius: 4, borderWidth: 1, borderColor: C.orange, backgroundColor: "#fff" },
  step: { paddingHorizontal: 5, height: "100%", justifyContent: "center" },
});
