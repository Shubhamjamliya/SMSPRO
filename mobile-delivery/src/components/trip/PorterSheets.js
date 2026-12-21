// Ports of DeliveryV2 components/modals/PorterLoadingPanel.jsx (live loading timer with free
// minutes and overtime) and PorterDropActionModal.jsx (to drop → drop OTP → collect due → done).
import { Banknote, CheckCircle2, Clock3, MapPin, Navigation, Package, QrCode, Shield, Wallet } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getPorterLoadingElapsedMin, getPorterLoadingOvertimeCharge } from "../../lib/delivery/porterTripFlow";
import { SLATE, Text, errorMessage } from "../kit";
import ActionSlider from "./ActionSlider";
import { ActionButton, QrBlock } from "./TaxiRideSheet";
import { CallButton, NavigateButton, OtpBoxes, TripSheet } from "./TripParts";

const BLUE = "#2F6BFF";
const clock = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

export function PorterLoadingPanel({ trip }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (trip?.loadedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [trip?.loadedAt, trip?.loadingStartedAt]);
  const free = Math.max(0, Number(trip?.freeLoadingMinutes ?? 60));
  const rate = Math.max(0, Number(trip?.extraLoadingPerMinCharge ?? 3));
  const started = trip?.loadingStartedAt ? new Date(trip.loadingStartedAt).getTime() : null;
  const end = trip?.loadedAt ? new Date(trip.loadedAt).getTime() : now;
  const elapsed = started && Number.isFinite(started) ? Math.max(0, Math.floor((end - started) / 1000)) : getPorterLoadingElapsedMin(trip, now) * 60;
  const overtime = getPorterLoadingOvertimeCharge(trip, now);
  const freeSec = free * 60;
  const over = elapsed > freeSec;
  return (
    <View style={{ borderRadius: 20, borderWidth: 1, borderColor: "rgba(47,107,255,0.15)", padding: 16, gap: 14, marginBottom: 16 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: "rgba(47,107,255,0.08)", alignItems: "center", justifyContent: "center" }}>
          <Package size={22} color={BLUE} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: "800" }}>Parcel is being loaded</Text>
          <Text style={{ fontSize: 12, color: SLATE[500] }}>Free loading time is set by admin. Extra minutes are charged.</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={styles.stat}>
          <Text style={styles.statLabel}>ELAPSED</Text>
          <Text style={{ fontSize: 22, fontWeight: "800", color: over ? "#DC2626" : "#0F172A" }}>{clock(elapsed)}</Text>
        </View>
        <View style={styles.stat}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Clock3 size={12} color={SLATE[400]} />
            <Text style={styles.statLabel}>{over ? "OVERTIME" : "FREE LEFT"}</Text>
          </View>
          <Text style={{ fontSize: 18, fontWeight: "700", color: over ? "#DC2626" : BLUE, marginTop: 4 }}>{over ? `+${overtime.billable} min` : clock(Math.max(0, freeSec - elapsed))}</Text>
        </View>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: SLATE[100], overflow: "hidden" }}>
        <View style={{ height: "100%", width: `${Math.min(100, freeSec > 0 ? (elapsed / freeSec) * 100 : 100)}%`, backgroundColor: over ? "#DC2626" : BLUE }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 12, color: SLATE[500] }}>{`Free ${free} min · ₹${rate}/min after`}</Text>
        <Text style={{ fontSize: 12, fontWeight: "700", color: overtime.charge > 0 ? "#DC2626" : "#0F172A" }}>Extra ₹{overtime.charge.toFixed(0)}</Text>
      </View>
    </View>
  );
}

export function PorterLoadingSheet({ trip, onLoaded, onMinimize }) {
  return (
    <TripSheet onMinimize={onMinimize}>
      <PorterLoadingPanel trip={trip} />
      <ActionSlider label="Slide when parcel is loaded" successLabel="Loaded ✓" onConfirm={onLoaded} color={BLUE} />
    </TripSheet>
  );
}

