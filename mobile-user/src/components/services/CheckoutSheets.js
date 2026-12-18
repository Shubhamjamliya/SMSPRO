// The pop-ups of the Home Services checkout (web Checkout/components): arrival time, offers, one
// category's bill and the payment method.
import { ArrowLeft, ArrowRight, Check, CreditCard, House, Info, Smartphone, Tag, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import hs from "../../api/homeservice";
import { dayText, nextDays, sameDay, slotsFor } from "../../screens/services/slots";
import { useLoad } from "../kit";
import { BottomSheet, Dialog, Text, useScopedFont } from "../ui";
import { H, HsButton, idOf } from "./ui";

export const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const Radio = ({ on }) => <View style={[styles.radio, on && { borderColor: H.brand }]}>{on ? <View style={styles.radioDot} /> : null}</View>;

// ---------- Arrival time ----------

const DayButton = ({ date, on, onPress }) => (
  <Pressable onPress={onPress} accessibilityLabel={dayText(date)} accessibilityState={{ selected: on }} style={[styles.day, on && styles.chosen]}>
    <Text style={{ fontSize: 12, lineHeight: 16, color: on ? H.brand : H.text }}>{date.toLocaleDateString("en-GB", { weekday: "short" })}</Text>
    <Text style={{ marginTop: 4, fontSize: 16, lineHeight: 24, color: on ? H.brand : H.text }}>{date.getDate()}</Text>
  </Pressable>
);

/** Day and time picker; `ask` ({ serviceId, lat, lng, … }) is what the server needs to say which slots are free. */
export function SlotPicker({ cfg, ask, date, slot, onDate, onSlot }) {
  const { data: info, loading } = useLoad(
    async () => (ask?.serviceId ? (await hs.getSlotAvailability({ ...ask, date: date.toISOString() }).catch(() => null))?.data || {} : {}),
    [ask?.serviceId, ask?.lat, ask?.lng, date.toDateString()],
    { silent: true },
  );
  const full = new Set((info?.slots || []).filter((s) => s.available === false).map((s) => s.start));
  const slots = slotsFor(date, cfg);
  const nobody = info?.zoneResolved === true && info?.hasEligibleVendors === false;
  return (
    <>
      <Text style={{ marginBottom: 16, color: H.sub }}>For today, slots available {cfg.windowHours}+ hours from now</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16, marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {nextDays().map((d) => <DayButton key={d.toDateString()} date={d} on={sameDay(d, date)} onPress={() => { onDate(d); onSlot(null); }} />)}
      </ScrollView>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <Text heading style={{ fontWeight: "500", fontSize: 16, color: H.text }}>Select start time of service</Text>
        {loading ? <Text style={{ fontSize: 12, color: H.muted }}>Checking availability…</Text> : null}
      </View>
      {nobody ? (
        <Text style={styles.notice}>{"We don't have any professionals covering this service at your address yet. You can still book — our team will arrange someone and confirm with you."}</Text>
      ) : slots.length && slots.every((s) => full.has(s.value)) ? (
        <Text style={styles.notice}>All time slots are fully booked on this date. Please pick another day.</Text>
      ) : null}
      {slots.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {slots.map((s) => {
            const on = slot?.value === s.value;
            const off = full.has(s.value);
            return (
              <Pressable key={s.value} disabled={off} accessibilityState={{ selected: on, disabled: off }} onPress={() => onSlot(s)} style={[styles.slot, on && styles.chosen, off && { opacity: 0.55, backgroundColor: "#fff" }]}>
                <Text style={{ fontSize: 12, fontWeight: "500", color: on ? H.brand : off ? H.muted : H.text, textDecorationLine: off ? "line-through" : "none" }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.none}>
          <Text style={{ color: H.sub }}>No time slots available</Text>
          <Text style={{ marginTop: 4, color: H.muted }}>Please select a different date</Text>
        </View>
      )}
    </>
  );
}

const Way = ({ on, title, note, onPress }) => (
  <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.way, on && { borderColor: H.brand, backgroundColor: "#F2FBFB" }]}>
    <Radio on={on} />
    <View style={{ flex: 1 }}>
      <Text style={{ fontWeight: "600", color: H.text }}>{title}</Text>
      <Text style={{ marginTop: 2, fontSize: 12, color: H.sub }}>{note}</Text>
    </View>
  </Pressable>
);

export function SlotDialog({ visible, onClose, cfg, ask, value, onSave }) {
  const [draft, setDraft] = useState(value);
  const [wasOpen, setWasOpen] = useState(visible);
  if (visible !== wasOpen) {
    setWasOpen(visible);
    if (visible) setDraft({ ...value, date: value.date || new Date() });
  }
  const { instant, slot } = draft;
  const date = draft.date || new Date();
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const ready = instant || Boolean(slot);
  return (
    <Dialog visible={visible} onClose={onClose} style={styles.dialog}>
      <View style={styles.dialogHead}>
        <Pressable accessibilityLabel="Go back" hitSlop={8} onPress={onClose}><ArrowLeft size={20} color={H.text} /></Pressable>
        <Text heading style={{ fontWeight: "500", flex: 1, fontSize: 20, lineHeight: 28, color: H.text }}>Select Time Slot</Text>
        <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose}><X size={20} color={H.text} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text heading style={{ fontWeight: "500", marginBottom: 16, fontSize: 20, lineHeight: 28, color: H.text }}>When should the professional arrive?</Text>
        <View style={{ gap: 12, marginBottom: 24 }}>
          {cfg.instantOn ? <Way on={instant} title="⚡ Instant" note={`Within ${cfg.windowHours} hour${cfg.windowHours === 1 ? "" : "s"} ${cfg.instantFee > 0 ? `(+₹${cfg.instantFee})` : ""}`} onPress={() => set({ instant: true })} /> : null}
          <Way on={!instant} title="📅 Schedule for later" note="Select your preferred day & time" onPress={() => set({ instant: false })} />
        </View>
        {instant ? null : <SlotPicker cfg={cfg} ask={visible ? ask : null} date={date} slot={slot} onDate={(d) => set({ date: d })} onSlot={(s) => set({ slot: s })} />}
        <HsButton title="Proceed to checkout" disabled={!ready} onPress={() => onSave({ instant, date, slot: instant ? null : slot })} style={styles.wide} textStyle={{ fontSize: 12, fontWeight: "600" }} />
      </ScrollView>
    </Dialog>
  );
}

// ---------- Offers ----------

const offText = (p) => (p.discountType === "percentage" ? `${p.discountValue}% off${p.maxDiscountAmount ? ` up to ₹${p.maxDiscountAmount}` : ""}` : `₹${p.discountValue} off`);
const scopeText = (p) => {
  if (p.appliesTo === "category" && p.categoryId?.title) return `Valid on ${p.categoryId.title}`;
  if (p.appliesTo === "service" && p.serviceId?.title) {
    const ids = (p.variantIds || []).map(String);
    const names = (p.serviceId.variants || []).filter((v) => ids.includes(idOf(v))).map((v) => v.title);
    return `Valid on ${p.serviceId.title}${names.length ? ` — ${names.join(", ")}` : ""}`;
  }
  return "Valid on all categories";
};

function Offers({ address, applied, busy, onApply }) {
  const { data, loading, error } = useLoad(async () => (await hs.getActivePromos(address))?.data || [], [address?.lat, address?.lng], { silent: true });
  if (loading && !data) return <ActivityIndicator color={H.brand} style={{ paddingVertical: 40 }} />;
  if (error && !data) return <Text style={styles.empty}>Failed to load offers</Text>;
  if (!data?.length) return <Text style={styles.empty}>No offers available right now.</Text>;
  return data.map((p) => {
    const on = String(p.code).toUpperCase() === String(applied || "").toUpperCase();
    return (
      <View key={p._id || p.code} style={[styles.offer, on && { borderColor: "#10b981" }]}>
        <View style={styles.offerIcon}><Tag size={16} color="#4f39f6" /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", letterSpacing: 0.35, textTransform: "uppercase", color: H.text }}>{p.code}</Text>
          <Text style={{ marginTop: 2, fontSize: 12, fontWeight: "600", color: H.sub }}>{offText(p)}</Text>
          <Text style={{ marginTop: 4, fontSize: 11, color: H.muted }}>{scopeText(p)}</Text>
          {p.minOrderValue > 0 ? <Text style={{ fontSize: 11, color: H.muted }}>Min order ₹{p.minOrderValue}</Text> : null}
        </View>
        {on ? <Text style={styles.applied}>APPLIED ✓</Text> : <HsButton title="Apply" disabled={busy} onPress={() => onApply(p.code)} style={{ height: 30, paddingHorizontal: 14, borderRadius: 8 }} textStyle={{ fontSize: 12 }} />}
      </View>
    );
  });
}

export function OffersDialog({ visible, onClose, address, applied, busy, error, onApply }) {
  const font = useScopedFont("700");
  const [code, setCode] = useState("");
  return (
    <Dialog visible={visible} onClose={onClose} style={styles.dialog}>
      <View style={[styles.dialogHead, { paddingHorizontal: 20, paddingVertical: 16 }]}>
        <Text heading style={{ flex: 1, fontSize: 18, fontWeight: "700", color: H.text }}>{"Coupons & Offers"}</Text>
        <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose}><X size={20} color={H.sub} /></Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters" autoCorrect={false} editable={!busy} placeholder="ENTER COUPON CODE" placeholderTextColor={H.muted} onSubmitEditing={() => code.trim() && onApply(code.trim())} style={[styles.code, font]} />
          <HsButton title="Apply" icon={ArrowRight} busy={busy} disabled={!code.trim()} onPress={() => onApply(code.trim())} style={{ borderRadius: 8, paddingHorizontal: 16 }} textStyle={{ fontSize: 14 }} />
        </View>
        {error ? <Text style={{ fontSize: 12, fontWeight: "700", color: "#e7000b" }}>{error}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 4 }}>
          <View style={styles.rule} />
          <Text style={{ fontSize: 11, fontWeight: "700", color: H.muted }}>OR PICK AN OFFER</Text>
          <View style={styles.rule} />
        </View>
        {visible ? <Offers address={address} applied={applied} busy={busy} onApply={onApply} /> : null}
      </ScrollView>
    </Dialog>
  );
}

