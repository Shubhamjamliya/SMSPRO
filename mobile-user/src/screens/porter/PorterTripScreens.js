// The booked trip: web porter/user/pages/FindingPartner.jsx, PartnerAssigned.jsx, ParcelTracking.jsx.
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Check, Clock3, MapPin, Navigation, Package, Search, Shield, ShieldAlert, Smartphone, Star, Wallet } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DROP_OTP_STATUSES, formatTripStatusLabel, isTripCancelled, OTP_VISIBLE_STATUSES, partnerFromTrip, TRACKING_TIMELINE, trackingStageIndex } from "../../api/porter";
import { useLoop } from "../../components/home/anim";
import { MapSketch, TripMap } from "../../components/porter/PorterMaps";
import { Avatar, BlueCard, Btn, CallButton, CreamPage, OtpCard, PorterPage, RouteCard, SectionTitle, useBlue } from "../../components/porter/ui";
import { Skeleton, Text } from "../../components/ui";
import { usePorter } from "../../context/PorterContext";
import { goTo } from "../../navigation/back";
import { B, hasPoint, INK, inr, loadingClock, mmss, needsPayment, ORANGE, rupee, titleCase, tripTotal } from "./lib";
import { STATUS_TONE } from "./PorterShipmentScreens";
import useTrip, { useTripPayment } from "./useTrip";

const isSearching = (trip) => ["quoted", "searching"].includes(trip.status) && !trip.dispatch?.deliveryPartnerId;
const replace = (path) => router.replace(path);

const Pulse = ({ range, duration = 1500, delay = 0, prop = "scale", style, children }) => {
  const value = useLoop(duration, { delay, pingPong: true }).interpolate({ inputRange: [0, 1], outputRange: range });
  return <Animated.View style={[style, prop === "scale" ? { transform: [{ scale: value }] } : { opacity: value }]}>{children}</Animated.View>;
};

// ---------- Searching ----------

export function PorterFindingScreen() {
  const insets = useSafeAreaInsets();
  const { activeTripId, ready, resetBooking } = usePorter();
  const { trip, error, reload, apply } = useTrip(activeTripId, {
    every: 3000,
    onTrip: (next) => {
      if (!isTripCancelled(next.status) && (next.driver?.id || !isSearching(next))) replace("/porter/partner-assigned");
    },
  });
  const [paying, pay] = useTripPayment();

  if (!ready) return null;
  const home = () => goTo("/porter");
  const payNow = async (method) => {
    const paid = await pay(trip, method);
    if (!paid) return;
    apply(paid);
    reload();
  };

  let title;
  let body;
  let action;
  if (!activeTripId) {
    title = "No active booking";
    body = "Complete a booking to start searching for a partner.";
    action = <Btn title="Back to home" onPress={home} />;
  } else if (isTripCancelled(trip?.status)) {
    title = "No partner found";
    body = trip.cancelReason || "No delivery partner accepted your request. Booking cancelled.";
    action = (
      <Btn
        title="Book again"
        onPress={() => {
          resetBooking();
          home();
        }}
      />
    );
  } else if (needsPayment(trip)) {
    title = "Payment pending";
    body = `Pay ${rupee(tripTotal(trip))} to start searching for a delivery partner.`;
    action = (
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Btn outline title="Wallet" icon={Wallet} busy={paying} onPress={() => payNow("wallet")} style={{ flex: 1 }} />
          <Btn title="Pay online" icon={Smartphone} busy={paying} onPress={() => payNow("upi")} style={{ flex: 1 }} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push("/porter/cancel?backTo=/porter/finding-partner")} style={{ alignItems: "center", paddingVertical: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: "#6a7282" }}>Cancel booking</Text>
        </Pressable>
      </View>
    );
  } else if (error && !trip) {
    title = "Could not continue";
    body = error.message || "Failed to check booking status";
    action = <Btn title="Back to home" onPress={home} />;
  }

  return (
    <CreamPage title="Finding partner" subtitle="Matching you with a nearby delivery partner" bare>
      <View style={{ flex: 1 }}>
        <MapSketch height="100%" />
        <LinearGradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.95)", "#fff"]} locations={[0, 0.3, 1]} style={[styles.panel, { paddingBottom: 40 + insets.bottom }]}>
          {title ? (
            <>
              <Text heading style={styles.panelTitle}>{title}</Text>
              <Text style={[styles.panelText, { marginTop: 8, marginBottom: 16 }]}>{body}</Text>
              {action}
            </>
          ) : (
            <>
              <Pulse range={[1, 1.05]} style={styles.search}>
                <Search size={28} color={ORANGE} />
              </Pulse>
              <Text heading style={styles.panelTitle}>Searching for delivery partner</Text>
              <Text style={[styles.panelText, { marginTop: 4 }]}>Finding the best partner for your {trip?.vehicle?.name || "delivery"} shipment</Text>
              <View style={{ marginTop: 16, flexDirection: "row", justifyContent: "center", gap: 8 }}>
                {[0, 1, 2].map((i) => (
                  <Pulse key={i} prop="opacity" range={[0.3, 1]} duration={1000} delay={i * 200} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE }} />
                ))}
              </View>
              <View style={styles.secure}>
                <Package size={16} color={ORANGE} />
                <Text style={{ flexShrink: 1, fontSize: 12, lineHeight: 18, fontWeight: "600", color: "#4a5565" }}>Your parcel details are shared securely with the partner</Text>
              </View>
            </>
          )}
        </LinearGradient>
      </View>
    </CreamPage>
  );
}

