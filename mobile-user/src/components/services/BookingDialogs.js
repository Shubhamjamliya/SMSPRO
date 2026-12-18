// Pop-ups of the booking and tracking pages: rating, bill check and payment code, confirm, partner
// level and which bookings of an order to cancel.
import { ArrowRight, Award, CircleAlert, CircleCheck, Info, MessageSquare, Package, Star, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { billOf, isAtHome, isPaid, lineTotal, payCodeOf, refOf } from "../../screens/services/booking";
import { BottomSheet, Dialog, Text, useScopedFont } from "../ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { DashedRule, fixed } from "./BookingParts";
import { H, HsButton, Media } from "./ui";

const Close = ({ onPress, style }) => (
  <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onPress} style={[styles.close, style]}><X size={16} color={H.sub} /></Pressable>
);

// ---------- Rating ----------

const WORDS = ["", "Needs Improvement", "Disappointed", "Average OK", "Good! 👍", "Excellent! 🌟"];

export function RatingDialog({ visible, name, busy, onClose, onSubmit }) {
  const font = useScopedFont();
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  return (
    <Dialog visible={visible} onClose={onClose} dismissable={!busy} style={styles.rating}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 24, padding: 24 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text heading style={{ fontSize: 20, lineHeight: 25, fontWeight: "500", color: H.text }}>Rate your experience</Text>
            <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: H.sub }}>How was the {name} service?</Text>
          </View>
          <Pressable accessibilityLabel="Close" hitSlop={8} disabled={busy} onPress={onClose} style={{ padding: 8 }}><X size={20} color={H.muted} /></Pressable>
        </View>
        <View style={styles.stars}>
          <Text style={{ marginBottom: 16, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase", color: H.muted }}>Tap to rate</Text>
          <View style={{ flexDirection: "row", gap: 9 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`} accessibilityState={{ selected: n === rating }} hitSlop={4} onPress={() => setRating(n)}>
                <Star size={32} color={n <= rating ? "#F59E0B" : H.muted} fill={n <= rating ? "#F59E0B" : "transparent"} />
              </Pressable>
            ))}
          </View>
          {rating ? <Text style={{ marginTop: 16, fontSize: 12, lineHeight: 16, fontWeight: "600", color: H.text }}>{WORDS[rating]}</Text> : null}
        </View>
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MessageSquare size={16} color={H.brand} />
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text }}>Share your feedback</Text>
          </View>
          <View>
            <TextInput value={review} onChangeText={setReview} editable={!busy} multiline maxLength={1000} placeholder="Tell us what you liked or what could be better..." placeholderTextColor="#99a1af" underlineColorAndroid="transparent" style={[styles.review, font]} />
            <Text style={styles.count}>{review.length} characters</Text>
          </View>
        </View>
        <HsButton title={busy ? "Submitting..." : "Submit Review"} icon={ArrowRight} busy={busy} disabled={!rating} color={rating ? H.brand : H.muted} onPress={() => onSubmit({ rating, review: review.trim() })} style={{ height: 48, borderRadius: 24 }} textStyle={{ fontSize: 14, fontWeight: "600" }} />
      </ScrollView>
    </Dialog>
  );
}

// ---------- The bill, and the code for cash ----------

const Row = ({ label, value, color = H.text, strong, caps, mono = true }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
    <Text style={[styles.line, { flexShrink: 1, color }, strong && { fontWeight: "700" }, caps && { textTransform: "uppercase", letterSpacing: 0.3 }]}>{label}</Text>
    <Text style={[styles.line, { color }, strong && { fontWeight: "700" }, mono && { fontFamily: "monospace" }]}>{value}</Text>
  </View>
);
const Head = ({ icon: Icon, color, children }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}><Icon size={14} color={color} /><Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.25, textTransform: "uppercase", color: H.sub }}>{children}</Text></View>
);
const Charge = ({ icon: Icon, label, value }) => (
  <View style={styles.charge}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{Icon ? <Icon size={14} color="#ff8904" /> : null}<Text style={[styles.line, { fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase", color: H.text }]}>{label}</Text></View>
    <Text style={[styles.line, { fontFamily: "monospace", fontWeight: "700", color: H.text }]}>{fixed(value)}</Text>
  </View>
);

export function PaymentDialog({ visible, b, busy, onlineOff, onClose, onPay, onCash }) {
  const m = billOf(b);
  const total = Number(b.userPayableAmount ?? b.finalAmount ?? m.total) || 0;
  const paid = isPaid(b);
  const code = payCodeOf(b);
  const visits = b.totalVisits || b.visits?.length || 1;
  const visit = typeof b.currentVisit === "object" ? b.currentVisit?.visitNumber || 1 : b.currentVisit || 1;
  const category = b.serviceCategory || "General";
  const brand = b.brandName || b.bookedItems?.[0]?.sectionTitle;
  return (
    <Dialog visible={visible} onClose={onClose} style={styles.pay}>
      <View style={styles.payHead}>
        <View style={styles.category}>{b.categoryIcon ? <Media src={b.categoryIcon} width={48} style={StyleSheet.absoluteFill} /> : <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "900", color: H.brand }}>{category[0]}</Text>}</View>
        <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "500", color: H.text }}>{visits > 1 ? `Visit ${visit} Payment Verification` : "Payment Verification"}</Text>
        <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: H.sub }}>{visits > 1 ? `Review bill for Visit ${visit} and complete payment` : "Review bill and complete payment"}</Text>
        {visits > 1 ? <Text style={[styles.badge, { marginTop: 8, borderRadius: 12, fontSize: 11 }]}>Visit {visit} of {visits}</Text> : null}
        <Close onPress={onClose} style={{ position: "absolute", top: 12, right: 12 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <View style={styles.service}>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 4 }}>
            <Text style={styles.badge}>{category}</Text>
            {brand ? <Text style={[styles.badge, { borderColor: H.border, backgroundColor: H.card, color: H.sub }]}>{brand}</Text> : null}
          </View>
          <Text heading style={{ fontSize: 14, lineHeight: 17.5, fontWeight: "500", color: H.text }}>{b.serviceName || "Service Request"}</Text>
          <Text style={{ marginTop: 4, fontFamily: "monospace", fontSize: 10, color: H.sub }}>ID: #{refOf(b)}</Text>
          <View style={{ position: "absolute", right: -8, bottom: -8, opacity: 0.6, transform: [{ rotate: "-15deg" }] }}><Package size={48} color={H.divider} /></View>
        </View>
        <View style={styles.net}>
          <View>
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.25, textTransform: "uppercase", color: H.sub }}>Net Amount Payable</Text>
            {paid ? <Text style={{ marginTop: 2, fontSize: 9, fontWeight: "700", color: H.sub }}>Total Bill: {fixed(total)} | Already Paid: -{fixed(total)}</Text> : null}
          </View>
          <Text style={{ fontFamily: "monospace", fontSize: 20, lineHeight: 28, fontWeight: "700", color: H.brand }}>{fixed(paid ? 0 : total)}</Text>
        </View>
        <View style={{ marginTop: 12 }}>
          <Head icon={CircleCheck} color={H.brand}>Services</Head>
          <View style={{ gap: 6, paddingLeft: 4 }}>
            <Row label={m.name} value={m.onPlan ? "FREE" : fixed(m.base)} color={m.onPlan ? "#00bc7d" : H.text} />
            {m.extras.map((s, i) => <Row key={i} label={`${s.name} x ${s.quantity || 1}`} value={fixed(s.price)} />)}
            <DashedRule />
            <Row label="Total Service" value={fixed(m.service)} strong mono={false} />
            {m.promo > 0 ? <Row label={`Promo Discount${b.promoCode ? ` (${b.promoCode})` : ""}`} value={`-${fixed(m.promo)}`} color="#009966" strong caps /> : null}
            {m.voucher > 0 ? <Row label={`Gift Voucher${b.voucherCode ? ` (${b.voucherCode})` : ""}`} value={`-${fixed(m.voucher)}`} color="#009966" strong caps /> : null}
            {m.points > 0 ? <Row label="Loyalty Points Redeemed" value={`-${fixed(m.points)}`} color="#009966" strong caps /> : null}
          </View>
        </View>
        {m.parts.length ? (
          <View style={{ marginTop: 12 }}>
            <Head icon={Package} color="#ff6900">{"Parts & Materials"}</Head>
            <View style={{ gap: 6, paddingLeft: 4 }}>
              {m.parts.map((p, i) => <Row key={i} label={`${p.name}  x${p.quantity || 1}`} value={fixed(lineTotal(p))} />)}
              <Row label="Total Parts" value={fixed(m.partsTotal)} strong mono={false} />
            </View>
          </View>
        ) : null}
        {m.visiting > 0 ? <Charge icon={Info} label="Visiting Charges" value={m.visiting} /> : null}
        {m.transport > 0 ? <Charge icon={Package} label="Transport Charges" value={m.transport} /> : null}
        {m.instantFee > 0 ? <Charge label="⚡ Instant Booking Fee" value={m.instantFee} /> : null}
        <View style={{ gap: 10, marginTop: 18 }}>
          {paid ? (
            <View style={styles.verified}>
              <CircleCheck size={20} color="#00c950" />
              <View><Text style={{ fontSize: 12, fontWeight: "700", color: "#00c950" }}>Payment Verified</Text><Text style={{ fontSize: 10, color: H.sub }}>Transaction completed successfully.</Text></View>
            </View>
          ) : (
            <>
              {!isAtHome(b) ? (
                <>
                  {onlineOff ? (
                    <Text style={styles.off}>Online payment temporarily unavailable. Please pay by cash.</Text>
                  ) : <HsButton title="Pay Online Securely" busy={busy} onPress={onPay} style={styles.payBtn} textStyle={{ fontSize: 12 }} />}
                  {onCash ? (
                    <>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View style={styles.rule} /><Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: H.sub }}>OR</Text><View style={styles.rule} />
                      </View>
                      <HsButton title="Pay by Cash" outline color={H.sub} disabled={busy} onPress={onCash} style={[styles.payBtn, { borderColor: H.border }]} textStyle={{ fontSize: 12 }} />
                    </>
                  ) : null}
                </>
              ) : !code ? (
                <View style={styles.cash}>
                  <Text style={{ marginBottom: 4, fontSize: 12, fontWeight: "700", color: H.text }}>Paying in Cash</Text>
                  <Text style={{ fontSize: 11, lineHeight: 16.5, textAlign: "center", color: H.sub }}>Please pay {fixed(total)} in cash to the professional. Once they initiate collection, the verification OTP will appear here.</Text>
                </View>
              ) : null}
              {code ? (
                <View style={styles.cash}>
                  <Text style={{ marginBottom: 8, fontSize: 12, lineHeight: 16, fontWeight: "700", color: H.text }}>Paying Cash? Share Verification Code</Text>
                  <View style={styles.code}><Text style={{ fontFamily: "monospace", fontSize: 24, lineHeight: 32, fontWeight: "700", letterSpacing: 6, color: H.brand }}>{code}</Text></View>
                  <Text style={{ marginTop: 10, fontSize: 11, lineHeight: 16.5, color: H.sub }}>Share with professional to confirm cash payment</Text>
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </Dialog>
  );
}

// ---------- Are you sure? ----------

/** `ask`: { title, message, label, onConfirm } or null. */
export function ConfirmBox({ ask, onClose }) {
  const [shown, setShown] = useState(ask);
  if (ask && ask !== shown) setShown(ask);
  const a = ask || shown;
  return (
    <Dialog visible={Boolean(ask)} onClose={onClose} style={styles.confirm}>
      {a ? (
        <>
          <Close onPress={onClose} style={{ position: "absolute", top: 16, right: 16, borderRadius: 10, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" }} />
          <View style={styles.alert}><CircleAlert size={32} color={H.red} /></View>
          <Text heading style={{ marginBottom: 8, fontSize: 20, lineHeight: 28, fontWeight: "500", textAlign: "center", color: H.text }}>{a.title}</Text>
          <Text style={{ marginBottom: 24, fontSize: 14, lineHeight: 20, textAlign: "center", color: H.sub }}>{a.message}</Text>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <HsButton title="Cancel" outline color={H.text} onPress={onClose} style={[styles.choice, { borderColor: H.border }]} textStyle={{ fontSize: 16 }} />
            <HsButton title={a.label || "Confirm"} color={H.red} onPress={() => { onClose(); a.onConfirm(); }} style={styles.choice} textStyle={{ fontSize: 16 }} />
          </View>
        </>
      ) : null}
    </Dialog>
  );
}

/** An order for several categories is several bookings; asks whether to cancel one or all. */
export function CancelScope({ visible, b, onClose, onPick }) {
  const others = b.groupSiblings || [];
  const it = b.serviceCategory || "this service";
  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ padding: 20, backgroundColor: "#fff" }}>
      <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "500", color: "#101828" }}>This order has more than one booking</Text>
      <Text style={{ marginTop: 6, fontSize: 12, lineHeight: 19.5, color: "#6a7282" }}>
        You booked <Text style={styles.named}>{it}</Text> together with <Text style={styles.named}>{others.map((s) => s.serviceCategory).filter(Boolean).join(", ") || "other categories"}</Text>. What would you like to cancel?
      </Text>
      <View style={{ gap: 8, marginTop: 16 }}>
        <HsButton title={`Cancel all ${others.length + 1} bookings`} color="#fb2c36" onPress={() => onPick(true)} style={{ height: 44, borderRadius: 14 }} textStyle={{ fontSize: 14 }} />
        <HsButton title={`Only cancel ${b.serviceCategory || "this booking"}`} outline color="#364153" onPress={() => onPick(false)} style={{ height: 44, borderRadius: 14, borderColor: "#e5e7eb" }} textStyle={{ fontSize: 14 }} />
        <Pressable accessibilityRole="button" onPress={onClose} style={{ paddingVertical: 10, alignItems: "center" }}><Text style={{ fontSize: 12, fontWeight: "600", color: "#99a1af" }}>Keep both</Text></Pressable>
      </View>
    </BottomSheet>
  );
}

// ---------- Partner level ----------

const LEVELS = {
  L1: { badge: "Gold Elite Partner", color: "#EAB308", desc: "Top-tier certified expert with proven elite track record and priority dispatch qualification." },
  L2: { badge: "Silver Partner", color: "#0D9488", desc: "Certified professional partner with verified experience and high customer satisfaction ratings." },
  L3: { badge: "Bronze Partner", color: "#D97706", desc: "Verified service partner committed to providing high-quality doorstep service." },
};
export function levelOf(b, config) {
  const v = [b?.workerId?.vendorId, b?.vendorId, b?.assignedTo].find((x) => x && typeof x === "object") || {};
  const key = String(v.currentLevel || b?.vendorLevel || (v.level ? `L${v.level}` : "L3")).toUpperCase();
  const own = config?.[key] || {};
  const base = LEVELS[key] || LEVELS.L3;
  return { badge: own.badge || base.badge, color: own.color || base.color, desc: own.desc || base.desc, badgeImage: own.badgeImage || "" };
}

export function LevelDialog({ visible, level, onClose }) {
  const company = useCompanyName();
  return (
    <Dialog visible={visible} onClose={onClose} style={[styles.confirm, { maxWidth: 384, alignItems: "center", backgroundColor: "#fff" }]}>
      <Close onPress={onClose} style={{ position: "absolute", top: 14, right: 14 }} />
      {level.badgeImage ? <Media src={level.badgeImage} width={80} contentFit="contain" style={{ width: 80, height: 80, marginBottom: 14 }} /> : <View style={[styles.alert, { backgroundColor: level.color }]}><Award size={32} color="#fff" /></View>}
      <Text style={{ marginBottom: 4, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 12, backgroundColor: `${level.color}15`, fontSize: 10, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: level.color }}>Verified Partner Tier</Text>
      <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "500", color: "#101828" }}>{level.badge}</Text>
      <Text style={{ marginBottom: 12, fontSize: 12, fontWeight: "600", color: "#6a7282" }}>{company} Certified Partner</Text>
      <View style={styles.claims}>
        {["Identity & Police background verified", `${company} certified & skill assessed`, "High customer rating & safety compliant"].map((t) => (
          <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><CircleCheck size={16} color="#00bc7d" /><Text style={{ flex: 1, fontSize: 12, fontWeight: "500", color: "#364153" }}>{t}</Text></View>
        ))}
      </View>
      <Text style={{ marginBottom: 16, fontSize: 11, lineHeight: 16, fontStyle: "italic", textAlign: "center", color: "#99a1af" }}>{`"${level.desc}"`}</Text>
      <HsButton title="Got it" color={level.color} onPress={onClose} style={{ alignSelf: "stretch", height: 36, borderRadius: 14 }} textStyle={{ fontSize: 12 }} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  close: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#f3f4f6" },
  rating: { padding: 0, maxHeight: "88%", borderRadius: 32, borderColor: H.border, backgroundColor: "#F8F9FA" },
  stars: { alignItems: "center", padding: 24, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  review: { minHeight: 100, padding: 16, paddingBottom: 28, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", fontSize: 12, textAlignVertical: "top", color: H.text },
  count: { position: "absolute", right: 12, bottom: 10, fontSize: 9, lineHeight: 13, fontWeight: "500", letterSpacing: 0.45, textTransform: "uppercase", color: H.muted },
  line: { fontSize: 11, lineHeight: 16.5 },
  charge: { flexDirection: "row", justifyContent: "space-between", marginTop: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: H.border },
  pay: { padding: 0, maxWidth: 384, maxHeight: "90%", borderRadius: 24, borderColor: H.border, backgroundColor: "#fff", overflow: "hidden" },
  payHead: { alignItems: "center", padding: 16, paddingTop: 20, borderBottomWidth: 1, borderBottomColor: H.border },
  category: { width: 48, height: 48, marginBottom: 8, borderRadius: 24, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FFD2B3", backgroundColor: "#FFF0E6" },
  badge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, borderWidth: 1, borderColor: "#FFD2B3", backgroundColor: "#FFF0E6", fontSize: 9, lineHeight: 14, fontWeight: "800", letterSpacing: 0.45, textTransform: "uppercase", color: H.brand },
  service: { marginBottom: 12, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, overflow: "hidden" },
  net: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: H.border },
  verified: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#BFEFD0", backgroundColor: "#EAFAF0" },
  off: { padding: 10, borderRadius: 8, borderWidth: 1, borderColor: "#FBDDAF", backgroundColor: "#FEF6E9", fontSize: 10, lineHeight: 15, fontWeight: "700", textTransform: "uppercase", color: "#fe9a00" },
  payBtn: { height: 36, borderRadius: 8 },
  rule: { flex: 1, height: 1, backgroundColor: H.border },
  cash: { alignItems: "center", padding: 14, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#f9fafb" },
  code: { paddingVertical: 8, paddingLeft: 24, paddingRight: 18, borderRadius: 14, borderWidth: 2, borderStyle: "dashed", borderColor: "#FFC399", backgroundColor: "#fff" },
  confirm: { maxWidth: 448, padding: 24, borderRadius: 24, borderColor: H.border, backgroundColor: H.card },
  alert: { width: 64, height: 64, marginBottom: 16, alignSelf: "center", borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: "#FDE9EA" },
  choice: { flex: 1, height: 52, borderRadius: 14 },
  named: { fontSize: 12, fontWeight: "600", color: "#364153" },
  claims: { alignSelf: "stretch", gap: 8, marginBottom: 16, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#f9fafb" },
});
