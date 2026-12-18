// The cards of the booking page (web BookingDetails and the pieces it uses).
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Award, Calendar, ChevronDown, ChevronRight, ChevronUp, CircleCheck, CircleX, Clock, FileText, House, IndianRupee, LoaderCircle, MapPin, Package, Phone, QrCode, Search, Star, User } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, View } from "react-native";
import {
  addonDue, addressText, billOf, bookedMinutes, codeOf, extraTotal, isMoving, isPaid, lineTotal, longDate, minutesText,
  partnerOf, payCodeOf, photoOf, ratingOf, shortDate, stageOf, starsOf, statusOf,
} from "../../screens/services/booking";
import { timeText } from "../../screens/services/slots";
import { useLoop } from "../home/anim";
import { Text } from "../ui";
import { money } from "./CheckoutSheets";
import { H, HsButton, idOf, Media } from "./ui";

const TEAL = "#009689";
const INDIGO = "#4f39f6";
export const fixed = (n) => `₹${(Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const call = (phone) => phone && Linking.openURL(`tel:${phone}`).catch(() => {});

export function Spin({ icon: Icon, size, color }) {
  const turn = useLoop(1000, { linear: true });
  return (
    <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
      <Icon size={size} color={color} />
    </Animated.View>
  );
}

export const IconBox = ({ icon: Icon, color, background, border, size = 32, glyph = size / 2, style }) => (
  <View style={[{ width: size, height: size, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: border, backgroundColor: background }, style]}>
    <Icon size={glyph} color={color} />
  </View>
);
const Caps = ({ children, style }) => <Text style={[styles.caps, style]}>{children}</Text>;
/** Android cannot dash one side of a border. */
export const DashedRule = () => (
  <View style={{ flexDirection: "row", height: 1, overflow: "hidden" }}>
    {Array.from({ length: 80 }, (_, i) => <View key={i} style={{ width: 4, height: 1, marginRight: 3, backgroundColor: "#d1d5dc" }} />)}
  </View>
);

/** Card whose title row folds it away. */
export function Fold({ title, icon, badge, children }) {
  const [open, setOpen] = useState(true);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={[styles.between, { paddingHorizontal: 14, paddingVertical: 12 }]}>
        <View style={[styles.row, { gap: 10, flexShrink: 1 }]}>
          {icon}
          <Text heading style={styles.cardTitle}>{title}</Text>
        </View>
        <View style={[styles.row, { gap: 8 }]}>
          {badge}
          <Chevron size={16} color="#99a1af" />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

// ---------- Where the booking stands ----------

export function Steps({ b }) {
  const at = stageOf(b);
  return (
    <View style={[styles.between, { paddingHorizontal: 4, paddingVertical: 8 }]}>
      <View style={styles.track}><View style={{ height: "100%", width: ["0%", "33%", "66%", "100%"][at], backgroundColor: H.brand }} /></View>
      {["Booked", "Assigned", "Started", "Done"].map((label, i) => {
        const on = i <= at;
        return (
          <View key={label} style={{ alignItems: "center", gap: 6 }}>
            <View style={[styles.step, on && { borderColor: H.brand, backgroundColor: H.brand }]}>
              {i === 0 ? <CircleCheck size={14} color="#fff" /> : <Text style={{ fontSize: 10, lineHeight: 14, fontWeight: "700", color: on ? "#fff" : H.sub }}>{i + 1}</Text>}
            </View>
            <Text style={{ fontSize: 9, lineHeight: 13.5, fontWeight: "700", letterSpacing: 0.45, textTransform: "uppercase", color: on ? H.brand : H.sub }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export const CancelledNote = ({ b }) => {
  const reason = b.cancellationReason || b.cancelReason || b.cancellationDetails?.reason || b.cancelNotes || b.cancellation?.reason || b.reason;
  return (
    <View style={styles.cancelled}>
      <View style={[styles.row, { gap: 8 }]}>
        <CircleX size={16} color="#e7000b" />
        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#c10007" }}>This booking was {statusOf(b) === "no_vendors" ? "cancelled" : statusOf(b)}{b.cancelledBy ? ` by ${b.cancelledBy}` : ""}.</Text>
      </View>
      <View style={styles.reason}>
        <Text style={{ marginBottom: 2, fontSize: 12, lineHeight: 19.5, fontWeight: "700", color: "#9f0712" }}>Cancellation Reason:</Text>
        <Text style={{ fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: "#c10007" }}>{reason || "No specific reason provided"}</Text>
      </View>
    </View>
  );
};

const STAGES = {
  requested: ["Finding Expert", Search], searching: ["Finding Expert", Search], bidding: ["Bidding in Progress", IndianRupee],
  pending_admin: ["Pending Admin", Clock], awaiting_payment: ["Awaiting Payment", Clock], awaiting_next_visit: ["Next Visit Scheduled", Clock],
};

/** Shown until somebody has taken the booking. */
export function Finding({ b }) {
  const s = statusOf(b);
  const [label, Icon] = STAGES[s] || [s.replace(/_/g, " ") || "Pending", Clock];
  const admin = s === "pending_admin";
  return (
    <>
      <View style={styles.statusPill}>
        <Icon size={18} color="#D97706" />
        <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: "#D97706" }}>{label}</Text>
      </View>
      {["requested", "searching", "bidding", "pending_admin"].includes(s) ? (
        <View style={[styles.card, { padding: 24 }]}>
          <View style={[styles.row, { gap: 12, marginBottom: 16 }]}>
            <IconBox icon={Search} size={46} glyph={24} color="#fe9a00" background="#FDEFD9" border="#FBDDAF" />
            <View style={{ flex: 1 }}>
              <Text heading style={{ fontSize: 18, lineHeight: 22.5, fontWeight: "500", color: H.text }}>{admin ? "Routing to Admin" : "Finding Your Expert"}</Text>
              <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: "#e17100" }}>{admin ? "Manual Assignment Required" : s === "bidding" ? "Accepting Quotes" : "Broadcast in Progress"}</Text>
            </View>
          </View>
          <Text style={{ marginBottom: 16, fontSize: 14, lineHeight: 22.75, fontWeight: "500", color: H.sub }}>
            {admin
              ? "No immediate experts were available to accept your booking. We have routed your request to our admin team who will manually assign a professional to you shortly."
              : "We've sent your request to all verified experts in your area. You'll be notified automatically as soon as someone accepts."}
          </Text>
          <View style={[styles.inner, styles.row, { gap: 8, padding: 12 }]}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#ffd230" }} />
            <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, color: H.sub }}>{admin ? "Waiting for admin manual assignment..." : "Waiting for quotes from nearby partners..."}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
}

export function Partner({ b, phone, badge, onBadge }) {
  const partner = partnerOf(b);
  const photo = photoOf(b);
  const rating = ratingOf(b);
  const soon = b.bookingType === "instant" && b.timeSlot?.end && stageOf(b) < 3 && !["visited", "in_progress"].includes(statusOf(b));
  return (
    <View style={{ alignItems: "center", paddingVertical: 8 }}>
      <View style={{ marginBottom: 12 }}>
        <View style={styles.face}>{photo ? <Media src={photo} width={104} style={StyleSheet.absoluteFill} /> : <User size={48} color={H.sub} />}</View>
        <Pressable accessibilityLabel={badge?.badge || "Verified partner"} disabled={!badge?.badgeImage} onPress={onBadge} style={styles.faceBadge}>
          {badge?.badgeImage ? <Media src={badge.badgeImage} width={20} contentFit="contain" style={{ width: 20, height: 20 }} /> : <View style={styles.award}><Award size={16} color="#fff" /></View>}
        </Pressable>
      </View>
      <Text heading style={{ marginBottom: 8, fontSize: 18, lineHeight: 28, fontWeight: "500", color: H.text }}>{partner?.name || "Service Partner"}</Text>
      <View style={[styles.row, { gap: 10 }]}>
        {rating > 0 ? (
          <View style={styles.rating}>
            <Star size={14} color="#F59E0B" fill="#F59E0B" />
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#D97706" }}>{rating.toFixed(1)}</Text>
          </View>
        ) : null}
        {phone ? <Pressable accessibilityLabel="Call" hitSlop={10} onPress={() => call(phone)} style={styles.call}><Phone size={14} color="#EA580C" /></Pressable> : null}
      </View>
      {isMoving(b) ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/services/track/${idOf(b)}`)} style={styles.livePill}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#00c950" }} />
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: INDIGO }}>Live Tracking Active • View Map</Text>
          <ChevronRight size={14} color={INDIGO} />
        </Pressable>
      ) : null}
      {soon ? <Text style={styles.arrives}>⚡ Arrives within {b.timeSlot.end}</Text> : null}
    </View>
  );
}