// ---------- Partner assigned ----------

const MOVED_ON = /^(loading|in_transit|at_drop|awaiting_payment|completed|cancelled)/;

export function PorterAssignedScreen() {
  // `stay`: opened from tracking to see the partner, so it does not jump straight back there.
  const { stay } = useLocalSearchParams();
  const { activeTripId, ready } = usePorter();
  const { trip, error, reload } = useTrip(activeTripId, {
    every: 5000,
    onTrip: (next) => {
      if (isSearching(next)) replace("/porter/finding-partner");
      else if (!stay && MOVED_ON.test(next.status)) replace("/porter/tracking");
    },
  });
  if (!ready) return null;

  const partner = partnerFromTrip(trip);
  if (!activeTripId || !partner) {
    const [text, label, act] = !activeTripId
      ? ["No active shipment. Start a new parcel booking.", "Send a parcel", () => goTo("/porter")]
      : error && !trip
        ? [error.message || "Could not load partner details", "Retry", reload]
        : [];
    return (
      <CreamPage title="Partner assigned" subtitle={label ? undefined : "Loading partner details…"}>
        {label ? (
          <>
            <Text style={{ color: "#6a7282" }}>{text}</Text>
            <Btn title={label} color={B} onPress={act} style={{ marginTop: 16 }} />
          </>
        ) : (
          <View style={{ alignItems: "center", gap: 8, paddingTop: 140 }}>
            <ActivityIndicator color={B} size="large" />
            <Text style={{ fontSize: 13, color: "#6a7282" }}>Fetching accepted partner…</Text>
          </View>
        )}
      </CreamPage>
    );
  }

  const otp = OTP_VISIBLE_STATUSES.has(trip.status) ? String(trip.deliveryOtp || "") : "";
  const track = () => goTo("/porter/tracking");
  const canCancel = !/^(in_transit|at_drop|awaiting_payment|completed|cancelled)/.test(trip.status);
  return (
    <CreamPage
      title="Partner assigned"
      subtitle={trip.tripNumber || "Share OTP at pickup"}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Safety and SOS" hitSlop={12} onPress={() => router.push("/porter/sos?backTo=/porter/partner-assigned")}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: B }}>SOS</Text>
        </Pressable>
      }
      footer={
        <View style={{ flexDirection: "row", gap: 8 }}>
          {canCancel ? <Btn outline ink={B} title="Cancel" onPress={() => router.push("/porter/cancel")} style={{ flex: 1 }} /> : null}
          <Btn title="Track parcel" icon={Navigation} color={B} onPress={track} style={{ flex: 2 }} />
        </View>
      }
    >
      <MapSketch height={180} style={{ borderRadius: 24, marginBottom: 16 }} />
      <View style={[styles.card, styles.between, { marginBottom: 12, paddingHorizontal: 16, paddingVertical: 12 }]}>
        <View>
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.25, color: "#94A3B8" }}>STATUS</Text>
          <Text style={{ lineHeight: 21, fontWeight: "800", color: INK }}>{titleCase(formatTripStatusLabel(trip.status))}</Text>
        </View>
        <View style={styles.live}>
          <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: B }}>Live</Text>
        </View>
      </View>

      <View style={[styles.card, { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16, padding: 16 }]}>
        <Avatar partner={partner} size={56} color={B} soft="#EEF3FF" />
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: INK }}>{partner.name}</Text>
          {partner.rating > 0 || partner.trips > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Star size={14} color="#ffb900" fill="#ffb900" />
              <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "700", color: "#6a7282" }}>{partner.rating > 0 ? partner.rating.toFixed(1) : "—"}</Text>
              {partner.trips > 0 ? <Text style={{ fontSize: 12, lineHeight: 18, color: "#6a7282" }}>· {partner.trips} deliveries</Text> : null}
            </View>
          ) : null}
          <Text style={{ fontSize: 12, lineHeight: 18, color: "#4a5565" }}>{partner.vehicle} · {partner.vehicleNumber}</Text>
        </View>
        <CallButton phone={partner.phone} color={B} />
      </View>

      {otp ? <OtpCard label="Pickup OTP" otp={otp} hint="Share this OTP only when handing over the parcel" onCopy background="#F3F7FF" style={{ marginBottom: 16 }} /> : null}

      <View style={[styles.card, { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16, padding: 12 }]}>
        <Shield size={16} color={B} />
        <Text style={{ flex: 1, fontSize: 12, lineHeight: 18, color: "#4a5565" }}>Parcel insured up to ₹5,000 · Live tracking enabled</Text>
      </View>

      <View style={[styles.card, { padding: 16 }]}>
        <View style={styles.between}>
          <Text style={{ fontSize: 13, color: "#6a7282" }}>Delivery fare</Text>
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: INK }}>{inr(tripTotal(trip))}</Text>
        </View>
        {Number(trip.durationMin) > 0 ? <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16.5, color: "#99a1af" }}>ETA ~{Math.max(1, Math.round(trip.durationMin))} min</Text> : null}
      </View>
    </CreamPage>
  );
}