export function PorterDropSheet({ order, status, isWithinRange = true, distanceToTarget = 0, eta, onReachDrop, onCollectCash, onCreateQr, onRefreshPayment, onCompleteTrip, onMinimize }) {
  const [otp, setOtp] = useState("");
  const [otpOk, setOtpOk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const phase = status === "AWAITING_PAYMENT" ? "payment" : status === "PICKED_UP" || status === "REACHED_DROP" ? "to_drop" : "other";
  const fareTotal = Number(order?.fare?.total ?? order?.total ?? 0);
  const method = String(order?.payment?.method || "cash").toLowerCase();
  const isCash = method === "cash" || method === "cod";
  const isPrepaid = ["wallet", "upi", "razorpay"].includes(method);
  const amountDue = Number(order?.payment?.extraDue ?? (isCash ? fareTotal : 0));
  const isPaid = amountDue <= 0.009;
  const dropAddress = order?.customerAddress || order?.drop?.address || order?.dropPoint?.address || "Drop location";
  const phone = order?.userPhone || order?.drop?.phone || order?.rider?.phone || "";
  const km = distanceToTarget > 0 && Number.isFinite(distanceToTarget) ? (distanceToTarget / 1000).toFixed(1) : order?.distanceKm ? Number(order.distanceKm).toFixed(1) : null;
  const overtime = Number(order?.fare?.waiting || 0);
  const billableMin = Number(order?.billableLoadingMin || order?.fare?.billableLoadingMin || 0);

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
    setOtpOk(false);
    setError("");
  }, [status, order?.id, order?._id, order?.tripId]);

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

  const dueLabel = isCash ? "Collect from customer" : amountDue > 0 ? "Extra / overtime due" : isPrepaid ? "Already paid — verify OTP" : "Already paid";

  return (
    <TripSheet onMinimize={onMinimize}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1.3, color: BLUE }}>{`PORTER · ${order?.tripNumber || order?.orderId || "Parcel"}`.toUpperCase()}</Text>
            <Text style={{ fontSize: 22, fontWeight: "800", marginTop: 2 }}>{phase === "payment" ? "Verify & collect" : "Head to drop"}</Text>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{phase === "payment" ? "Enter customer drop OTP, then collect payment" : "Swipe when you reach the drop location"}</Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <CallButton phone={phone} />
              {phase === "to_drop" ? <NavigateButton location={order?.drop || order?.customerLocation} address={dropAddress} color={BLUE} /> : null}
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontSize: 10, fontWeight: "600", color: SLATE[400] }}>{phase === "payment" ? "DUE" : "FARE"}</Text>
              <Text style={{ fontSize: 20, fontWeight: "900" }}>₹{(phase === "payment" ? amountDue : fareTotal).toFixed(0)}</Text>
            </View>
          </View>
        </View>

        {phase === "to_drop" && (km || eta) ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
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
          </View>
        ) : null}
        {error ? <Text style={{ fontSize: 12, fontWeight: "600", color: "#DC2626", textAlign: "center" }}>{error}</Text> : null}

        {phase === "to_drop" ? (
          <ActionSlider
            disabled={!isWithinRange || submitting}
            color={BLUE}
            label={submitting ? "Updating…" : "Slide when reached drop"}
            lockedLabel={km ? `${km} km away · move closer` : "Get closer to drop"}
            successLabel="Reached drop ✓"
            onConfirm={() => run(onReachDrop)}
          />
        ) : null}

        {phase === "payment" ? (
          <View style={{ gap: 12 }}>
            <View style={{ borderRadius: 20, backgroundColor: "#0A0A0A", padding: 18 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.2 }}>{dueLabel.toUpperCase()}</Text>
              <Text style={{ fontSize: 34, fontWeight: "900", color: "#fff" }}>₹{amountDue.toFixed(0)}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
                <MapPin size={12} color={SLATE[400]} />
                <Text style={{ fontSize: 12, color: SLATE[300], flex: 1 }} numberOfLines={1}>{dropAddress}</Text>
              </View>
            </View>
            <View style={{ borderRadius: 16, backgroundColor: SLATE[50], padding: 14, gap: 4 }}>
              {[
                ["Base trip", Number(order?.fareEstimateTotal || 0)],
                ...(overtime > 0 || billableMin > 0 ? [[`Loading overtime (${billableMin} min)`, overtime]] : []),
              ].map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ fontSize: 12, color: SLATE[600] }}>{k}</Text>
                  <Text style={{ fontSize: 12, fontWeight: "600" }}>₹{v.toFixed(0)}</Text>
                </View>
              ))}
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: SLATE[200], paddingTop: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: "800" }}>Trip total</Text>
                <Text style={{ fontSize: 12, fontWeight: "800" }}>₹{fareTotal.toFixed(0)}</Text>
              </View>
            </View>
            <View style={{ borderRadius: 16, backgroundColor: "rgba(47,107,255,0.05)", padding: 14, gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Shield size={14} color={BLUE} />
                <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1, color: BLUE }}>DROP OTP</Text>
              </View>
              <OtpBoxes value={otp} onChange={(v) => { setOtp(v); setOtpOk(false); setError(""); }} length={6} color={BLUE} border="rgba(47,107,255,0.3)" />
              {!otpOk ? (
                <ActionButton icon={CheckCircle2} label="Confirm OTP" color={BLUE} disabled={otp.length !== 6 || submitting} onPress={() => setOtpOk(true)} />
              ) : (
                <Text style={{ textAlign: "center", fontSize: 12, fontWeight: "700", color: "#059669" }}>OTP confirmed</Text>
              )}
            </View>
            <Text style={[styles.status, isPaid ? { borderColor: "#A7F3D0", backgroundColor: "#ECFDF5", color: "#047857" } : { borderColor: "#FDE68A", backgroundColor: "#FFFBEB", color: "#78350F" }]}>
              {isPaid ? "No balance due — complete after OTP" : isCash ? "COD — collect full fare via cash or QR" : "Prepaid — collect overtime via cash, QR, or customer wallet"}
            </Text>
            {!isPaid ? <QrBlock url={qrUrl} caption="Ask customer to scan & pay" /> : null}
            {!otpOk ? (
              <Text style={{ textAlign: "center", fontSize: 12, color: SLATE[500] }}>
                {!isPaid ? "Confirm drop OTP to unlock payment actions" : "Confirm drop OTP to complete delivery"}
              </Text>
            ) : !isPaid ? (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    icon={QrCode}
                    label="Take QR"
                    outline
                    color={BLUE}
                    busy={submitting}
                    disabled={submitting}
                    onPress={() =>
                      run(async () => {
                        const d = await onCreateQr?.(otp);
                        const url = d?.qr?.shortUrl || d?.trip?.payment?.shortUrl || d?.shortUrl;
                        if (url) setQrUrl(url);
                      }).catch(() => {})
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton icon={Banknote} label="Take cash" color="#059669" busy={submitting} disabled={submitting} onPress={() => run(() => onCollectCash?.(otp)).catch(() => {})} />
                </View>
              </View>
            ) : (
              <ActionButton icon={CheckCircle2} label="Mark delivery complete" color="#059669" busy={submitting} disabled={submitting} onPress={() => run(() => onCompleteTrip?.(otp)).catch(() => {})} />
            )}
            {!isPaid ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Wallet size={14} color={SLATE[400]} />
                <Text style={{ fontSize: 12, color: SLATE[500] }}>{isPrepaid ? "Customer can also pay overtime from the track page" : "Customer can also pay from the track page"}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </TripSheet>
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, borderRadius: 14, backgroundColor: SLATE[50], padding: 12 },
  statLabel: { fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: SLATE[100], paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: "700", color: SLATE[700] },
  status: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, textAlign: "center", fontSize: 12, fontWeight: "700", overflow: "hidden" },
});