export const ArrivalCode = ({ b }) => (
  <View style={styles.white}>
    <View style={[styles.row, { gap: 10, marginBottom: 12 }]}>
      <IconBox icon={MapPin} size={34} glyph={20} color={TEAL} background="#f0fdfa" border="#cbfbf1" />
      <View>
        <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#1e2939" }}>Verification OTP</Text>
        <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "500", color: "#99a1af" }}>Share when professional reaches</Text>
      </View>
    </View>
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginBottom: 12 }}>
      {codeOf(b).split("").map((d, i) => <View key={i} style={styles.digit}><Text style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", color: TEAL }}>{d}</Text></View>)}
    </View>
    <View style={styles.waiting}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#00bba7" }} />
      <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", color: "#6a7282" }}>Waiting for professional to reach your location</Text>
    </View>
  </View>
);

export const Arrived = () => (
  <View style={[styles.row, { gap: 16, padding: 20, borderRadius: 8, borderWidth: 1, borderColor: "#a4f4cf", backgroundColor: "#ecfdf5" }]}>
    <IconBox icon={CircleCheck} size={46} glyph={24} color="#009966" background="#d0fae5" border="#a4f4cf" />
    <View style={{ flex: 1 }}>
      <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "500", color: "#006045" }}>Professional Arrived</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#009966" }}>Expert is at your location and starting the work.</Text>
    </View>
  </View>
);

export const Finalizing = () => (
  <View style={[styles.card, styles.row, { gap: 16, padding: 24 }]}>
    <View style={styles.spinner}><Spin icon={LoaderCircle} size={24} color={H.brand} /></View>
    <View style={{ flex: 1 }}>
      <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "500", color: H.text }}>Finalizing Bill</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color: H.sub }}>Professional is finalizing payment details. Please wait a moment...</Text>
    </View>
  </View>
);

export function PlanBenefit({ b }) {
  const over = statusOf(b) === "work_done";
  return (
    <LinearGradient colors={["#00bc7d", "#009689", "#008236"]} style={{ padding: 24, borderRadius: 8 }}>
      <View style={[styles.row, { gap: 12, marginBottom: 16 }]}>
        <IconBox icon={CircleCheck} size={48} glyph={24} color="#fff" background="rgba(255,255,255,0.2)" border="rgba(255,255,255,0.3)" />
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "500", color: "#fff" }}>{over ? "Finalizing Bill" : "Plan Benefit Active"}</Text>
          <Text style={{ fontSize: 12, fontWeight: "500", color: "#d0fae5" }}>{over ? "Partner preparing final bill" : "Base service covered by your plan"}</Text>
        </View>
      </View>
      <View style={{ padding: 16, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(255,255,255,0.15)" }}>
        <Text style={{ marginBottom: 8, fontWeight: "700", color: "#fff" }}>Base Service Covered</Text>
        <Text style={{ fontSize: 14, lineHeight: 22.75, color: "#d0fae5" }}>Your base service fee is covered by your membership plan. {over ? "The partner is preparing the final bill for any additional charges." : "You may only need to pay for extra parts or services."}</Text>
      </View>
    </LinearGradient>
  );
}

// ---------- Paying ----------

