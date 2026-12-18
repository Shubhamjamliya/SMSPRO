// "Your order" card: one row per cart line (CartItemRow.jsx).
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { getLineAddonUnitTotal, getLineTotal } from "../../lib/cartTotals";
import { getQuantityLimits } from "../../lib/orderQuantity";
import { AppImage, Text } from "../ui";
import { C, cs, money } from "./cartStyles";

const CartItemRow = memo(function CartItemRow({ item, onChange }) {
  const unit = Number(item.price || 0);
  const other = Number(item.otherPrice || 0);
  const qty = item.quantity;
  const addonUnit = getLineAddonUnitTotal(item);
  const hasSave = other > unit;
  const limits = getQuantityLimits(item);
  const mark = item.isVeg !== false ? C.green : "#e7000b";
  return (
    <View style={styles.row}>
      <View>
        <AppImage src={item.image} width={56} style={styles.image} />
        <View style={[styles.veg, { borderColor: mark }]}>
          <View style={[styles.vegDot, { backgroundColor: mark }]} />
        </View>
      </View>
      <View style={cs.flex}>
        <Text numberOfLines={2} style={[cs.t14, cs.bold, { color: C.ink, lineHeight: 19 }]}>{item.name}</Text>
        {item.variantName ? <Text style={[cs.t11, { color: C.g500, fontWeight: "500", marginTop: 2 }]}>{item.variantName}</Text> : null}
        {item.addons.length > 0 ? (
          <View style={{ marginTop: 2, gap: 2 }}>
            {item.addons.map((a) => (
              <Text key={a.addonId || a.name} style={[cs.t11, { color: C.g500 }]}>
                {`+ ${a.name}${Number(a.quantity) > 1 ? ` x${a.quantity}` : ""} (${money(a.price)})`}
              </Text>
            ))}
            <Text style={[cs.t11, cs.orange, { fontWeight: "600" }]}>{`Extras ${money(addonUnit)} per item`}</Text>
          </View>
        ) : null}
        <View style={[cs.row, { gap: 6, marginTop: 4, flexWrap: "wrap" }]}>
          <Text style={[cs.t12, cs.bold, { color: C.g900 }]}>{money(unit)}</Text>
          {hasSave ? (
            <>
              <Text style={[cs.t10, cs.strike]}>{money(other)}</Text>
              <Text style={styles.save}>{`Save ${money(other - unit)}`}</Text>
            </>
          ) : null}
        </View>
      </View>
      <View style={styles.right}>
        <View style={styles.stepper}>
          <Pressable accessibilityLabel="Decrease quantity" hitSlop={8} style={styles.step} onPress={() => onChange(item, qty - 1)}>
            {qty <= limits.min ? <Trash2 size={14} color={C.orange} /> : <Minus size={14} color={C.orange} />}
          </Pressable>
          <Text style={styles.qty}>{qty}</Text>
          <Pressable
            accessibilityLabel="Increase quantity"
            hitSlop={8}
            disabled={qty >= limits.max}
            style={[styles.step, qty >= limits.max && { opacity: 0.4 }]}
            onPress={() => onChange(item, qty + 1)}
          >
            <Plus size={14} color={C.orange} />
          </Pressable>
        </View>
        {limits.hasMin ? <Text style={[cs.t10, { color: C.g500, fontWeight: "600" }]}>{`Min ${limits.min}`}</Text> : null}
        <View style={{ alignItems: "flex-end" }}>
          {hasSave ? <Text style={[cs.t10, cs.strike]}>{money((other + addonUnit) * qty)}</Text> : null}
          {addonUnit > 0 ? <Text style={[cs.t10, { color: C.g500 }]}>{`incl. extras ${money(addonUnit * qty)}`}</Text> : null}
          <Text style={[cs.t14, cs.black, { color: C.ink }]}>{money(getLineTotal(item))}</Text>
        </View>
      </View>
    </View>
  );
});

export default function CartItems({ cart, onChange, onAddItems }) {
  return (
    <View style={cs.card}>
      <View style={[cs.between, styles.head]}>
        <View>
          <Text style={cs.eyebrow}>Your order</Text>
          <Text heading style={[cs.t14, cs.black, { color: C.ink }]}>{`${cart.length} item${cart.length === 1 ? "" : "s"}`}</Text>
        </View>
        <Pressable onPress={onAddItems} hitSlop={8} style={cs.pill}>
          <Plus size={12} color={C.orange} />
          <Text style={[cs.t11, cs.black, cs.orange]}>Add items</Text>
        </Pressable>
      </View>
      {cart.map((item, i) => (
        <View key={item.id} style={i > 0 && styles.divider}>
          <CartItemRow item={item} onChange={onChange} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderStyle: "dashed", borderColor: C.g100 },
  divider: { borderTopWidth: 1, borderColor: C.g100 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  image: { width: 56, height: 56, borderRadius: 12, backgroundColor: C.g100 },
  veg: { position: "absolute", left: 4, top: 4, width: 14, height: 14, borderRadius: 3, borderWidth: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  vegDot: { width: 6, height: 6, borderRadius: 3 },
  save: { fontSize: 9, lineHeight: 13, fontWeight: "700", color: C.greenDark, backgroundColor: "#f0fdf4", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  right: { alignItems: "flex-end", gap: 6 },
  stepper: { flexDirection: "row", alignItems: "center", width: 88, height: 32, borderRadius: 8, borderWidth: 1, borderColor: C.orange, backgroundColor: "#fff" },
  step: { width: 28, height: "100%", alignItems: "center", justifyContent: "center" },
  qty: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "900", color: C.orange },
});