// ---------- Tracking ----------

function LoadingTimer({ trip }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (trip.loadedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [trip.loadedAt]);
  const c = loadingClock(trip, now);
  const over = c.seconds > c.freeSeconds;
  const red = "#DC2626";
  return (
    <View style={[styles.card, { padding: 16 }]}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={styles.timerIcon}>
          <Package size={20} color={B} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800", color: INK }}>Parcel is being loaded</Text>
          <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 18, color: "#64748B" }}>The first {c.free} minutes of loading are free. Extra minutes are charged.</Text>
        </View>
      </View>
      <View style={[styles.between, { marginTop: 16, alignItems: "flex-end" }]}>
        <View>
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: "#94A3B8" }}>ELAPSED</Text>
          <Text style={{ marginTop: 4, fontSize: 32, lineHeight: 36, fontWeight: "800", letterSpacing: -0.8, fontVariant: ["tabular-nums"], color: over ? red : INK }}>{mmss(c.seconds)}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Clock3 size={14} color="#64748B" />
            <Text style={{ fontSize: 11, fontWeight: "600", color: "#64748B" }}>{over ? "Overtime" : "Free left"}</Text>
          </View>
          <Text style={{ marginTop: 4, fontSize: 18, lineHeight: 27, fontWeight: "700", fontVariant: ["tabular-nums"], color: over ? red : B }}>{over ? `+${c.billable} min` : mmss(c.freeSeconds - c.seconds)}</Text>
        </View>
      </View>
      <View style={styles.bar}>
        <View style={{ height: "100%", borderRadius: 4, width: `${c.freeSeconds > 0 ? Math.min(100, (c.seconds / c.freeSeconds) * 100) : 100}%`, backgroundColor: over ? red : B }} />
      </View>
      <View style={[styles.between, { marginTop: 12 }]}>
        <Text style={{ fontSize: 12, fontWeight: "500", color: "#64748B" }}>Free {c.free} min · ₹{c.rate}/min after</Text>
        <Text style={{ fontSize: 12, fontWeight: "700", color: c.charge > 0 ? red : INK }}>Extra {rupee(c.charge)}</Text>
      </View>
    </View>
  );
}