export function PaymentCard({ b, busy, onPay, onOpen }) {
  const paid = b.paymentStatus === "success";
  const code = payCodeOf(b);
  return (
    <Pressable disabled={!code} onPress={onOpen} style={[styles.card, { padding: 12 }]}>
      <View style={[styles.row, { gap: 10, marginBottom: 10 }]}>
        <IconBox icon={paid ? CircleCheck : IndianRupee} color={paid ? "#00a63e" : TEAL} background={paid ? "#DFF6E7" : "#DCF3F1"} border={paid ? "#BDEDCE" : "#B6E6E1"} />
        <View style={{ flex: 1 }}>
          <Text heading style={styles.cardTitle}>{paid ? "Payment Received" : "Online Payment"}</Text>
          <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "500", color: H.sub }}>{paid ? "Transaction verified successfully" : "Complete your online payment"}</Text>
        </View>
      </View>
      {!paid ? (
        <>
          <Pressable accessibilityRole="button" disabled={busy} onPress={onPay} style={({ pressed }) => [styles.payNow, (pressed || busy) && { opacity: 0.7 }]}>
            <IndianRupee size={14} color="#fff" />
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>Pay Online Now</Text>
            <ChevronRight size={14} color="#fff" />
          </Pressable>
          {code && statusOf(b) === "work_done" ? (
            <View style={{ alignItems: "center", marginBottom: 10 }}>
              <Caps style={{ marginBottom: 6, fontSize: 9, letterSpacing: 0.9 }}>Verification Code</Caps>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {code.split("").map((d, i) => <View key={i} style={[styles.digit, { width: 32, height: 36, borderRadius: 4, backgroundColor: "#fff", borderColor: H.border }]}><Text style={{ fontSize: 16, fontWeight: "700", color: H.text }}>{d}</Text></View>)}
              </View>
              <Text style={styles.codeNote}>Share this code with the professional ONLY after your satisfaction</Text>
            </View>
          ) : null}
        </>
      ) : null}
      <View style={[styles.inner, styles.row, { gap: 8, padding: 10 }]}>
        {paid ? <CircleCheck size={16} color="#00c950" /> : <Clock size={16} color="#00bba7" />}
        <View style={{ flex: 1 }}>
          {paid ? (
            <Text style={styles.paidText}>{b.paymentMethod === "plan_benefit" ? "Covered by your Membership Plan" : statusOf(b) === "completed" ? "Booking completed successfully. Thank you for choosing us!" : "Your payment has been received successfully."}</Text>
          ) : (
            <>
              <Text style={styles.paidText}>Total Amount:  <Text style={{ fontSize: 12, fontWeight: "700", color: H.brand }}>{money(b.finalAmount || b.totalAmount)}</Text></Text>
              <Text style={{ marginTop: 2, fontSize: 9, lineHeight: 11, color: H.sub }}>Pay online above or prepare cash for the professional.</Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

export function PaymentNeeded({ b, busy, onPay, onHome, onCash }) {
  const addon = addonDue(b);
  const online = ["online", "razorpay"].includes(b.paymentMethod);
  return (
    <View style={[styles.card, { padding: 24 }]}>
      <View style={styles.rupee}><IndianRupee size={32} color={H.brand} /></View>
      <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "500", textAlign: "center", color: H.text }}>{addon ? "Addon Payment Pending" : online ? "Payment Required to Confirm" : "Payment Required"}</Text>
      <Text style={{ marginBottom: 16, fontSize: 14, lineHeight: 20, textAlign: "center", color: H.sub }}>
        {addon
          ? `An addon of ₹${addon.toFixed(2)} has been added to your service. Please pay online below, or hand over the cash directly to the professional.`
          : online
            ? "The professional has accepted your booking request. Please complete the online payment to confirm the slot and start the service."
            : "The professional has completed the work. Please choose a payment method to verify and close your booking."}
      </Text>
      <View style={{ gap: 12 }}>
        <HsButton title={addon ? `Pay Addon ₹${addon.toFixed(2)} Online` : "Pay Online (Razorpay/UPI)"} icon={IndianRupee} busy={busy} onPress={onPay} style={styles.big} textStyle={{ fontSize: 16 }} />
        {addon || !online ? <HsButton title={addon ? "Pay Cash to Professional" : "Pay at Home (After Service)"} icon={House} outline color={H.sub} disabled={busy} onPress={addon ? onCash : onHome} style={[styles.big, { boxShadow: "none", borderColor: H.border }]} textStyle={{ fontSize: 16 }} /> : null}
      </View>
    </View>
  );
}

// ---------- What was booked ----------

export const Place = ({ b }) => (
  <Fold title="Location & Schedule">
    <View style={{ gap: 12, padding: 14 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <IconBox icon={MapPin} color="#00bba7" background="#DCF3F1" border="#B6E6E1" />
        <View style={{ flex: 1 }}>
          <Caps style={styles.placeCaps}>Service address</Caps>
          <Text style={{ fontSize: 12, lineHeight: 16.5, fontWeight: "500", color: H.text }}>{addressText(b.address)}</Text>
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: H.divider }} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <IconBox icon={Calendar} color="#615fff" background="#E8E8FB" border="#CFCEFA" />
        <View style={{ flex: 1 }}>
          <Caps style={styles.placeCaps}>Slot</Caps>
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: H.text }}>{longDate(b.scheduledDate)}</Text>
          <Text style={{ fontSize: 12, lineHeight: 16, color: H.sub }}>{b.bookingType === "instant" ? "ASAP" : timeText(b.scheduledTime || b.timeSlot?.start) || "ASAP"}</Text>
        </View>
      </View>
    </View>
  </Fold>
);

const Line = ({ label, value, color, strong }) => (
  <View style={styles.between}>
    <Text style={[styles.line, color && { color }, strong && styles.strong]}>{label}</Text>
    {typeof value === "string" ? <Text style={[styles.line, { fontWeight: "600", color: color || H.text }, strong && styles.strong]}>{value}</Text> : value}
  </View>
);
const Free = () => <Text style={styles.free}>FREE</Text>;

const Fact = ({ image, letter, label, value }) => (
  <View style={[styles.row, { gap: 12 }]}>
    <View style={[styles.fact, letter && { borderColor: H.border, backgroundColor: H.divider }]}>
      {image ? <Media src={image} width={24} contentFit="contain" style={{ width: 24, height: 24 }} /> : letter ? <Text style={{ fontSize: 18, fontWeight: "900", color: H.sub }}>{letter}</Text> : <Package size={20} color="#00d5be" />}
    </View>
    <View style={{ flex: 1 }}>
      <Caps style={{ fontWeight: "600" }}>{label}</Caps>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text }}>{value}</Text>
    </View>
  </View>
);