// ---------- Bill of one category ----------

const Line = ({ label, value, color = H.text, strong, size = 14 }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
    <Text style={{ flexShrink: 1, fontSize: size, color: color === H.text && !strong ? H.sub : color, fontWeight: strong ? "700" : "400" }}>{label}</Text>
    <Text style={{ fontSize: size, color, fontWeight: strong ? "700" : "500" }}>{value}</Text>
  </View>
);

export function BreakdownSheet({ bill, title, onClose }) {
  const [shown, setShown] = useState(bill);
  if (bill && bill !== shown) setShown(bill);
  const b = bill || shown;
  return (
    <BottomSheet visible={Boolean(bill)} onClose={onClose} style={styles.sheet}>
      {b ? (
        <>
          <View style={styles.sheetHead}>
            <Text heading style={{ flex: 1, fontSize: 18, fontWeight: "700", color: H.text }}>{title}</Text>
            <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose}><X size={20} color={H.sub} /></Pressable>
          </View>
          <View style={{ gap: 12, paddingHorizontal: 20, paddingVertical: 16 }}>
            <Line label="Item total" value={money(b.item)} />
            {b.instantFee > 0 ? <Line label="⚡ Instant" value={money(b.instantFee)} /> : null}
            <Line label="Taxes & other" value={money(b.taxes)} />
            {b.minCharge > 0 ? <Line label="Minimum cart service charge" value={money(b.minCharge)} /> : null}
            {b.off > 0 ? <Line label={`${b.code}  Coupon Discount`} value={`-${money(b.off)}`} color="#4f39f6" strong /> : null}
            <View style={{ borderTopWidth: 1, borderTopColor: H.border, paddingTop: 12, marginTop: 4 }}><Line label="Total" value={money(b.total)} strong size={16} /></View>
          </View>
          <HsButton title="Okay, got it" onPress={onClose} style={[styles.wide, { marginHorizontal: 20, marginBottom: 20 }]} textStyle={{ fontSize: 12, fontWeight: "600" }} />
        </>
      ) : null}
    </BottomSheet>
  );
}