function PaymentDue({ due, cash, dropOtp, busy, onPay }) {
  const t = useBlue();
  const text = [styles.small, { color: t.muted }];
  return (
    <View style={styles.due}>
      {due > 0 ? (
        <>
          <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", letterSpacing: 0.28, color: "#B54708" }}>{cash ? "PAY ON DELIVERY" : "LOADING OVERTIME DUE"}</Text>
          <Text style={{ marginTop: 4, marginBottom: 8, fontSize: 26, lineHeight: 30, fontWeight: "700", color: t.text }}>{rupee(due)}</Text>
          <Text style={text}>{cash ? "Pay online or from wallet, or share the drop OTP for cash / QR collection." : "Pay the overtime online or from wallet, then share the drop OTP."}</Text>
        </>
      ) : (
        <Text style={text}>{cash ? "Payment received." : "Trip is prepaid."} Share the drop OTP so your partner can complete delivery.</Text>
      )}
      {dropOtp ? <OtpCard label="Drop OTP" otp={dropOtp} hint="Share this OTP with your partner at drop" color={t.primary} style={{ marginTop: 12 }} /> : null}
      {due > 0 ? (
        <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
          <Btn outline ink={t.primary} icon={Wallet} title="Wallet" busy={busy} onPress={() => onPay("wallet")} style={styles.payBtn} />
          <Btn color={t.primary} icon={Smartphone} title="Pay online" busy={busy} onPress={() => onPay("upi")} style={styles.payBtn} />
        </View>
      ) : (
        <Text style={styles.settled}>No balance due — waiting for partner to complete delivery</Text>
      )}
    </View>
  );
}

function Progress({ status }) {
  const t = useBlue();
  const stage = trackingStageIndex(status);
  const delivered = status === "completed";
  return (
    <BlueCard style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
      {TRACKING_TIMELINE.map((s, i) => {
        const done = i < stage || (delivered && i === stage);
        const current = i === stage && !delivered;
        const mark = (
          <View key={String(done || current)} style={[styles.mark, { backgroundColor: done || current ? t.primary : "#EEF2F8" }]}>
            {done ? <Check size={16} color="#fff" strokeWidth={3} /> : <Text style={{ fontSize: 12, fontWeight: "600", color: current ? "#fff" : "#98A2B3" }}>{i + 1}</Text>}
          </View>
        );
        return (
          <View key={s.id} style={{ flexDirection: "row", gap: 12, minHeight: 48, paddingVertical: 10 }}>
            {i < TRACKING_TIMELINE.length - 1 ? <View style={[styles.rail, { backgroundColor: i < stage ? t.primary : "#E6EAF0" }]} /> : null}
            {current ? <Pulse range={[1, 1.1]}>{mark}</Pulse> : mark}
            <View style={{ flex: 1, paddingTop: 2 }}>
              <Text style={{ fontSize: 13.5, lineHeight: 20, fontWeight: current ? "600" : "500", color: current ? t.primary : done ? t.text : "#98A2B3" }}>{s.label}</Text>
              {current ? <Text style={{ fontSize: 11.5, lineHeight: 17, color: t.muted }}>Updated just now</Text> : null}
            </View>
          </View>
        );
      })}
    </BlueCard>
  );
}