function Item({ item }) {
  const minutes = bookedMinutes([item]);
  return (
    <View style={styles.item}>
      <View style={{ flex: 1 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <Text style={styles.times}>×{item.quantity || 1}</Text>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text }}>{item.card?.title || "Service"}</Text>
        </View>
        {item.selectedVariants?.length ? (
          item.selectedVariants.map((v, i) => <Text key={i} numberOfLines={1} style={styles.itemNote}><Text style={{ fontSize: 12, color: "#00bba7" }}>• </Text>{v.title || "Selected option"}{Number(v.quantity) > 1 ? ` ×${v.quantity}` : ""}</Text>)
        ) : item.card?.subtitle ? <Text numberOfLines={1} style={styles.itemNote}>{item.card.subtitle}</Text> : null}
        {minutes ? <Text style={styles.minutes}>⏱ {minutesText(minutes)} booked</Text> : null}
      </View>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: H.text }}>{money((item.card?.price || 0) * (item.quantity || 1))}</Text>
    </View>
  );
}

export function OrderSummary({ b }) {
  const instant = b.bookingType === "instant";
  const brand = b.brandName || b.bookedItems?.[0]?.brandName;
  const minutes = bookedMinutes(b.bookedItems);
  const fee = Number(b.instantMarkupCharged || b.instantMarkup || b.instantBookingMarkup) || 0;
  const visiting = Number(b.visitingCharges || b.visitationFee || b.visitingFee || b.visitationCharges) || 0;
  const tax = Number(b.tax) || Number(b.cgst || 0) + Number(b.sgst || 0);
  const other = Number(b.finalAmount || 0) - (Number(b.basePrice || 0) + fee + tax - Number(b.discount || 0));
  const picks = b.selectedConsultantProducts || [];
  const photos = b.customerUploadedImages || [];
  return (
    <Fold title="Order Summary" badge={<Text style={[styles.kind, instant && { color: "#bb4d00", borderColor: "#fee685", backgroundColor: "#fffbeb" }]}>{instant ? "⚡ Instant" : "📅 Scheduled"}</Text>}>
      <View style={{ gap: 10, padding: 12 }}>
        <Fact image={b.categoryIcon} label="Service Category" value={b.allServiceCategories?.length > 1 ? b.allServiceCategories.join(" + ") : b.serviceCategory || b.serviceName || "Service"} />
        {brand ? <><DashedRule /><Fact image={b.brandIcon || b.bookedItems?.[0]?.brandIcon} letter={brand[0]} label="Brand" value={brand} /></> : null}
        {b.bookedItems?.length ? (
          <>
            <DashedRule />
            <View style={{ gap: 8 }}>
              <Caps>Services Booked</Caps>
              {b.bookedItems.map((item, i) => <Item key={i} item={item} />)}
            </View>
          </>
        ) : null}
        {picks.length || photos.length ? (
          <>
            <DashedRule />
            <View style={{ gap: 8 }}>
              <Caps>Your Selections</Caps>
              {picks.map((p, i) => (
                <View key={i} style={[styles.item, styles.row, { gap: 8 }]}>
                  {p.image ? <Media src={p.image} width={32} style={{ width: 32, height: 32, borderRadius: 10 }} /> : null}
                  <Text numberOfLines={1} style={{ flex: 1, fontWeight: "600", color: H.text }}>{p.name}</Text>
                  {p.price > 0 ? <Text style={{ fontWeight: "700", color: H.text }}>{money(p.price)}</Text> : null}
                </View>
              ))}
              {photos.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{photos.map((url) => <Media key={url} src={url} width={76} style={{ width: 76, height: 76, borderRadius: 10, borderWidth: 1, borderColor: H.border }} />)}</View> : null}
            </View>
          </>
        ) : null}
        <DashedRule />
        <View style={{ gap: 8 }}>
          <Caps>Billing Breakdown</Caps>
          {minutes ? <Line label="Booked duration" value={minutesText(minutes)} /> : null}
          <Line label="Base Amount" value={fixed(b.basePrice)} />
          {Number(b.penalty) > 0 ? <Line label="Previous Penalty" value={fixed(b.penalty)} color="#e7000b" /> : null}
          {fee > 0 ? <Line label="Instant Booking Fee" value={fixed(fee)} /> : null}
          {b.paymentMethod === "plan_benefit" ? <Line label="Visiting Charges" value={<Free />} /> : visiting > 0 ? <Line label="Visiting Charges" value={fixed(visiting)} /> : other > 0.01 ? <Line label="Additional Charges" value={fixed(other)} /> : null}
          {b.discount > 0 ? <Line label="Discount Coupon" value={`-${fixed(b.discount)}`} color="#009966" /> : null}
          <View style={{ paddingTop: 4, borderTopWidth: 1, borderTopColor: "#f3f4f6" }}>
            <Line label="Payment Method" value={<Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: H.text }}>{b.paymentMethod === "plan_benefit" ? "Membership Benefit (Free)" : (b.paymentMethod || "Online").replace(/_/g, " ")}</Text>} />
          </View>
          <View style={styles.grand}>
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: H.text }}>Grand Total</Text>
            <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: H.brand }}>{fixed(b.finalAmount)}</Text>
          </View>
        </View>
      </View>
    </Fold>
  );
}

// ---------- The bill ----------

const PAID_BY = { "cash collected": "Cash Collected", "Qr online": "QR Online", online: "Online Paid", plan_benefit: "Plan Benefit" };
const BillHead = ({ icon: Icon, color = H.sub, children, style }) => (
  <View style={[styles.row, { gap: 6, marginBottom: 8 }, style]}><Icon size={14} color={color} /><Text heading style={{ fontSize: 10, lineHeight: 15, fontWeight: "500", letterSpacing: 0.5, textTransform: "uppercase", color: H.sub }}>{children}</Text></View>
);
const Count = ({ name, n, note }) => (
  <Text style={[styles.line, { flexShrink: 1 }]}>{name} <Text style={[styles.line, { opacity: 0.5 }]}>x{n || 1}</Text>{note ? <Text style={{ fontSize: 9, color: H.sub }}>{`\nHSN: ${note}`}</Text> : null}</Text>
);
const Amount = ({ children }) => <Text style={{ fontFamily: "monospace", fontSize: 12, lineHeight: 16, color: H.text }}>{children}</Text>;