// ---------- Payment method ----------

const RED = "#dc2626";
const Method = ({ icon: Icon, title, note, on, onPress }) => (
  <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.method, on && { borderColor: RED }]}>
    <Icon size={20} color={on ? RED : H.sub} />
    <Text style={{ fontSize: 11, fontWeight: "700", color: on ? RED : H.sub }}>{title}</Text>
    <Text style={{ fontSize: 9, lineHeight: 11, color: H.muted }}>{note}</Text>
    {on ? <Text style={styles.selected}>Selected ✓</Text> : null}
  </Pressable>
);

export function PaymentSheet({ visible, onClose, bill, atHome, onChange, onConfirm }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <View style={[styles.sheetHead, { paddingHorizontal: 16, paddingVertical: 12 }]}>
        <CreditCard size={16} color={H.brand} />
        <Text heading style={{ flex: 1, fontWeight: "700", color: H.text }}>Payment Method</Text>
        <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose}><X size={16} color={H.sub} /></Pressable>
      </View>
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Method icon={Smartphone} title="Online Payment" note="UPI/Card/NetBank" on={!atHome} onPress={() => onChange(false)} />
          {bill.codAllowed ? <Method icon={House} title="Pay At Home" note="Pay after service" on={atHome} onPress={() => onChange(true)} /> : null}
        </View>
        {!bill.codAllowed ? <Text style={{ marginTop: 12, fontSize: 10, fontWeight: "600", textAlign: "center", color: H.sub }}>{"Pay At Home isn't available for this booking — please pay online."}</Text> : null}
        {bill.codAllowed && atHome ? (
          <View style={styles.codNote}>
            <Info size={14} color="#fb2c36" style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontSize: 11, lineHeight: 18, fontWeight: "600", color: "#364153" }}>
                {bill.codNow > 0 ? <>As per booking rules, an advance payment of <Text style={{ fontSize: 11, fontWeight: "800", color: "#e7000b" }}>₹{bill.codNow}</Text> is required online to place this booking.</> : "No advance payment is required for Pay At Home (COD)."}
              </Text>
              <Text style={{ fontSize: 10, fontWeight: "700", color: H.sub }}>Remaining amount payable after service: <Text style={{ fontSize: 10, fontWeight: "700", color: H.text }}>₹{bill.codLater}</Text></Text>
            </View>
          </View>
        ) : null}
        <HsButton title="Find Partner" onPress={onConfirm} style={styles.wide} textStyle={{ fontSize: 12, fontWeight: "600" }} />
      </View>
    </BottomSheet>
  );
}

