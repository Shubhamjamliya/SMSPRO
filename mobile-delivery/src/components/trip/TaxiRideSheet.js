// Port of DeliveryV2 components/modals/TaxiRideActionModal.jsx: to pickup → rider OTP / start →
// to drop → collect payment (online, QR or cash; polled every 3s) → complete.
import { Image } from "expo-image";
import { Banknote, CheckCircle2, Clock3, MapPin, Navigation, QrCode, Shield, Wallet } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from "react-native";
import { SLATE, Text, errorMessage } from "../kit";
import ActionSlider from "./ActionSlider";
import { CallButton, NavigateButton, OtpBoxes, TripSheet } from "./TripParts";

const ACCENT = "#FF6A00";
const PHASES = {
  to_pickup: { title: "Head to pickup", hint: "Swipe when you arrive at the passenger" },
  at_pickup: { title: "Verify & start", hint: "Ask the rider for their 6-digit OTP" },
  to_drop: { title: "Head to drop", hint: "Swipe when you reach the destination" },
  payment: { title: "Collect payment", hint: "Rider can pay online, or collect via QR / cash" },
  other: { title: "Ride update", hint: "" },
};

function Row({ label, value, strong, color }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, paddingVertical: 2 }}>
      <Text style={{ fontSize: 12, color: color || SLATE[600], fontWeight: strong ? "800" : "500", flexShrink: 1 }}>{label}</Text>
      <Text style={{ fontSize: 12, color: color || SLATE[900], fontWeight: strong ? "800" : "600" }}>{value}</Text>
    </View>
  );
}

export function FareBreakdown({ fare, breakdown, coupon }) {
  const b = breakdown || {};
  const f = fare || {};
  const waitMin = Number(b.waitingMin ?? f.waitingMin ?? 0);
  const billable = Number(b.billableWaitMin ?? 0);
  const rate = Number(b.perMinWaitRate ?? f.perMinWaitRate ?? 0);
  const discount = Number(b.discount ?? f.discount ?? coupon?.discountAmount ?? 0);
  const original = Number(b.originalTotal ?? f.originalTotal ?? 0);
  const surgeMult = Number(b.surgeMultiplier ?? f.surgeMultiplier ?? 0);
  const share = Number(b.driverShare ?? f.driverShare ?? 0);
  const rows = [
    ["Base fare", b.base ?? f.base],
    ["Distance", b.distance ?? f.distance],
    [waitMin > 0 ? `Waiting (${waitMin} min${billable > 0 && rate > 0 ? ` · ₹${rate}/min after free` : ""})` : "Waiting", b.waiting ?? f.waiting],
    [b.surgeSlotName || f.surgeSlotName || "Peak surge", b.timeSlotSurge ?? f.timeSlotSurge],
    ["Platform fee", b.platformFee ?? f.platformFee],
  ].filter(([, v]) => v != null && Number(v) !== 0);
  if (!rows.length && f.total == null && b.total == null) return null;
  return (
    <View style={{ borderRadius: 16, backgroundColor: SLATE[50], padding: 14 }}>
      <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.2, marginBottom: 6 }}>FARE BREAKDOWN</Text>
      {rows.map(([label, value]) => <Row key={label} label={label} value={`₹${Number(value).toFixed(0)}`} />)}
      {surgeMult > 1 ? <Row label="Distance surge" value={`${surgeMult.toFixed(1)}x`} /> : null}
      {discount > 0 ? <Row label={`Offer${b.couponCode || coupon?.code ? ` · ${b.couponCode || coupon?.code}` : ""}`} value={`−₹${discount.toFixed(0)}`} color="#059669" /> : null}
      {original > 0 && discount > 0 ? <Row label="Before offer" value={`₹${original.toFixed(0)}`} /> : null}
      <View style={{ borderTopWidth: 1, borderTopColor: SLATE[200], marginTop: 4, paddingTop: 4 }}>
        <Row label="Total" value={`₹${Number(b.total ?? f.total ?? 0).toFixed(0)}`} strong />
      </View>
      {share > 0 ? <Row label="Your share" value={`₹${share.toFixed(0)}`} color={ACCENT} strong /> : null}
    </View>
  );
}