function Detailed({ b, m }) {
  const online = b.paymentMethod !== "cash collected";
  const Way = online ? QrCode : IndianRupee;
  const tone = online ? "#ff6900" : "#00bc7d";
  const wayKnown = b.paymentMethod || b.paymentStatus === "success";
  return (
    <View>
      <BillHead icon={CircleCheck}>Services</BillHead>
      <View style={{ gap: 6, paddingLeft: 4 }}>
        {m.onPlan ? <Line label={m.name} value={<View style={[styles.row, { gap: 8 }]}><Text style={{ fontSize: 12, textDecorationLine: "line-through", color: H.sub, opacity: 0.5 }}>{fixed(m.base)}</Text><Free /></View>} /> : null}
        {m.extras.map((s, i) => <View key={i} style={styles.between}><Count name={s.name} n={s.quantity} /><Amount>{fixed(extraTotal(s))}</Amount></View>)}
        <Line label="Total Service" value={fixed(m.service)} color={H.text} strong />
        {m.promo > 0 ? <Line label={b.promoCode ? `Promo Discount (${b.promoCode}${m.promoPercent ? ` · ${m.promoPercent}%` : ""})` : "Promo Discount"} value={`-${fixed(m.promo)}`} color="#00a63e" /> : null}
        {m.voucher > 0 ? <Line label="Gift Voucher" value={`-${fixed(m.voucher)}`} color="#00a63e" /> : null}
        {m.points > 0 ? <Line label={`Loyalty Points Redeemed${b.loyaltyPointsRedeemed > 0 ? ` (${b.loyaltyPointsRedeemed} pts)` : ""}`} value={`-${fixed(m.points)}`} color="#00a63e" /> : null}
        {m.instantFee > 0 ? <><DashedRule /><Line label="⚡ Instant Booking Fee" value={fixed(m.instantFee)} /></> : null}
        {m.minCharge > 0 ? <><DashedRule /><Line label="Minimum Cart Charge" value={fixed(m.minCharge)} /></> : null}
      </View>
      {m.parts.length ? (
        <>
          <BillHead icon={Package} color="#ff6900" style={{ marginTop: 12, marginBottom: 6 }}>{"Parts & Material"}</BillHead>
          <View style={{ gap: 6, paddingLeft: 4 }}>
            {m.parts.map((p, i) => <View key={i} style={styles.between}><Count name={p.name} n={p.quantity} note={p.hsnCode} /><Amount>{fixed(lineTotal(p))}</Amount></View>)}
            <Line label="Total Parts" value={fixed(m.partsTotal)} color={H.text} strong />
          </View>
        </>
      ) : null}
      {m.transport > 0 ? (
        <View style={[styles.between, styles.ruled]}>
          <View style={[styles.row, { gap: 8 }]}><Package size={14} color="#ff8904" /><Text style={styles.capsLine}>Transport Charges</Text></View>
          <Amount>{fixed(m.transport)}</Amount>
        </View>
      ) : null}
      <View style={styles.grand}>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: H.text }}>Grand Total</Text>
        <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: H.brand }}>{fixed(m.total)}</Text>
      </View>
      {m.wallet > 0 ? (
        <View style={{ gap: 6, marginTop: 8 }}>
          <DashedRule />
          <Line label="Paid from Wallet" value={`-${fixed(m.wallet)}`} color="#9810fa" />
          {wayKnown ? <Line label={online ? (m.onPlan ? "PLAN BENEFIT" : "PAID ONLINE") : "PAID IN CASH"} value={fixed(m.rest)} color="#ff6900" /> : null}
        </View>
      ) : wayKnown ? (
        <View style={[styles.between, styles.ruled]}>
          <View style={[styles.row, { gap: 8 }]}><Way size={12} color={tone} /><Text style={styles.capsLine}>Payment Method</Text></View>
          <Text style={[styles.capsLine, { color: tone }]}>{(b.paymentMethod === "online" && !isPaid(b) ? "Online" : PAID_BY[b.paymentMethod]) || (b.paymentMethod || "Online").replace(/_/g, " ")}</Text>
        </View>
      ) : null}
      <Advance b={b} left={m.rest} />
    </View>
  );
}

const Advance = ({ b, left }) =>
  b.paymentMethod === "pay_at_home" && b.codAdvanceAmount > 0 ? (
    <View style={{ gap: 6, marginTop: 8 }}>
      <DashedRule />
      <Line label="Paid COD Advance" value={`-${fixed(b.codAdvanceAmount)}`} color="#00a63e" />
      <Line label="Amount Left (Pay at Home)" value={fixed(Math.max(0, left - b.codAdvanceAmount))} color={H.brand} strong />
    </View>
  ) : null;

function Simple({ b, m }) {
  const extras = b.extraCharges || [];
  const total = m.onPlan ? b.userPayableAmount || b.extraChargesTotal || 0 : b.finalAmount || m.base - (b.discount || 0) + (b.extraChargesTotal || 0) + m.instantFee + m.minCharge;
  return (
    <View style={{ gap: 10 }}>
      <Line label="Base Price" value={m.onPlan ? <View style={[styles.row, { gap: 8 }]}><Text style={{ fontSize: 12, textDecorationLine: "line-through", color: H.sub, opacity: 0.5 }}>{money(b.basePrice)}</Text><Free /></View> : money(b.basePrice)} />
      {!m.onPlan && b.discount > 0 ? <Line label="Discount" value={`-${money(b.discount)}`} color="#00c950" /> : null}
      {m.instantFee > 0 ? <><DashedRule /><Line label="⚡ Instant Booking Fee" value={money(m.instantFee)} /></> : null}
      {extras.length ? (
        <View style={[styles.inner, { gap: 8, padding: 12 }]}>
          <Caps>Extra Charges</Caps>
          {extras.map((x, i) => <Line key={i} label={`x${x.quantity || 1}  ${x.name}`} value={`+${money(x.total || x.price)}`} />)}
          <Line label="Total Extras" value={`+${money(b.extraChargesTotal)}`} color="#ff6900" strong />
        </View>
      ) : null}
      {b.minuteTimer?.startedAt && !b.minuteTimer.endedAt ? <><DashedRule /><Line label="⏱ Extra time, if any" value="added when the service ends" color="#fb2c36" /></> : null}
      <View style={[styles.between, styles.ruled, { marginTop: 0 }]}>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: H.text }}>Total Payable</Text>
        <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: H.text }}>{money(total)}</Text>
      </View>
      <Advance b={b} left={total} />
    </View>
  );
}

