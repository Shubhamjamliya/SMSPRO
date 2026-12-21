// Coupon card and the "All coupons" sheet (CartCouponSection.jsx, CartCouponSheet.jsx).
import { Check, CheckCircle2, ChevronRight, Percent, Tag, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { formatCouponExpiry, getCouponEligibility } from "../../lib/couponEligibility";
import { BottomSheet, Text } from "../ui";
import { C, cs, money } from "./cartStyles";

export default function CouponSection({ coupon, discount, deliverySavedLabel, coupons, loading, subtotal, orderCount, onRemove, onOpen, onApply }) {
  const withRule = coupons.map((c) => ({ c, rule: getCouponEligibility(c, { subtotal, userOrderCount: orderCount }) }));
  const first = withRule[0];
  return (
    <View style={cs.card}>
      {deliverySavedLabel ? (
        <View style={styles.saved}>
          <CheckCircle2 size={16} color={C.green} />
          <Text style={[cs.t12, { fontWeight: "600", color: C.g800 }]}>{deliverySavedLabel}</Text>
        </View>
      ) : null}
      {coupon ? (
        <View style={[cs.between, cs.pad, { gap: 12 }]}>
          <View style={[cs.row, cs.flex, { gap: 10, alignItems: "flex-start" }]}>
            <Percent size={16} color={C.orange} style={{ marginTop: 2 }} />
            <View style={cs.flex}>
              <View style={[cs.row, { gap: 6, flexWrap: "wrap" }]}>
                <Text style={styles.code}>{coupon.code}</Text>
                <Text style={[cs.t12, { fontWeight: "600", color: C.greenDark }]}>Applied</Text>
              </View>
              <Text style={[cs.t12, cs.orange, { fontWeight: "500", marginTop: 2 }]}>{`You saved ${money(discount, 2)}`}</Text>
            </View>
          </View>
          <Pressable onPress={onOpen} hitSlop={8}>
            <Text style={[cs.t11, cs.bold, cs.orange]}>View all</Text>
          </Pressable>
          <Pressable onPress={onRemove} hitSlop={8}>
            <Text style={[cs.t11, cs.bold, cs.orange, styles.upper]}>Remove</Text>
          </Pressable>
        </View>
      ) : (
        <View style={cs.pad}>
          <Pressable onPress={onOpen} style={[cs.between, styles.open]}>
            <View style={[cs.row, cs.flex, { gap: 10 }]}>
              <Percent size={16} color={C.orange} />
              <View style={cs.flex}>
                <Text style={[cs.t14, cs.bold, { color: C.ink }]}>Apply coupon</Text>
                <Text style={[cs.t11, { color: C.g500 }]}>
                  {loading
                    ? "Loading offers..."
                    : coupons.length > 0
                      ? `${withRule.filter((x) => x.rule.applicable).length} applicable · ${coupons.length} total`
                      : "View available offers"}
                </Text>
              </View>
            </View>
            <View style={cs.row}>
              <Text style={[cs.t11, cs.black, cs.orange, styles.upper]}>View all</Text>
              <ChevronRight size={14} color={C.orange} />
            </View>
          </Pressable>
          {!loading && first ? (
            <View style={[cs.between, styles.preview, !first.rule.applicable && styles.off]}>
              <View style={cs.flex}>
                <Text numberOfLines={1} style={[cs.t12, cs.black, cs.orange]}>{first.c.code}</Text>
                <Text numberOfLines={1} style={[cs.t11, { color: C.g600 }]}>
                  {first.rule.applicable ? first.c.discountDisplay : first.rule.reason}
                </Text>
              </View>
              <Pressable
                disabled={!first.rule.applicable}
                onPress={() => onApply(first.c.code)}
                style={[styles.apply, { height: 32 }, !first.rule.applicable && styles.applyOff]}
              >
                <Text style={[cs.t10, cs.bold, styles.upper, { color: first.rule.applicable ? C.orange : C.g400 }]}>Apply</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function CouponCard({ c, rule, applied, busy, onApply }) {
  const ok = rule.applicable;
  const expiry = formatCouponExpiry(c.endDate);
  return (
    <View style={[styles.coupon, ok ? styles.couponOn : styles.off]}>
      <View style={cs.flex}>
        <View style={[cs.row, { gap: 6, flexWrap: "wrap" }]}>
          <View style={[cs.row, styles.tag, { borderColor: ok ? "rgba(255,106,0,0.3)" : C.g300 }]}>
            <Tag size={12} color={ok ? C.orange : C.g400} />
            <Text style={[cs.t11, cs.black, { color: ok ? C.orange : C.g400 }]}>{c.code}</Text>
          </View>
          <Text style={[styles.state, ok ? { backgroundColor: "#dcfce7", color: C.greenDark } : { backgroundColor: C.g200, color: C.g500 }]}>
            {applied ? "Applied" : ok ? "Applicable" : rule.status === "expired" ? "Expired" : "Not applicable"}
          </Text>
        </View>
        <Text style={[cs.t14, cs.bold, { color: ok ? C.ink : C.g500, marginTop: 6 }]}>{c.discountDisplay}</Text>
        {c.description ? <Text style={[cs.t12, { color: C.g600, marginTop: 2 }]}>{c.description}</Text> : null}
        <View style={[cs.row, { gap: 12, marginTop: 6, flexWrap: "wrap" }]}>
          <Text style={[cs.t11, { color: C.g500 }]}>{Number(c.minOrder) > 0 ? `Min order ${money(c.minOrder)}` : "No min order"}</Text>
          {expiry ? <Text style={[cs.t11, { color: C.g500 }]}>{`Expires ${expiry}`}</Text> : null}
          {c.customerGroup === "new" ? <Text style={[cs.t11, { color: C.g500 }]}>New users</Text> : null}
        </View>
        {c.terms ? <Text style={[cs.t10, { color: C.g400, marginTop: 4 }]}>{c.terms}</Text> : null}
        {!ok && rule.reason ? <Text style={[cs.t11, { color: "#bb4d00", fontWeight: "600", marginTop: 6 }]}>{rule.reason}</Text> : null}
      </View>
      {applied ? (
        <View style={[cs.row, styles.apply, { borderColor: "#dcfce7", backgroundColor: "#dcfce7", gap: 4 }]}>
          <Check size={14} color={C.greenDark} />
          <Text style={[cs.t11, cs.bold, styles.upper, { color: C.greenDark }]}>Applied</Text>
        </View>
      ) : (
        <Pressable disabled={!ok || busy} onPress={() => onApply(c.code)} style={[styles.apply, !ok && styles.applyOff]}>
          <Text style={[cs.t11, cs.bold, styles.upper, { color: ok ? C.orange : C.g400 }]}>{busy ? "..." : "Apply"}</Text>
        </Pressable>
      )}
    </View>
  );
}

// onApply resolves to true when the server accepted the code; the sheet then closes.
export function CouponSheet({ visible, onClose, coupons, subtotal, orderCount, appliedCode, applyingCode, onApply }) {
  const [manual, setManual] = useState("");
  const apply = async (code) => {
    if (await onApply(code)) onClose();
  };
  const yes = [];
  const no = [];
  coupons.forEach((c) => {
    const rule = getCouponEligibility(c, { subtotal, userOrderCount: orderCount });
    (rule.applicable ? yes : no).push({ c, rule });
  });
  const group = (title, color, list) =>
    list.length > 0 ? (
      <View style={{ gap: 8 }}>
        <Text style={[cs.eyebrow, { fontSize: 11, color }]}>{title}</Text>
        {list.map(({ c, rule }) => (
          <CouponCard key={c.code} c={c} rule={rule} applied={appliedCode === c.code} busy={Boolean(applyingCode)} onApply={apply} />
        ))}
      </View>
    ) : null;
  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="88%" style={styles.sheet}>
      <View style={[cs.between, styles.sheetHead]}>
        <View style={[cs.row, { gap: 8 }]}>
          <Percent size={16} color={C.orange} />
          <View>
            <Text style={[cs.t14, cs.black, { color: C.ink }]}>All coupons</Text>
            <Text style={[cs.t11, { color: C.g500 }]}>{`${yes.length} applicable · ${no.length} not applicable`}</Text>
          </View>
        </View>
        <Pressable accessibilityLabel="Close coupons" onPress={onClose} hitSlop={8} style={styles.close}>
          <X size={16} color={C.g600} />
        </Pressable>
      </View>
      <View style={[cs.row, styles.manual]}>
        <TextInput
          value={manual}
          onChangeText={(v) => setManual(v.toUpperCase())}
          placeholder="Enter coupon code"
          placeholderTextColor={C.g400}
          autoCapitalize="characters"
          autoCorrect={false}
          style={[cs.input, styles.manualInput]}
        />
        <Pressable disabled={Boolean(applyingCode)} onPress={() => apply(manual)} style={styles.manualBtn}>
          <Text style={[cs.t12, cs.bold, styles.upper, { color: "#fff" }]}>{applyingCode ? "..." : "Apply"}</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 16 }}>
        {group("Applicable coupons", C.orange, yes)}
        {group("Not applicable", C.g400, no)}
        {coupons.length === 0 ? (
          <Text style={[cs.t14, { color: C.g500, textAlign: "center", paddingVertical: 32 }]}>No coupons available right now</Text>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  upper: { textTransform: "uppercase", letterSpacing: 0.3 },
  saved: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#f4fcf7", borderBottomWidth: 1, borderStyle: "dashed", borderColor: C.g100, paddingHorizontal: 14, paddingVertical: 8 },
  code: { fontSize: 11, lineHeight: 15, fontWeight: "900", color: C.orange, backgroundColor: C.tint, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  open: { gap: 8, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,106,0,0.4)", backgroundColor: "#fffaf6", paddingHorizontal: 12, paddingVertical: 10 },
  preview: { gap: 8, marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,106,0,0.25)", paddingHorizontal: 10, paddingVertical: 8 },
  off: { borderColor: C.g200, backgroundColor: C.g50, opacity: 0.7 },
  apply: { height: 36, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: C.orange, backgroundColor: "#fff", paddingHorizontal: 12 },
  applyOff: { borderColor: C.g200, backgroundColor: C.g100 },
  coupon: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 12, borderWidth: 1, padding: 12 },
  couponOn: { borderColor: "rgba(255,106,0,0.35)", backgroundColor: "#fffaf6" },
  tag: { gap: 4, borderRadius: 6, borderWidth: 1, backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 2 },
  state: { fontSize: 10, lineHeight: 14, fontWeight: "700", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
  sheet: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  sheetHead: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.g100 },
  close: { borderRadius: 999, backgroundColor: C.g100, padding: 6 },
  manual: { gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: C.g100 },
  manualInput: { flex: 1, height: 40, paddingVertical: 0, backgroundColor: C.g50, fontFamily: "Inter_600SemiBold" },
  manualBtn: { height: 40, justifyContent: "center", borderRadius: 12, backgroundColor: C.orange, paddingHorizontal: 16 },
});