export function RouteStops({ pickupAddress, dropAddress, emphasize }) {
  return (
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: "rgba(0,0,0,0.05)", padding: 12 }}>
      {[
        ["PICKUP", pickupAddress, "#10B981", "#059669", "pickup"],
        ["DROP", dropAddress, "#EF4444", "#EF4444", "drop"],
      ].map(([label, address, dot, fg, key], i) => (
        <View key={key} style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ alignItems: "center", paddingTop: 4 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot, opacity: emphasize === key ? 1 : 0.7 }} />
            {i === 0 ? <View style={{ flex: 1, minHeight: 20, borderLeftWidth: 1, borderStyle: "dashed", borderColor: SLATE[300], marginVertical: 4 }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i === 0 ? 10 : 0 }}>
            <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: fg }}>{label}</Text>
            <Text style={{ fontSize: 13, fontWeight: emphasize === key ? "700" : "500", marginTop: 2 }} numberOfLines={2}>{address}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function QrBlock({ url, caption }) {
  if (!url) return null;
  return (
    <View style={{ alignItems: "center", borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], padding: 14, gap: 8 }}>
      <Image source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(url)}` }} style={{ width: 160, height: 160 }} />
      <Text style={{ fontSize: 12, fontWeight: "600", color: SLATE[600] }}>{caption}</Text>
      <Pressable onPress={() => Linking.openURL(url)}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: ACCENT, textDecorationLine: "underline" }}>Open payment link</Text>
      </Pressable>
    </View>
  );
}

export function ActionButton({ icon: Icon, label, onPress, disabled, busy, color = "#0A0A0A", outline }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.btn, outline ? { borderWidth: 1.5, borderColor: color, backgroundColor: "#fff" } : { backgroundColor: color }, disabled && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.98 }] }]}
    >
      {busy ? <ActivityIndicator size="small" color={outline ? color : "#fff"} /> : <Icon size={18} color={outline ? color : "#fff"} />}
      <Text style={{ fontSize: 13, fontWeight: "800", color: outline ? color : "#fff" }}>{label}</Text>
    </Pressable>
  );
}

export default function TaxiRideSheet({ order, status, isWithinRange = true, distanceToTarget, eta, onArrivedPickup, onStartTrip, onReachDrop, onCompleteTrip, onCreateQr, onCollectCash, onRefreshPayment, onMinimize }) {
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [qrUrl, setQrUrl] = useState(order?.payment?.shortUrl || order?.payment?.qr?.shortUrl || "");

  const pickupAddress = order?.pickup?.address || order?.restaurantLocation?.address || "Pickup location";
  const dropAddress = order?.drop?.address || order?.customerLocation?.address || "Drop location";
  const fare = Number(order?.fare?.total ?? order?.fareEstimateTotal ?? order?.total ?? 0);
  const isPaid = String(order?.payment?.status || "pending").toLowerCase() === "paid";
  const phone = String(order?.rider?.phone || order?.userPhone || order?.user?.phone || order?.customerPhone || order?.phone || "").trim();
  const km = Number.isFinite(distanceToTarget) ? (distanceToTarget / 1000).toFixed(1) : null;
  const phase = status === "PICKING_UP" ? "to_pickup" : status === "REACHED_PICKUP" ? "at_pickup" : status === "AWAITING_PAYMENT" ? "payment" : status === "PICKED_UP" || status === "REACHED_DROP" ? "to_drop" : "other";
  const meta = PHASES[phase];
  const target = phase === "to_pickup" || phase === "at_pickup" ? order?.pickup || order?.restaurantLocation : order?.drop || order?.customerLocation;

  useEffect(() => {
    setQrUrl(order?.payment?.shortUrl || order?.payment?.qr?.shortUrl || "");
  }, [order?.payment?.shortUrl, order?.payment?.qr?.shortUrl]);

  useEffect(() => {
    if (status !== "AWAITING_PAYMENT" || isPaid || !onRefreshPayment) return undefined;
    const id = setInterval(() => onRefreshPayment()?.catch?.(() => {}), 3000);
    return () => clearInterval(id);
  }, [status, isPaid, onRefreshPayment]);

  useEffect(() => {
    setOtp("");
    setError("");
  }, [status, order?.id, order?._id]);

  const run = async (fn) => {
    if (!fn || submitting) return undefined;
    setSubmitting(true);
    setError("");
    try {
      return await fn();
    } catch (err) {
      setError(errorMessage(err, "Action failed"));
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <TripSheet onMinimize={onMinimize}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1.3, color: ACCENT }}>{`TAXI · ${order?.rideNumber || order?.orderId || "Taxi ride"}`.toUpperCase()}</Text>
            <Text style={{ fontSize: 22, fontWeight: "800", marginTop: 2 }}>{meta.title}</Text>
            {meta.hint ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{meta.hint}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end", gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <CallButton phone={phone} />
              {phase !== "payment" ? <NavigateButton location={target} address={phase === "to_drop" ? dropAddress : pickupAddress} color={ACCENT} /> : null}
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontSize: 10, fontWeight: "600", color: SLATE[400] }}>FARE</Text>
              <Text style={{ fontSize: 20, fontWeight: "900" }}>₹{Number.isFinite(fare) ? fare.toFixed(0) : "—"}</Text>
            </View>
          </View>
        </View>

        {phase !== "payment" && (km || eta) ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {km ? (
              <View style={styles.chip}>
                <Navigation size={12} color={SLATE[500]} />
                <Text style={styles.chipText}>{km} km</Text>
              </View>
            ) : null}
            {eta ? (
              <View style={styles.chip}>
                <Clock3 size={12} color={SLATE[500]} />
                <Text style={styles.chipText}>~{eta} min</Text>
              </View>
            ) : null}
            {!isWithinRange && phase === "to_pickup" ? (
              <View style={[styles.chip, { backgroundColor: "#FEF2F2" }]}>
                <Text style={[styles.chipText, { color: "#DC2626" }]}>Get closer to unlock</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {phase !== "payment" ? <RouteStops pickupAddress={pickupAddress} dropAddress={dropAddress} emphasize={phase === "to_drop" ? "drop" : "pickup"} /> : null}
        {error ? <Text style={{ fontSize: 12, fontWeight: "600", color: "#DC2626", textAlign: "center" }}>{error}</Text> : null}

        {phase === "to_pickup" ? (
          <ActionSlider
            disabled={!isWithinRange || submitting}
            label={submitting ? "Updating…" : "Slide when arrived at pickup"}
            lockedLabel={km ? `${km} km away · move closer` : "Get closer to pickup"}
            successLabel="Arrived ✓"
            onConfirm={() => run(onArrivedPickup)}
          />
        ) : null}

        {phase === "at_pickup" ? (
          <View style={{ gap: 12 }}>
            <View style={{ borderRadius: 16, backgroundColor: "#FFF7ED", padding: 14, gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Shield size={14} color={ACCENT} />
                <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1, color: ACCENT }}>RIDER OTP</Text>
              </View>
              <OtpBoxes value={otp} onChange={(v) => { setOtp(v); setError(""); }} length={6} color={ACCENT} border="#FED7AA" />
            </View>
            <ActionButton icon={CheckCircle2} label="Start trip" color={ACCENT} busy={submitting} disabled={otp.length !== 6 || submitting} onPress={() => run(() => onStartTrip(otp)).catch(() => {})} />
          </View>
        ) : null}

        {phase === "to_drop" ? (
          <ActionSlider disabled={submitting} label={submitting ? "Updating…" : "Slide when reached drop"} lockedLabel="Updating…" successLabel="Reached drop ✓" onConfirm={() => run(onReachDrop || onCompleteTrip)} />
        ) : null}

        {phase === "payment" ? (
          <View style={{ gap: 12 }}>
            <View style={{ borderRadius: 20, backgroundColor: "#0A0A0A", padding: 18 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.2 }}>AMOUNT DUE</Text>
              <Text style={{ fontSize: 34, fontWeight: "900", color: "#fff" }}>₹{Number.isFinite(fare) ? fare.toFixed(0) : "—"}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
                <MapPin size={12} color={SLATE[400]} />
                <Text style={{ fontSize: 12, color: SLATE[300], flex: 1 }} numberOfLines={1}>{dropAddress}</Text>
              </View>
            </View>
            <FareBreakdown fare={order?.fare} breakdown={order?.fareBreakdown} coupon={order?.coupon} />
            <Text style={[styles.status, isPaid ? { borderColor: "#A7F3D0", backgroundColor: "#ECFDF5", color: "#047857" } : { borderColor: "#FDE68A", backgroundColor: "#FFFBEB", color: "#78350F" }]}>
              {isPaid ? `Paid · ${String(order?.payment?.method || "online").replace(/_/g, " ")}` : "Payment pending — online, QR, or cash"}
            </Text>
            {!isPaid ? <QrBlock url={qrUrl} caption="Ask rider to scan & pay" /> : null}
            {!isPaid ? (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    icon={QrCode}
                    label="Take QR"
                    outline
                    color={ACCENT}
                    busy={submitting}
                    disabled={submitting}
                    onPress={() =>
                      run(async () => {
                        const d = await onCreateQr?.();
                        const url = d?.qr?.shortUrl || d?.ride?.payment?.shortUrl || d?.shortUrl;
                        if (url) setQrUrl(url);
                      }).catch(() => {})
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton icon={Banknote} label="Take cash" color="#059669" busy={submitting} disabled={submitting} onPress={() => run(onCollectCash).catch(() => {})} />
                </View>
              </View>
            ) : (
              <ActionButton icon={CheckCircle2} label="Mark ride complete" color="#059669" busy={submitting} disabled={submitting} onPress={() => run(onCompleteTrip).catch(() => {})} />
            )}
            {!isPaid ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Wallet size={14} color={SLATE[400]} />
                <Text style={{ fontSize: 12, color: SLATE[500] }}>Waiting for rider wallet / UPI…</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </TripSheet>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: SLATE[100], paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: "700", color: SLATE[700] },
  status: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, textAlign: "center", fontSize: 12, fontWeight: "700", overflow: "hidden" },
  btn: { minHeight: 52, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
});