export function PaymentSummary({ b, onInvoice, making }) {
  const m = billOf(b);
  const pay = String(b.paymentStatus || "").toLowerCase();
  const paid = isPaid(b) || pay === "paid_online";
  const tone = paid ? ["#DFF7E7", "#BFEFD0", "#00c950"] : ["pending", "plan_covered", ""].includes(pay) ? ["#FBF4DC", "#F7E8B5", "#d08700"] : ["#FDE5E7", "#FBCBCE", "#fb2c36"];
  return (
    <Fold
      title={m.onPlan ? "Membership Benefit" : "Payment Summary"}
      icon={<IconBox icon={m.onPlan ? Award : IndianRupee} color={m.onPlan ? "#fe9a00" : "#009966"} background={m.onPlan ? "#FDEFD9" : "#DCF4EB"} border={m.onPlan ? "#FBDDAF" : "#B8EAD6"} />}
      badge={statusOf(b) === "completed" ? <View style={styles.done}><CircleCheck size={14} color="#16A34A" /><Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: "#16A34A" }}>Booking Completed</Text></View> : null}
    >
      <View style={{ padding: 14 }}>{m.bill ? <Detailed b={b} m={m} /> : <Simple b={b} m={m} />}</View>
      <View style={styles.payStatus}>
        <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.25, textTransform: "uppercase", color: H.sub }}>Payment Status</Text>
        <Text style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1, backgroundColor: tone[0], borderColor: tone[1], fontSize: 10, lineHeight: 15, fontWeight: "700", textTransform: "capitalize", color: tone[2] }}>
          {paid ? "Paid" : pay === "plan_covered" ? "Processing Bill" : pay.replace(/_/g, " ") || "Pending"}
        </Text>
      </View>
      {stageOf(b) === 3 && !addonDue(b) ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 }}>
          <HsButton title="Download Tax Invoice (PDF)" icon={FileText} color="#00a63e" busy={making} onPress={onInvoice} style={{ height: 36, borderRadius: 8 }} textStyle={{ fontSize: 12 }} />
        </View>
      ) : null}
    </Fold>
  );
}

// ---------- Special kinds of booking ----------

const VISITS = {
  pending: ["Pending", "#f3f4f6", "#4a5565"], assigned: ["Scheduled", "#fff7ed", "#ca3500"], on_the_way: ["On the way", "#fffbeb", "#bb4d00"],
  in_progress: ["In progress", "#eef2ff", "#432dd7"], completed: ["Completed", "#f0fdf4", "#008236"], cancelled: ["Cancelled", "#fef2f2", "#e7000b"],
};
export function VisitPlan({ plan }) {
  if (!plan?.isMultiVisit || !plan.visits?.length) return null;
  return (
    <View style={[styles.white, { borderRadius: 24, borderColor: "#e0e7ff" }]}>
      <View style={[styles.between, { marginBottom: 12 }]}>
        <View>
          <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#101828" }}>Your Visit Plan</Text>
          <Text style={{ marginTop: 2, fontSize: 12, color: "#6a7282" }}>Visit {Math.min(plan.currentVisitNumber, plan.totalVisits)} of {plan.totalVisits}{plan.completedVisitCount > 0 ? ` · ${plan.completedVisitCount} completed` : ""}</Text>
        </View>
        <Text style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: "#eef2ff", fontSize: 10, fontWeight: "700", textTransform: "uppercase", color: "#432dd7" }}>{plan.totalVisits} visits</Text>
      </View>
      <View style={{ gap: 8 }}>
        {plan.visits.map((v) => {
          const [label, background, color] = VISITS[v.status] || VISITS.pending;
          const done = v.status === "completed";
          const now = v.visitNumber === plan.currentVisitNumber && !done;
          return (
            <View key={v._id || v.visitNumber} style={[styles.visit, now && { borderColor: "#a3b3ff", backgroundColor: "#F5F7FF" }]}>
              <View style={[styles.visitNo, done ? { backgroundColor: "#dcfce7" } : now ? { backgroundColor: INDIGO } : { borderWidth: 1, borderColor: "#e5e7eb" }]}>
                {done ? <CircleCheck size={16} color="#008236" /> : <Text style={{ fontSize: 12, fontWeight: "700", color: now ? "#fff" : "#6a7282" }}>{v.visitNumber}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.between}>
                  <Text numberOfLines={1} style={{ flexShrink: 1, fontWeight: "600", color: "#101828" }}>{v.title}</Text>
                  <Text style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: background, fontSize: 10, fontWeight: "700", color }}>{label}</Text>
                </View>
                <View style={[styles.row, { gap: 4, marginTop: 4 }]}>
                  <Calendar size={12} color="#6a7282" />
                  <Text style={{ fontSize: 11, color: "#6a7282" }}>{v.scheduledDate ? shortDate(v.scheduledDate) : "Date TBD"}</Text>
                  {now ? <><MapPin size={12} color="#432dd7" style={{ marginLeft: 8 }} /><Text style={{ fontSize: 11, fontWeight: "600", color: "#432dd7" }}>Current visit</Text></> : null}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const pad = (n) => String(n).padStart(2, "0");
/** The clock of a by-the-minute service, on the server's time. */
export function ServiceTimer({ b }) {
  const t = b.minuteTimer;
  const running = !t.endedAt;
  const [now, setNow] = useState(() => Date.now());
  const [skew, setSkew] = useState(0);
  const [seen, setSeen] = useState(null);
  if (b.serverNow !== seen) {
    setSeen(b.serverNow);
    if (b.serverNow) setSkew(Number(b.serverNow) - now);
  }
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const booked = Number(t.bookedMinutes) || bookedMinutes(b.bookedItems) || 0;
  const elapsed = running ? Math.max(0, Math.floor((now + skew - new Date(t.startedAt).getTime()) / 1000)) : Number(t.elapsedSeconds) || 0;
  const blocks = Math.ceil(Math.max(0, elapsed - booked * 60) / 600);
  const extra = running ? blocks * 10 : Number(t.extraMinutes) || 0;
  const charge = running ? blocks * (Number(t.ratePer10) || 0) : Number(t.extraCharge) || 0;
  const red = "#c10007";
  return (
    <View style={[styles.white, { gap: 12, padding: 14, borderRadius: 14, borderColor: "#e5e7eb" }]}>
      <View style={styles.between}>
        <View style={[styles.row, { gap: 8 }]}><Clock size={14} color="#4a5565" /><Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase", color: "#4a5565" }}>Service timer</Text></View>
        <Text style={{ fontSize: 11, fontWeight: "600", color: "#6a7282" }}>{booked ? `${booked} min booked` : "Booked duration"}</Text>
      </View>
      <View style={{ alignItems: "center" }}>
        <Text style={{ fontFamily: "monospace", fontSize: 36, lineHeight: 40, fontWeight: "700", color: extra ? "#e7000b" : "#101828" }}>{pad(Math.floor(elapsed / 3600))}:{pad(Math.floor((elapsed % 3600) / 60))}:{pad(elapsed % 60)}</Text>
        <Text style={{ marginTop: 4, fontSize: 11, color: "#6a7282" }}>{running ? (extra ? "Over the booked time" : `of ${booked} min booked`) : "Service time"}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: "#f3f4f6" }}>
        <View style={{ height: 8, borderRadius: 4, width: `${booked ? Math.min(100, (elapsed / (booked * 60)) * 100) : 0}%`, backgroundColor: extra ? "#fb2c36" : "#00bc7d" }} />
      </View>
      {extra ? (
        <View style={{ gap: 2, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: "#fef2f2" }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: red }}>+{extra} min extra time</Text>
          <Text style={{ fontSize: 14, fontWeight: "900", color: red }}>{money(charge)} extra time charge</Text>
          {running && Number(t.ratePer10) > 0 ? <Text style={{ fontSize: 10, color: "#fb2c36" }}>{money(t.ratePer10)} per 10 min · counted per started 10 minutes</Text> : null}
          <Text style={{ fontSize: 10, lineHeight: 15, color: "#fb2c36" }}>{running ? "Final amount is confirmed when the service ends. You can then pay online, or in cash to the professional." : "Added to your bill — pay it online or in cash to the professional."}</Text>
        </View>
      ) : !running ? <Text style={{ paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "#d0fae5", backgroundColor: "#ecfdf5", fontSize: 12, fontWeight: "600", textAlign: "center", color: "#007a55" }}>Finished within the booked time — no extra charge</Text> : null}
    </View>
  );
}

