// Bill summary with the "GST and other charges" breakdown (CartBillSummary.jsx, ChargesInfoSheet.jsx).
import { ChevronRight, FileText, Info, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BottomSheet, Text } from "../ui";
import { C, cs, money } from "./cartStyles";

function Row({ label, value, color = C.g900, note }) {
  return (
    <View style={[cs.between, { gap: 12 }]}>
      <Text style={[cs.t13, { color: C.g600 }]}>{label}</Text>
      <View style={[cs.row, { gap: 6 }]}>
        {note ? <Text style={[cs.t10, { color: C.g400, fontWeight: "500" }]}>{note}</Text> : null}
        <Text style={[cs.t13, { color, fontWeight: "500" }]}>{value}</Text>
      </View>
    </View>
  );
}

export default function BillSummary({ totals: t, speedLabel, open, onToggle }) {
  const [info, setInfo] = useState(false);
  const byRestaurant = t.packagingMode === "RESTAURANT";
  const charges = [
    { key: "gst", label: "GST", description: "Government tax on this order", amount: t.gst },
    { key: "platform", label: "Platform fee", description: "Charged by the platform to run the service", amount: t.platformFee },
    {
      key: "packaging",
      label: byRestaurant ? "Restaurant packaging charge" : "Packaging charge",
      description: byRestaurant ? "Set by the restaurant for packing your items" : "Charged for packing your order",
      amount: t.packagingFee,
    },
  ].filter((c) => c.amount > 0);
  const chargesTotal = charges.reduce((sum, c) => sum + c.amount, 0);
  const cheaper = t.otherPlatform > t.subtotal;

  return (
    <View style={[cs.card, cs.pad]}>
      <Pressable onPress={onToggle} style={[cs.between, { gap: 8 }]} accessibilityState={{ expanded: open }}>
        <View style={[cs.row, cs.flex, { gap: 10 }]}>
          <FileText size={16} color={C.g500} />
          <View style={cs.flex}>
            <View style={[cs.row, { gap: 6, flexWrap: "wrap" }]}>
              <Text style={[cs.t14, cs.bold, { color: C.g900 }]}>Bill summary</Text>
              {t.savings > 0 ? <Text style={[cs.t12, cs.strike]}>{money(t.beforeDiscount)}</Text> : null}
              <Text style={[cs.t14, cs.black, { color: C.ink }]}>{money(t.total)}</Text>
              {t.savings > 0 ? <Text style={styles.saved}>{`Saved ${money(t.savings)}`}</Text> : null}
            </View>
            <Text style={[cs.t11, { color: C.g500, marginTop: 2 }]}>Incl. taxes & charges</Text>
          </View>
        </View>
        <ChevronRight size={16} color={C.g400} style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }} />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          <Row label="Subtotal" value={money(t.subtotal, 2)} note={cheaper ? `Other ${money(t.otherPlatform)}` : null} />
          <Row label="Delivery fee" value={t.deliveryFee === 0 ? "FREE" : money(t.deliveryFee, 2)} color={t.deliveryFee === 0 ? C.orange : C.g900} />
          {t.deliveryFeeText ? <Text style={styles.trip}>{t.deliveryFeeText}</Text> : null}
          {t.speedFee > 0 ? <Row label={`${speedLabel || "Delivery speed"} fee`} value={money(t.speedFee, 2)} /> : null}
          <View style={[cs.between, { gap: 12 }]}>
            <View style={[cs.row, { gap: 4 }]}>
              <Text style={[cs.t13, { color: C.g600 }]}>GST and other charges</Text>
              {charges.length > 0 ? (
                <Pressable accessibilityLabel="View GST and other charges breakdown" hitSlop={12} onPress={() => setInfo(true)}>
                  <Info size={14} color={C.g400} />
                </Pressable>
              ) : null}
            </View>
            <Text style={[cs.t13, { color: C.g900, fontWeight: "500" }]}>{money(chargesTotal, 2)}</Text>
          </View>
          {t.discount > 0 ? <Row label="Coupon discount" value={`-${money(t.discount, 2)}`} color={C.orange} /> : null}
          {t.savings > 0 ? <Row label="Total savings" value={money(t.savings, 2)} color={C.green} /> : null}
          <View style={[cs.between, styles.grand]}>
            <Text style={[cs.t14, cs.black, { color: C.ink }]}>Grand total</Text>
            <Text style={[cs.t14, cs.black, { color: C.ink }]}>{money(t.total, 2)}</Text>
          </View>
          {cheaper ? (
            <View style={styles.compare}>
              {[
                ["Other platform", t.otherPlatform],
                ["You save", t.otherPlatformSavings],
              ].map(([label, value]) => (
                <View key={label} style={cs.between}>
                  <Text style={[cs.t11, cs.bold, cs.orange]}>{label}</Text>
                  <Text style={[cs.t11, cs.bold, cs.orange]}>{money(value)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <BottomSheet visible={info} onClose={() => setInfo(false)} maxHeight="85%">
        <View style={{ padding: 20 }}>
          <View style={[cs.between, { alignItems: "flex-start" }]}>
            <View>
              <Text heading style={{ fontSize: 16, fontWeight: "900", color: C.ink }}>GST and other charges</Text>
              <Text style={[cs.t11, { color: C.g500, marginTop: 2 }]}>Here’s what makes up this amount</Text>
            </View>
            <Pressable accessibilityLabel="Close" onPress={() => setInfo(false)} hitSlop={10} style={{ padding: 6 }}>
              <X size={16} color={C.g500} />
            </Pressable>
          </View>
          <View style={{ gap: 12, marginTop: 16 }}>
            {charges.map((c) => (
              <View key={c.key} style={[cs.between, { alignItems: "flex-start", gap: 16 }]}>
                <View style={cs.flex}>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: C.g900 }}>{c.label}</Text>
                  <Text style={[cs.t11, { color: C.g500, marginTop: 2 }]}>{c.description}</Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: "700", color: C.g900 }}>{money(c.amount, 2)}</Text>
              </View>
            ))}
          </View>
          <View style={[cs.between, styles.sheetTotal]}>
            <Text style={[cs.t14, cs.black, { color: C.ink }]}>Total charges</Text>
            <Text style={[cs.t14, cs.black, { color: C.ink }]}>{money(chargesTotal, 2)}</Text>
          </View>
          <Pressable onPress={() => setInfo(false)} style={styles.gotIt}>
            <Text style={[cs.t14, cs.bold, { color: "#fff" }]}>Got it</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  saved: { fontSize: 10, lineHeight: 14, fontWeight: "700", color: "#1447e6", backgroundColor: "#eff6ff", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  body: { gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderStyle: "dashed", borderColor: C.g200 },
  trip: { fontSize: 10, lineHeight: 14, color: C.g500, borderLeftWidth: 2, borderColor: C.g100, paddingLeft: 8 },
  grand: { gap: 12, paddingTop: 8, borderTopWidth: 1, borderColor: C.g100 },
  compare: { marginTop: 6, gap: 2, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,106,0,0.2)", backgroundColor: "#fff7ed", paddingHorizontal: 10, paddingVertical: 8 },
  sheetTotal: { marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderStyle: "dashed", borderColor: C.g200 },
  gotIt: { marginTop: 16, borderRadius: 12, backgroundColor: C.orange, paddingVertical: 12, alignItems: "center" },
});
