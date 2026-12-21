// Grocery coupons (web components/cart/CouponSection.jsx, CouponSheet.jsx, utils/couponDisplay.js).
import { Check, CheckCircle2, ChevronRight, Percent, Search, Tag, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import quick from "../../api/quick";
import { useQuick } from "../../context/QuickContext";
import { BRAND, sellerIdOf } from "../../screens/quick/lib";
import { shadow, tw } from "../../theme/tokens";
import { BottomSheet, inputFont, Text, toast } from "../ui";

const num = (...values) => Math.max(0, Number(values.find((v) => v != null)) || 0);
const codeOf = (c) => String(c?.code || c?.couponCode || "").trim().toUpperCase();
const minOrderOf = (c) => num(c?.minOrderValue, c?.minOrderAmount, c?.minOrder);
const maxDiscountOf = (c) => num(c?.maxDiscount, c?.maxDiscountAmount, c?.maxDiscountValue);
const isPercent = (c) => /^percent/.test(String(c?.discountType || "").toLowerCase());
const valueOf = (c) => num(c?.discountValue, c?.discount);

function offerText(c) {
  if (c.discountDisplay || c.title) return String(c.discountDisplay || c.title);
  const value = valueOf(c);
  if (!value) return "Special offer";
  const max = maxDiscountOf(c);
  if (!isPercent(c)) return `₹${value} OFF`;
  return max > 0 ? `${value}% OFF · up to ₹${max}` : `${value}% OFF`;
}
export function savingsOf(c, subtotal) {
  const value = valueOf(c);
  const max = maxDiscountOf(c);
  if (isPercent(c)) {
    const raw = Math.round((subtotal * value) / 100);
    const capped = max > 0 && raw > max;
    return {
      discount: Math.min(capped ? max : raw, subtotal),
      capped,
      summary: capped ? `${value}% = ₹${raw}, max cap applied ₹${max}` : max > 0 ? `${value}% off · max ₹${max} (not hit)` : `${value}% off on item total`,
    };
  }
  const discount = Math.min(Math.round(value || num(c?.discountAmount)), subtotal);
  return { discount, capped: false, summary: `Flat ₹${discount} off on items` };
}
function eligibility(c, subtotal) {
  const now = Date.now();
  const end = new Date(c.validTill || c.expiryDate || c.endDate || NaN).getTime();
  const start = new Date(c.validFrom || c.startDate || NaN).getTime();
  if (c.isActive === false || String(c.status || "").toLowerCase() === "inactive") return { ok: false, reason: "Coupon inactive" };
  if (end < now) return { ok: false, reason: "Expired", expired: true };
  if (start > now) return { ok: false, reason: "Not yet active" };
  const min = minOrderOf(c);
  if (min > 0 && subtotal < min) return { ok: false, reason: `Min order ₹${min} · Add ₹${Math.ceil(min - subtotal)} more` };
  return { ok: true };
}
function expiryText(c) {
  const raw = c.validTillDate || c.validTill || c.expiryDate || c.endDate;
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const date = day ? new Date(day[1], day[2] - 1, day[3]) : new Date(raw || NaN);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Offers of the cart's store and applying them; the server checks and prices each code. */
export function useCoupons() {
  const { items, subtotal, coupon, applyCoupon } = useQuick();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState(false);
  const seller = sellerIdOf(items.find(sellerIdOf));
  const empty = !items.length;

  useEffect(() => {
    if (empty) return undefined;
    let active = true;
    setLoading(true);
    quick
      .getCoupons(seller ? { sellerId: seller } : {})
      .then((res) => [res?.results, res?.result].find(Array.isArray) || [], () => [])
      .then((found) => {
        if (!active) return;
        setList(found.filter(codeOf));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [empty, seller]);

  const apply = async (code) => {
    if (!code) return toast.error("Enter a coupon code");
    if (busy) return undefined;
    setBusy(code);
    const result = await applyCoupon(code);
    setBusy("");
    if (!result.ok) return toast.error(result.message);
    setOpen(false);
    return toast.success(`Coupon ${code} applied`);
  };
  const remove = async () => {
    await applyCoupon("");
    toast.info("Coupon removed");
  };
  const applied = coupon ? list.find((c) => codeOf(c) === coupon) || { code: coupon } : null;
  return { list, loading, busy, open, setOpen, apply, remove, applied, code: coupon, subtotal };
}

const ApplyButton = ({ title, disabled, onPress }) => (
  <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.apply, disabled && { borderColor: tw.slate200, backgroundColor: tw.slate100 }]}>
    <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", letterSpacing: 0.3, color: disabled ? tw.slate400 : BRAND }}>{title}</Text>
  </Pressable>
);

export function CouponSection({ coupons, discount, preview = 2 }) {
  const { list, loading, applied, code, subtotal, busy } = coupons;
  const openAll = () => coupons.setOpen(true);
  if (applied) {
    const saving = savingsOf(applied, subtotal);
    return (
      <View style={[styles.section, { flexDirection: "row", gap: 12, justifyContent: "space-between" }]}>
        <View style={styles.smallIcon}><Percent size={16} color={BRAND} /></View>
        <View style={{ flex: 1 }}>
          <View style={styles.wrap}>
            <View style={styles.codeTag}><Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "800", letterSpacing: 0.3, color: BRAND }}>{code}</Text></View>
            <CheckCircle2 size={14} color="#008236" />
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#008236" }}>Applied</Text>
            <View style={styles.greyTag}><Text style={styles.greyTagText}>{applied.isSellerCoupon ? "Store" : "Platform"}</Text></View>
          </View>
          <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "700", color: BRAND }}>
            You save ₹{Number(discount || saving.discount).toLocaleString("en-IN")}{saving.capped ? " (max discount)" : ""}
          </Text>
          {applied.discountType ? <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 16, color: tw.slate500 }}>{saving.summary}</Text> : null}
          {applied.description ? <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 11, lineHeight: 16, color: tw.slate400 }}>{applied.description}</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          <Pressable accessibilityRole="button" hitSlop={6} onPress={openAll}><Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", color: BRAND }}>View all</Text></Pressable>
          <Pressable accessibilityRole="button" hitSlop={6} onPress={coupons.remove} style={{ paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", letterSpacing: 0.3, color: BRAND }}>REMOVE</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  const usable = list.filter((c) => eligibility(c, subtotal).ok).length;
  return (
    <View style={styles.section}>
      <Pressable accessibilityRole="button" onPress={openAll} style={styles.openAll}>
        <View style={styles.whiteIcon}><Percent size={16} color={BRAND} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.slate900 }}>Apply coupon</Text>
          <Text style={{ fontSize: 11, lineHeight: 16, color: tw.slate500 }}>
            {loading ? "Loading offers..." : list.length ? `${usable} applicable · ${list.length} total` : "View available offers"}
          </Text>
        </View>
        <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "800", letterSpacing: 0.3, color: BRAND }}>VIEW ALL</Text>
        <ChevronRight size={14} color={BRAND} />
      </Pressable>
      {!loading && list.length ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          {list.slice(0, preview).map((c) => {
            const can = eligibility(c, subtotal);
            const saving = savingsOf(c, subtotal);
            return (
              <View key={codeOf(c)} style={[styles.preview, can.ok ? styles.usable : styles.unusable]}>
                <View style={{ flex: 1 }}>
                  <View style={styles.wrap}>
                    <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", letterSpacing: 0.3, color: can.ok ? BRAND : tw.slate400 }}>{codeOf(c)}</Text>
                    <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 11, lineHeight: 16, fontWeight: "600", color: tw.slate600 }}>{offerText(c)}</Text>
                  </View>
                  <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, lineHeight: 16, color: can.ok ? tw.slate500 : "#bb4d00" }}>{can.ok ? `You save ₹${saving.discount}` : can.reason}</Text>
                </View>
                <ApplyButton title={busy === codeOf(c) ? "..." : "APPLY"} disabled={!can.ok || Boolean(busy)} onPress={() => coupons.apply(codeOf(c))} />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function CouponCard({ coupon: c, can, coupons }) {
  const applied = codeOf(c) === coupons.code;
  const saving = savingsOf(c, coupons.subtotal);
  const min = minOrderOf(c);
  const max = maxDiscountOf(c);
  const expiry = expiryText(c);
  const notes = [
    min > 0 ? `Min order ₹${min}` : "No minimum order",
    max > 0 ? `Max discount ₹${max}${saving.capped ? " · percentage exceeds this, so max applies" : ""}` : "No max discount cap",
    expiry && `Valid till ${expiry}`,
    c.isFirstOrderOnly && "Valid on first order only",
    Number(c.perUserLimit) > 0 && `Per user limit: ${Number(c.perUserLimit)}`,
    "GST is calculated on items after this coupon discount.",
  ].filter(Boolean);
  const green = applied || can.ok;
  return (
    <View style={[styles.card, can.ok ? styles.usable : styles.unusable]}>
      <View style={{ flex: 1 }}>
        <View style={styles.wrap}>
          <View style={[styles.cardCode, { borderColor: can.ok ? "rgba(255,106,0,0.3)" : tw.slate300 }]}>
            <Tag size={12} color={can.ok ? BRAND : tw.slate400} />
            <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "800", letterSpacing: 0.3, color: can.ok ? BRAND : tw.slate400 }}>{codeOf(c)}</Text>
          </View>
          <View style={[styles.greyTag, { backgroundColor: green ? "#dcfce7" : tw.slate200 }]}>
            <Text style={[styles.greyTagText, { color: green ? "#008236" : tw.slate500 }]}>{applied ? "Applied" : can.ok ? "Applicable" : can.expired ? "Expired" : "Not applicable"}</Text>
          </View>
          <View style={styles.greyTag}><Text style={styles.greyTagText}>{c.isSellerCoupon ? "Store offer" : "Platform"}</Text></View>
        </View>
        <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, fontWeight: "700", color: can.ok ? tw.slate900 : tw.slate500 }}>{offerText(c)}</Text>
        {can.ok && saving.discount > 0 ? (
          <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "600", color: BRAND }}>You save ₹{saving.discount}{saving.capped ? " (max discount applied)" : ""}</Text>
        ) : null}
        <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 15, color: tw.slate500 }}>{saving.summary}</Text>
        {c.description ? <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: tw.slate600 }}>{c.description}</Text> : null}
        <View style={{ marginTop: 8, gap: 4 }}>{notes.map((n) => <Text key={n} style={{ fontSize: 11, lineHeight: 16, color: tw.slate500 }}>{n}</Text>)}</View>
        {can.ok ? null : <Text style={{ marginTop: 8, fontSize: 11, lineHeight: 16, fontWeight: "600", color: "#bb4d00" }}>{can.reason}</Text>}
      </View>
      {applied ? (
        <View style={styles.appliedTag}><Check size={14} color="#008236" /><Text style={{ fontSize: 11, fontWeight: "700", color: "#008236" }}>APPLIED</Text></View>
      ) : (
        <ApplyButton title={coupons.busy === codeOf(c) ? "..." : "APPLY"} disabled={!can.ok || Boolean(coupons.busy)} onPress={() => coupons.apply(codeOf(c))} />
      )}
    </View>
  );
}