export function PorterTrackingScreen() {
  const t = useBlue();
  const { activeTripId, ready, resetBooking } = usePorter();
  const { trip, error, reload, apply } = useTrip(activeTripId, {
    onTrip: (next) => isSearching(next) && replace("/porter/finding-partner"),
  });
  const [paying, pay] = useTripPayment();
  if (!ready) return null;

  if (!activeTripId || !trip) {
    const failed = activeTripId && error;
    return (
      <PorterPage title="Track parcel" subtitle={activeTripId && !error ? "Loading live tracking…" : undefined}>
        {activeTripId && !error ? (
          [240, 88, 200].map((height) => <Skeleton key={height} style={{ height, marginBottom: 12, borderRadius: 18, backgroundColor: "#fff" }} />)
        ) : (
          <BlueCard style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: t.text }}>{failed ? "Could not load tracking" : "No active shipment"}</Text>
            <Text style={[styles.small, { marginTop: 4, textAlign: "center", color: t.muted }]}>{failed ? error.message : "Book a delivery and you can follow it live here."}</Text>
            <Btn title={failed ? "Retry" : "Back to home"} color={t.primary} onPress={failed ? reload : () => goTo("/porter")} style={{ alignSelf: "stretch", marginTop: 20 }} />
          </BlueCard>
        )}
      </PorterPage>
    );
  }

  const { status } = trip;
  const partner = partnerFromTrip(trip);
  const delivered = status === "completed";
  const cancelled = isTripCancelled(status);
  const awaiting = status === "awaiting_payment";
  const extraDue = Number(trip.payment?.extraDue || 0);
  const due = awaiting && extraDue > 0.009 ? extraDue : 0;
  const cash = ["cash", "cod"].includes(String(trip.payment?.method || "cash").toLowerCase());
  const dropOtp = DROP_OTP_STATUSES.has(status) ? String(trip.dropOtp || "").trim() : "";
  const pickupOtp = OTP_VISIBLE_STATUSES.has(status) ? String(trip.deliveryOtp || "").trim() : "";
  const driver = partner ? { lat: Number(partner.lastLat ?? NaN), lng: Number(partner.lastLng ?? NaN) } : null;
  const overtime = Number(trip.billableLoadingMin || 0);
  const tone = STATUS_TONE[delivered ? "delivered" : cancelled ? "cancelled" : "active"];
  const partnerDetails = () => router.push("/porter/partner-assigned?stay=1&backTo=/porter/tracking");
  const payDue = async (method) => {
    const paid = await pay(trip, method);
    if (paid) apply(paid);
  };
  const plain = (title, onPress) => <Btn outline ink={t.primary} title={title} onPress={onPress} />;

  return (
    <PorterPage
      title="Track parcel"
      subtitle={trip.tripNumber ? `#${trip.tripNumber}` : "Live tracking"}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Safety and SOS" onPress={() => router.push("/porter/sos")} style={styles.sos}>
          <ShieldAlert size={15} color="#fff" />
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#fff" }}>SOS</Text>
        </Pressable>
      }
      footer={
        delivered ? (
          plain("View invoice", () => router.push(`/porter/invoice/${trip.id}`))
        ) : cancelled ? (
          <Btn
            color={t.primary}
            title="Book again"
            onPress={() => {
              resetBooking();
              goTo("/porter");
            }}
          />
        ) : due ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Btn outline ink={t.primary} busy={paying} title={paying ? "Paying…" : "Pay wallet"} onPress={() => payDue("wallet")} style={{ flex: 1 }} />
            <Btn color={t.primary} busy={paying} title={paying ? "Paying…" : "Pay online"} onPress={() => payDue("upi")} style={{ flex: 1 }} />
          </View>
        ) : (
          plain(awaiting ? (dropOtp ? `Drop OTP ${dropOtp}` : "Share OTP with partner") : "Partner details", partnerDetails)
        )
      }
    >
      <BlueCard>
        <View style={{ overflow: "hidden", borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
          <TripMap pickup={hasPoint(trip.pickup) ? trip.pickup : null} drop={hasPoint(trip.drop) ? trip.drop : null} driver={hasPoint(driver) ? driver : null} height={230} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: delivered ? "#16A34A" : cancelled ? "#B42318" : t.primary }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "500", letterSpacing: 0.28, color: t.muted }}>CURRENT STATUS</Text>
            <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "700", color: t.text }}>{titleCase(formatTripStatusLabel(status))}</Text>
          </View>
          <View style={[styles.tone, { backgroundColor: tone[0] }]}>
            <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", color: tone[1] }}>{delivered ? "Delivered" : cancelled ? "Cancelled" : "Live"}</Text>
          </View>
        </View>
      </BlueCard>

      {partner ? (
        <BlueCard style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
          <Avatar partner={partner} color={t.primary} soft={t.soft} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 21.75, fontWeight: "600", color: t.text }}>{partner.name}</Text>
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, color: t.muted }}>{titleCase(partner.vehicle)} · {partner.vehicleNumber}</Text>
          </View>
          {partner.phone ? (
            <CallButton phone={partner.phone} color={t.primary} />
          ) : (
            <Pressable accessibilityLabel="Partner details" onPress={partnerDetails} style={[styles.pin, { backgroundColor: t.soft }]}>
              <MapPin size={17} color={t.primary} />
            </Pressable>
          )}
        </BlueCard>
      ) : null}

      {cancelled && trip.cancelReason ? <Text style={styles.reason}>{trip.cancelReason}</Text> : null}

      {status === "loading" ? (
        <View style={{ marginTop: 12 }}>
          <LoadingTimer trip={trip} />
          <Text style={{ marginTop: 8, textAlign: "center", fontSize: 12, lineHeight: 18, color: t.muted }}>Your partner is loading the parcel. Overtime applies after the free window.</Text>
        </View>
      ) : null}

      {awaiting ? (
        <PaymentDue due={due} cash={cash} dropOtp={dropOtp} busy={paying} onPay={payDue} />
      ) : dropOtp ? (
        <OtpCard label="Drop OTP" otp={dropOtp} hint="Share this OTP with your partner at drop" color={t.primary} style={{ marginTop: 12 }} />
      ) : null}
      {pickupOtp ? <OtpCard label="Pickup OTP" otp={pickupOtp} hint="Share this OTP only when handing over the parcel" onCopy color={t.primary} style={{ marginTop: 12 }} /> : null}

      <SectionTitle>Route</SectionTitle>
      <RouteCard pickup={trip.pickup?.address} drop={trip.drop?.address} />

      <SectionTitle>Shipment progress</SectionTitle>
      <Progress status={status} />

      {(Number(trip.fare?.waiting) > 0 || overtime > 0) && status !== "loading" && !awaiting ? (
        <>
          <SectionTitle>Fare</SectionTitle>
          <BlueCard style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            {[["Base trip", trip.fareEstimateTotal], [`Loading overtime (${overtime} min)`, trip.fare?.waiting], [cash ? "Pay on delivery" : "Total", tripTotal(trip)]].map(([label, value], i) => (
              <View key={label} style={[styles.between, { paddingVertical: 4 }, i === 2 && styles.fareTotal]}>
                <Text style={i === 2 ? { fontWeight: "600", color: t.text } : { fontSize: 13, color: t.muted }}>{label}</Text>
                <Text style={i === 2 ? { fontWeight: "600", color: t.text } : { fontSize: 13, color: t.text }}>{rupee(value || 0)}</Text>
              </View>
            ))}
          </BlueCard>
        </>
      ) : null}
    </PorterPage>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  small: { fontSize: 12.5, lineHeight: 17.5 },
  panel: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 64 },
  panelTitle: { textAlign: "center", fontSize: 18, lineHeight: 27, fontWeight: "800", color: "#101828" },
  panelText: { textAlign: "center", fontSize: 13, lineHeight: 19.5, color: "#6a7282" },
  search: { alignSelf: "center", width: 64, height: 64, marginBottom: 16, borderRadius: 32, backgroundColor: "#FFF1F1", alignItems: "center", justifyContent: "center" },
  secure: { marginTop: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, backgroundColor: "#f9fafb", padding: 12 },
  card: { borderRadius: 24, borderWidth: 1, borderColor: "#E8EEF7", backgroundColor: "#fff", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  live: { borderRadius: 999, backgroundColor: "#EEF3FF", paddingHorizontal: 12, paddingVertical: 4 },
  timerIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: `${B}14`, alignItems: "center", justifyContent: "center" },
  bar: { marginTop: 16, height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: "#EEF3FF" },
  due: { marginTop: 12, borderRadius: 18, borderWidth: 1, borderColor: "#FCD9A8", backgroundColor: "#FFF8EC", padding: 16 },
  payBtn: { flex: 1, minHeight: 48, borderRadius: 14, boxShadow: undefined },
  settled: { marginTop: 12, borderRadius: 14, overflow: "hidden", backgroundColor: "#E7F7EC", paddingHorizontal: 12, paddingVertical: 10, textAlign: "center", fontSize: 12.5, fontWeight: "600", color: "#15803D" },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  rail: { position: "absolute", left: 13, top: 40, bottom: -8, width: 2, borderRadius: 1 },
  tone: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pin: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sos: { height: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 20, backgroundColor: "#F04438", paddingHorizontal: 14, boxShadow: "0px 6px 14px rgba(240,68,56,0.35)" },
  reason: { marginTop: 12, borderRadius: 14, overflow: "hidden", backgroundColor: "#FDECEC", paddingHorizontal: 12, paddingVertical: 8, fontSize: 12.5, lineHeight: 18.75, color: "#B42318" },
  fareTotal: { marginTop: 4, borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingTop: 8 },
});