const ORDER_TEXT = {
  awaiting_customer: "Final bill ready - confirm or continue with consultation only", awaiting_payment: "Online payment pending",
  cash_pending: "Cash selected - pay your consultant during this visit", paid: "Paid online - products booked", cash_collected: "Cash paid - products booked",
  declined: "No items booked - consultation only", cancelled: "No items booked - consultation only",
};
/** What the consultant proposed after the visit, for the customer to confirm or skip. */
export function ConsultantBill({ rec, busy, onOrder, onDecline }) {
  const state = rec.order?.status || "none";
  const open = ["none", "awaiting_customer", "awaiting_payment"].includes(state);
  return (
    <View style={[styles.card, { padding: 12, gap: 8 }]}>
      <Text heading style={styles.cardTitle}>Final Bill</Text>
      <DashedRule />
      {!rec.items?.length ? (
        <Text style={[styles.inner, { paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: "600", color: "#364153" }]}>No items booked - only the consultation visit was completed.</Text>
      ) : (
        <>
          <Caps>Final bill from your consultant</Caps>
          <Text style={styles.line}>{open ? "These are the items your consultant added after seeing your home. Confirm and pay online or in cash, or choose consultation only - you are not charged for items you skip." : "Items confirmed with your consultant for this booking."}</Text>
          <View style={{ borderWidth: 1, borderColor: H.border, borderRadius: 24, overflow: "hidden" }}>
            {rec.items.map((p, i) => (
              <View key={i} style={[styles.row, { gap: 12, padding: 12 }, i > 0 && { borderTopWidth: 1, borderTopColor: H.border }]}>
                <Media src={p.image} width={72} style={{ width: 72, height: 60, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" }} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontWeight: "600", color: H.text }}>{p.name}</Text>
                  <Text style={{ fontSize: 11, color: H.sub }}>Qty {p.quantity || 1} x {money(p.price)}</Text>
                </View>
                <Text style={{ fontWeight: "700", color: H.text }}>{money(lineTotal(p))}</Text>
              </View>
            ))}
          </View>
          {rec.note ? <Text style={[styles.line, { fontStyle: "italic" }]}>Consultant note: {rec.note}</Text> : null}
          <Line label="Total" value={money(rec.itemsTotal)} color={H.text} strong />
          {ORDER_TEXT[state] ? <Text style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "#a4f4cf", backgroundColor: "#ecfdf5", fontSize: 12, fontWeight: "600", color: "#007a55" }}>{ORDER_TEXT[state]}</Text> : null}
          {open ? (
            <>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <HsButton title="Pay online" color="#0F2444" disabled={busy} onPress={() => onOrder("online")} style={{ flex: 1, height: 40, borderRadius: 14 }} textStyle={{ fontSize: 12 }} />
                <HsButton title="Pay cash now" color="#009966" disabled={busy} onPress={() => onOrder("cash")} style={{ flex: 1, height: 40, borderRadius: 14 }} textStyle={{ fontSize: 12 }} />
              </View>
              <HsButton title="No products required - consultation only" outline color={H.sub} disabled={busy} onPress={onDecline} style={{ height: 36, borderRadius: 14, borderColor: H.border }} textStyle={{ fontSize: 12 }} />
              <Text style={{ fontSize: 11, textAlign: "center", color: H.sub }}>Payment is completed during the current consultant visit.</Text>
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

// ---------- After the work ----------

export function ReviewCard({ b, onWrite }) {
  const stars = starsOf(b);
  const review = b.rating?.review || b.review;
  if (!stars && stageOf(b) !== 3) return null;
  return (
    <View style={styles.card}>
      <LinearGradient colors={["#ff8904", "#f54900"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 4 }} />
      <View style={{ padding: 14 }}>
        <View style={[styles.row, { gap: 12, marginBottom: 12 }]}>
          <IconBox icon={Star} color={H.brand} background="#FDEADD" border="#FCD6BC" />
          <View>
            <Text heading style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: H.text }}>How was your experience?</Text>
            <Text style={styles.line}>Your feedback helps us improve.</Text>
          </View>
        </View>
        {stars ? (
          <View style={[styles.inner, { padding: 12, alignItems: "center" }]}>
            <Caps style={{ marginBottom: 8, color: H.brand }}>Your Rating</Caps>
            <View style={{ flexDirection: "row", gap: 6, marginBottom: 12 }}>
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={20} color={n <= stars ? H.brand : H.muted} fill={n <= stars ? H.brand : "transparent"} />)}
            </View>
            {review ? <Text style={styles.review}>{`"${review}"`}</Text> : null}
            <Text style={{ marginTop: 8, fontSize: 10, lineHeight: 15, fontWeight: "600", color: H.brand }}>Thank you for your feedback!</Text>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={onWrite}>
            <LinearGradient colors={["#F97316", "#EA580C"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ alignItems: "center", paddingVertical: 10, borderRadius: 8 }}>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>Write a Review</Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export const HelpButton = ({ icon: Icon, title, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, { flex: 1, alignItems: "center", gap: 4, padding: 10 }]}>
    <Icon size={16} color={H.sub} />
    <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: H.text }}>{title}</Text>
  </Pressable>
);

export const TrackAgent = ({ b }) => (
  <Pressable accessibilityRole="button" onPress={() => router.push(`/services/track/${idOf(b)}`)}>
    <LinearGradient colors={["#101828", "#1e2939"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.row, { justifyContent: "center", gap: 8, height: 41, borderRadius: 8 }]}>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.2)" }}><MapPin size={14} color="#fff" /></View>
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>Track Service Agent</Text>
    </LinearGradient>
  </Pressable>
);

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  card: { borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, overflow: "hidden", boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
  white: { padding: 16, borderRadius: 8, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#fff", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  inner: { borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  cardTitle: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: H.text },
  caps: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: H.sub },
  placeCaps: { marginBottom: 2, letterSpacing: 0.5 },
  line: { fontSize: 12, lineHeight: 16, color: H.sub },
  strong: { fontWeight: "700", color: H.text },
  capsLine: { fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase", color: H.sub },
  ruled: { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: H.border },
  grand: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, paddingTop: 10, borderTopWidth: 2, borderTopColor: H.border },
  track: { position: "absolute", left: "12%", right: "12%", top: 21, height: 2, backgroundColor: "#e5e7eb" },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  cancelled: { gap: 8, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: "#fef3f3" },
  reason: { marginLeft: 24, marginTop: 0, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: "#ffe2e2", backgroundColor: "#fffafa" },
  statusPill: { flexDirection: "row", alignItems: "center", alignSelf: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 16, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB" },
  face: { width: 112, height: 112, borderRadius: 56, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: "#fff", backgroundColor: "#f3f4f6", boxShadow: "0px 0px 0px 1px rgba(229,231,235,0.6), 0px 4px 6px rgba(0,0,0,0.1)" },
  faceBadge: { position: "absolute", right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  award: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: INDIGO },
  rating: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB" },
  call: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FFEDD5", backgroundColor: "#FFF7ED" },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: "#c6d2ff", backgroundColor: "#eef2ff" },
  arrives: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, borderWidth: 1, borderColor: "#fef9c2", backgroundColor: "#fefce8", fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#a65f00" },
  digit: { width: 40, height: 48, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#e5e7eb", backgroundColor: "#f9fafb" },
  waiting: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#f9fafb" },
  spinner: { width: 48, height: 48, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FCD6BC", backgroundColor: "#FDEADD" },
  payNow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 32, marginBottom: 10, borderRadius: 8, backgroundColor: H.brand },
  codeNote: { marginTop: 6, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", fontSize: 8, lineHeight: 12, fontWeight: "500", color: H.sub },
  paidText: { fontSize: 11, lineHeight: 14, fontWeight: "600", color: H.text },
  rupee: { width: 64, height: 64, marginBottom: 12, alignSelf: "center", borderRadius: 32, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FCD6BC", backgroundColor: "#FDEADD" },
  big: { height: 52, borderRadius: 8, boxShadow: "0px 6px 12px rgba(0,0,0,0.1)" },
  kind: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: "#c6d2ff", backgroundColor: "#eef2ff", fontSize: 10, lineHeight: 15, fontWeight: "700", color: "#432dd7" },
  fact: { width: 38, height: 38, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#B6E6E1", backgroundColor: "#DCF3F1" },
  item: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, backgroundColor: "#fff" },
  itemNote: { marginTop: 2, marginLeft: 32, fontSize: 12, lineHeight: 16, color: H.sub },
  times: { paddingHorizontal: 6, borderRadius: 4, borderWidth: 1, borderColor: "#B6E6E1", backgroundColor: "#E5F8F6", fontSize: 12, lineHeight: 18, fontWeight: "700", color: TEAL },
  minutes: { alignSelf: "flex-start", marginTop: 4, marginLeft: 32, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#fff7ed", fontSize: 11, fontWeight: "700", color: "#ca3500" },
  free: { paddingHorizontal: 6, borderRadius: 4, borderWidth: 1, borderColor: "#B8EAD6", backgroundColor: "#DCF4EB", fontSize: 10, lineHeight: 15, fontWeight: "700", color: "#00bc7d" },
  done: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 12, borderWidth: 1, borderColor: "#BBF7D0", backgroundColor: "#EBFBF0" },
  payStatus: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1, borderTopColor: H.border, backgroundColor: "#fff" },
  visit: { flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#fcfcfd" },
  visitNo: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  review: { alignSelf: "stretch", padding: 10, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, fontSize: 12, lineHeight: 19.5, fontWeight: "500", fontStyle: "italic", textAlign: "center", color: H.text },
});