export function CouponSheet({ coupons }) {
  const [text, setText] = useState("");
  const { list, subtotal, open } = coupons;
  const groups = useMemo(() => {
    const needle = text.trim();
    const rows = list
      .filter((c) => !needle || [codeOf(c), c.description, c.title].some((t) => String(t || "").toUpperCase().includes(needle)))
      .map((coupon) => ({ coupon, can: eligibility(coupon, subtotal) }));
    return [["APPLICABLE COUPONS", rows.filter((r) => r.can.ok), BRAND], ["NOT APPLICABLE YET", rows.filter((r) => !r.can.ok), tw.slate400]];
  }, [list, text, subtotal]);
  const submit = () => text.trim() && coupons.apply(text.trim());
  const close = () => {
    setText("");
    coupons.setOpen(false);
  };
  return (
    <BottomSheet visible={open} onClose={close} maxHeight="85%" style={{ backgroundColor: "#ffffff", borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <View style={styles.sheetHead}>
        <Percent size={16} color={BRAND} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", color: tw.slate900 }}>All coupons</Text>
          <Text style={{ fontSize: 11, lineHeight: 16, color: tw.slate500 }}>{groups[0][1].length} applicable · {groups[1][1].length} not applicable</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close coupons" hitSlop={8} onPress={close} style={{ padding: 6, borderRadius: 999, backgroundColor: tw.slate100 }}><X size={16} color={tw.slate600} /></Pressable>
      </View>
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: tw.slate100 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={styles.sheetField}>
            <Search size={16} color={tw.slate400} />
            <TextInput
              value={text}
              onChangeText={(value) => setText(value.toUpperCase())}
              onSubmitEditing={submit}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="SEARCH OR ENTER COUPON CODE"
              placeholderTextColor={tw.slate400}
              style={[inputFont, { flex: 1, paddingVertical: 0, fontSize: 13, fontWeight: "600", color: tw.slate900 }]}
            />
          </View>
          <Pressable accessibilityRole="button" onPress={submit} style={styles.sheetApply}><Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.3, color: "#ffffff" }}>APPLY</Text></Pressable>
        </View>
        <Text style={{ fontSize: 10, lineHeight: 15, color: tw.slate400 }}>Type to filter offers, or enter a code and tap Apply.</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 16 }}>
        {groups.map(([title, rows, color]) =>
          rows.length ? (
            <View key={title} style={{ gap: 8 }}>
              <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "800", letterSpacing: 1.5, color }}>{title}</Text>
              {rows.map(({ coupon, can }) => <CouponCard key={codeOf(coupon)} coupon={coupon} can={can} coupons={coupons} />)}
            </View>
          ) : null,
        )}
        {groups.every(([, rows]) => !rows.length) ? (
          <Text style={{ paddingVertical: 32, textAlign: "center", fontSize: 14, color: tw.slate500 }}>{list.length ? "No coupons match your search" : "No coupons available right now"}</Text>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingVertical: 14, ...shadow.sm },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  smallIcon: { marginTop: 2, width: 32, height: 32, borderRadius: 14, backgroundColor: "#FFF3EB", alignItems: "center", justifyContent: "center" },
  whiteIcon: { width: 36, height: 36, borderRadius: 14, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", ...shadow.sm },
  codeTag: { borderRadius: 4, backgroundColor: "#FFF3EB", paddingHorizontal: 6, paddingVertical: 2 },
  greyTag: { borderRadius: 999, backgroundColor: tw.slate100, paddingHorizontal: 6, paddingVertical: 2 },
  greyTagText: { fontSize: 10, lineHeight: 15, fontWeight: "700", color: tw.slate600 },
  openAll: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,106,0,0.4)", backgroundColor: "#FFFAF6", paddingHorizontal: 14, paddingVertical: 12 },
  preview: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  usable: { borderColor: "rgba(255,106,0,0.35)", backgroundColor: "#FFFAF6" },
  unusable: { borderColor: tw.slate200, backgroundColor: tw.slate50, opacity: 0.8 },
  apply: { height: 36, borderRadius: 14, borderWidth: 1, borderColor: BRAND, backgroundColor: "#ffffff", paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 24, borderWidth: 1, padding: 14 },
  cardCode: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, borderWidth: 1, backgroundColor: "#ffffff", paddingHorizontal: 8, paddingVertical: 2 },
  appliedTag: { height: 36, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 14, backgroundColor: "#dcfce7", paddingHorizontal: 12 },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  sheetField: { flex: 1, height: 40, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, paddingHorizontal: 12 },
  sheetApply: { height: 40, borderRadius: 14, backgroundColor: BRAND, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
});