export const Tick = ({ on }) => <View style={[styles.tick, on && { borderColor: H.brand, backgroundColor: H.brand }]}>{on ? <Check size={12} color="#fff" strokeWidth={3} /> : null}</View>;

const styles = StyleSheet.create({
  dialog: { padding: 0, maxWidth: 576, maxHeight: "85%", borderRadius: 8, backgroundColor: H.card, overflow: "hidden" },
  dialogHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: H.border },
  radio: { width: 16, height: 16, marginTop: 2, borderRadius: 8, borderWidth: 1.5, borderColor: "#99a1af", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: H.brand },
  way: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, borderWidth: 2, borderColor: H.border, backgroundColor: H.card },
  day: { alignItems: "center", paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, borderWidth: 2, borderColor: H.border, backgroundColor: H.card },
  chosen: { borderColor: H.brand, backgroundColor: "#FFF3EA" },
  notice: { marginBottom: 12, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", fontSize: 12, lineHeight: 17, color: H.sub },
  slot: { width: "48.5%", alignItems: "center", paddingVertical: 11, borderRadius: 8, borderWidth: 2, borderColor: H.border, backgroundColor: H.card },
  none: { alignItems: "center", paddingVertical: 32, borderRadius: 8, borderWidth: 2, borderStyle: "dashed", borderColor: H.border, backgroundColor: "#fff" },
  wide: { height: 40, borderRadius: 8, marginTop: 16 },
  empty: { paddingVertical: 32, textAlign: "center", color: H.sub },
  offer: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: H.border },
  offerIcon: { alignSelf: "flex-start", padding: 6, borderRadius: 10, backgroundColor: "#eef2ff" },
  applied: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, overflow: "hidden", backgroundColor: "#dcfce7", fontSize: 12, fontWeight: "700", color: "#008236" },
  code: { flex: 1, height: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", fontSize: 14, letterSpacing: 0.35, color: H.text },
  rule: { flex: 1, height: 1, backgroundColor: H.border },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: H.card },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: H.border },
  method: { flex: 1, minHeight: 76, alignItems: "center", justifyContent: "center", gap: 4, padding: 10, borderRadius: 8, borderWidth: 2, borderColor: H.border },
  selected: { marginTop: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, overflow: "hidden", backgroundColor: "#fef2f2", fontSize: 9, fontWeight: "700", color: RED },
  codNote: { flexDirection: "row", gap: 8, marginTop: 12, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#ffe2e2", backgroundColor: "#FEF8F8" },
  tick: { width: 16, height: 16, borderRadius: 3, borderWidth: 1, borderColor: "#99a1af", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
});
