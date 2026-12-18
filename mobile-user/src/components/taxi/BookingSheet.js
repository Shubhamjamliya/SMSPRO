// Web TaxiBookingSheet (its inline layout under the map), RideCouponPanel and RouteCompleteHero.
// Phases: vehicles, then finding -> driver -> trip -> payment, driven by the ride's status.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import {
  Bike, Car, Check, ChevronDown, ChevronUp, CircleAlert, CircleCheck, Clock, CreditCard, MapPin, Navigation, Percent, Phone, Shield,
  Sparkles, Star, Ticket, Wallet, X,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import taxi from "../../api/taxi";
import { ASSIGNED, discountOf, EM, fareOf, fareRows, inr, kmLabel, metersLabel, N, ORANGE, SEARCHING, toPoint } from "../../screens/taxi/lib";
import { AppImage, resolveMediaUrl, Text, useScopedFont } from "../ui";

const clock = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** A 0 -> 1 loop for the pulses. */
function useLoop(duration) {
  const still = useReducedMotion();
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return undefined;
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [value, duration, still]);
  return value;
}

function Ping({ color, style }) {
  const v = useLoop(1000);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        { backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }] },
      ]}
    />
  );
}

function LiveDot({ color }) {
  return (
    <View style={styles.liveDot}>
      <Ping color={color} style={[StyleSheet.absoluteFill, { borderRadius: 4 }]} />
      <View style={[styles.liveDot, { backgroundColor: color }]} />
    </View>
  );
}

// ---------- Promo code ----------

function CouponPanel({ vehicleId, quote, applied, onApply, onClear, disabled }) {
  const mono = useScopedFont("600");
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [offers, setOffers] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fareTotal = quote.fare;
  const platformFee = Number(quote.quote?.fare?.platformFee || 0);
  const zoneId = quote.quote?.zoneId || undefined;

  useEffect(() => {
    if (!open || !(fareTotal > 0)) return undefined;
    let alive = true;
    taxi
      .listAvailableCoupons({ vehicleTypeId: vehicleId, zoneId, fareTotal, platformFee })
      .then((list) => alive && setOffers(list))
      .catch(() => alive && setOffers([]));
    return () => {
      alive = false;
    };
  }, [open, vehicleId, zoneId, fareTotal, platformFee]);

  const apply = async (raw) => {
    const next = String(raw || "").trim().toUpperCase();
    if (!next || busy) return;
    setBusy(true);
    setError("");
    try {
      const preview = await taxi.previewCoupon({ code: next, fareTotal, platformFee, vehicleTypeId: vehicleId, zoneId });
      onApply({ ...preview, code: preview?.code || next });
      setCode(preview?.code || next);
      setOpen(false);
    } catch (err) {
      setError(err.message || "Coupon not valid");
    } finally {
      setBusy(false);
    }
  };

  if (applied) {
    const saved = Number(applied.discountAmount || 0);
    return (
      <LinearGradient colors={["#FFF7F0", "#FFFFFF", "#F3FFF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.applied}>
        <View style={styles.appliedIcon}>
          <Ticket size={16} color="#fff" />
          <View style={styles.appliedCheck}>
            <Check size={9} color="#fff" strokeWidth={3} />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", letterSpacing: 0.3, color: N[950] }}>{applied.code}</Text>
          <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, fontWeight: "500", color: EM[700] }}>
            {saved > 0 ? `You save ${inr(saved)}` : applied.name || "Promo applied"}
            {applied.waivePlatformFee ? " · fee waived" : ""}
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Remove coupon"
          disabled={disabled}
          onPress={() => {
            onClear();
            setCode("");
          }}
          style={[styles.smallRound, { backgroundColor: "#fff", borderWidth: 1, borderColor: N[200] }]}
        >
          <X size={14} color={N[500]} />
        </Pressable>
      </LinearGradient>
    );
  }

  if (!open) {
    return (
      <Pressable accessibilityRole="button" disabled={disabled} onPress={() => setOpen(true)} style={styles.promo}>
        <View style={styles.promoIcon}>
          <Percent size={16} color="#FFB37A" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: "#fff" }}>Have a promo code?</Text>
          <Text style={{ marginTop: 2, fontSize: 11, color: "rgba(255,255,255,0.55)" }}>Apply before you book · instant fare drop</Text>
        </View>
        <Sparkles size={16} color="#FFB37A" />
      </Pressable>
    );
  }

  return (
    <View style={styles.promoOpen}>
      <View style={styles.promoHead}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: N[950] }}>Apply promo</Text>
        <Pressable
          accessibilityLabel="Close promo"
          onPress={() => {
            setOpen(false);
            setError("");
          }}
          style={[styles.smallRound, { backgroundColor: N[100] }]}
        >
          <X size={14} color={N[500]} />
        </Pressable>
      </View>
      <View style={{ padding: 14, paddingVertical: 12 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            value={code}
            onChangeText={(t) => {
              setCode(t.toUpperCase());
              setError("");
            }}
            onSubmitEditing={() => apply(code)}
            placeholder="ENTER CODE"
            placeholderTextColor={N[400]}
            accessibilityLabel="Promo code"
            autoCapitalize="characters"
            autoCorrect={false}
            style={[styles.code, mono, code ? { letterSpacing: 1.8 } : null]}
          />
          <Pressable accessibilityRole="button" disabled={busy || !code.trim()} onPress={() => apply(code)} style={[styles.apply, (busy || !code.trim()) && { opacity: 0.6 }]}>
            {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontSize: 13, fontWeight: "600", color: "#fff" }}>Apply</Text>}
          </Pressable>
        </View>
        {error ? <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "500", color: "#e7000b" }}>{error}</Text> : null}
      </View>
      <View style={styles.offers}>
        <Text style={styles.tinyCaps}>Available for this ride</Text>
        {offers === null ? (
          <View style={styles.inline}>
            <ActivityIndicator size="small" color={ORANGE} />
            <Text style={{ fontSize: 12, color: N[500] }}>Finding offers…</Text>
          </View>
        ) : offers.length === 0 ? (
          <Text style={{ paddingVertical: 6, fontSize: 12, color: N[500] }}>No listed offers for this fare right now — try a code above.</Text>
        ) : (
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 148 }} contentContainerStyle={{ gap: 8 }}>
            {offers.map((c) => (
              <Pressable key={c.id || c.code} disabled={busy} onPress={() => apply(c.code)} style={styles.offer}>
                <View style={styles.offerIcon}>
                  <Ticket size={16} color={ORANGE} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.3, color: N[950] }}>{c.code}</Text>
                  <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, color: N[500] }}>
                    {c.name || c.label}
                    {c.discountAmount > 0 ? ` · save ${inr(c.discountAmount)}` : ""}
                  </Text>
                </View>
                <Text style={styles.use}>Use</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

// ---------- Choosing a vehicle ----------

function Glyph({ vehicle }) {
  const [failed, setFailed] = useState(false);
  if (vehicle.iconUrl && !failed) {
    return <Image source={{ uri: resolveMediaUrl(vehicle.iconUrl) }} contentFit="contain" onError={() => setFailed(true)} style={{ width: 32, height: 32 }} />;
  }
  const Icon = /\bbike\b/i.test(vehicle.name) ? Bike : Car;
  return <Icon size={20} color={ORANGE} />;
}

function VehicleList({ vehicles, quotes, loading, selectedId, onSelect, coupon, distanceKm }) {
  if (loading) {
    return (
      <View style={[styles.inline, { justifyContent: "center", paddingVertical: 40 }]}>
        <ActivityIndicator size="small" color={ORANGE} />
        <Text style={{ color: N[500] }}>Calculating fares…</Text>
      </View>
    );
  }
  if (!vehicles.length) return <Text style={styles.noVehicles}>No vehicle types available right now.</Text>;
  const rank = (v) => (quotes[v.id]?.ok ? quotes[v.id].fare : Infinity);
  const sorted = [...vehicles].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
  return (
    <View style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 2 }}>
      {sorted.map((v, i) => {
        const q = quotes[v.id];
        const selected = v.id === selectedId;
        const minutes = Math.max(1, Math.round(q?.durationMin || 0));
        const saved = selected && Number(coupon?.discountAmount) > 0;
        return (
          <Pressable
            key={`${v.id}${selected}`} // Android drops the radius of a border added later
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: !q?.ok }}
            disabled={!q?.ok}
            onPress={() => onSelect(v.id)}
            style={[styles.vehicle, selected && styles.vehicleOn, !q?.ok && { opacity: 0.5 }]}
          >
            <View style={styles.vehicleIcon}>
              <Glyph vehicle={v} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text heading={false} numberOfLines={1} style={styles.vehicleName}>{v.name}</Text>
                {q?.ok && i === 0 ? <Text style={styles.best}>Best</Text> : null}
              </View>
              <Text style={{ marginTop: 2, fontSize: 12, fontWeight: "500", color: N[500] }}>
                {q?.ok
                  ? [kmLabel(distanceKm, q.distanceKm), `${minutes} mins`, `Drop ${q.dropAt}`].filter(Boolean).join(" · ")
                  : q?.message || "Pricing not configured"}
              </Text>
            </View>
            {q?.ok ? (
              <View style={{ alignItems: "flex-end", paddingLeft: 8 }}>
                {saved ? <Text style={styles.struck}>{inr(q.fare)}</Text> : null}
                <Text style={{ fontSize: 17, fontWeight: "700", color: saved ? EM[700] : N[950] }}>{inr(saved ? coupon.finalTotal ?? q.fare : q.fare)}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Waiting for a driver ----------

const STEPS = ["Searching nearby", "Notifying drivers", "Confirming ride"];

function Finding({ ride, pickupLabel, dropLabel, onCancel, cancelling }) {
  const [tick, setTick] = useState(0);
  const orbit = useLoop(8100);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 900);
    return () => clearInterval(t);
  }, []);
  const fare = fareOf(ride);
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 20, alignItems: "center" }}>
      <View style={styles.radar}>
        <View style={[styles.ring, { borderColor: "rgba(255,106,0,0.15)" }]} />
        <Ping color="rgba(255,106,0,0.35)" style={styles.radarPing} />
        <View style={[styles.ring, { top: 16, left: 16, right: 16, bottom: 16, borderStyle: "dashed", borderColor: "rgba(255,106,0,0.35)" }]} />
        <Animated.View style={[styles.orbit, { transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}>
          <View style={styles.orbitDot} />
        </Animated.View>
        <LinearGradient colors={[ORANGE, "#E85F00"]} style={styles.radarCore}>
          <Navigation size={24} color="#fff" />
        </LinearGradient>
      </View>
      <Text heading style={styles.findTitle}>Finding your ride</Text>
      <Text style={styles.findText}>Matching you with the closest available driver nearby.</Text>
      <View style={{ marginTop: 20, width: "100%", flexDirection: "row", gap: 4, paddingHorizontal: 4 }}>
        {STEPS.map((label, i) => {
          const on = i <= tick % STEPS.length;
          return (
            <View key={label} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <View style={{ height: 6, width: "100%", borderRadius: 3, backgroundColor: on ? ORANGE : N[200] }} />
              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: "600", color: on ? ORANGE : N[400] }}>{label}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.stops}>
        <View style={{ flexDirection: "row", gap: 12, padding: 14 }}>
          <View style={styles.stopRail}>
            <View style={[styles.stopDot, { backgroundColor: EM[500] }]} />
            <LinearGradient colors={["#34d399", ORANGE]} style={{ width: 1, flex: 1, marginVertical: 4 }} />
            <View style={[styles.stopDot, { backgroundColor: ORANGE }]} />
          </View>
          <View style={{ flex: 1, gap: 12 }}>
            <StopLine label="Pickup" color="rgba(0,153,102,0.8)" text={pickupLabel} />
            <StopLine label="Drop" color="rgba(255,106,0,0.8)" text={dropLabel} />
          </View>
        </View>
        {fare > 0 ? (
          <View style={styles.stopFare}>
            <Text style={{ fontSize: 12, fontWeight: "500", color: N[500] }}>Estimated fare</Text>
            <Text style={{ fontWeight: "700", color: N[950] }}>{inr(fare)}</Text>
          </View>
        ) : null}
      </View>
      {ride?.rideNumber ? <Text style={{ marginTop: 12, fontSize: 11, fontWeight: "500", color: N[400] }}>Ride {ride.rideNumber}</Text> : null}
      <Pressable accessibilityRole="button" disabled={cancelling} onPress={onCancel} style={[styles.cancel, { marginTop: 20, width: "100%" }]}>
        {cancelling ? <ActivityIndicator size="small" color={N[700]} /> : <X size={16} color={N[700]} />}
        <Text style={{ fontWeight: "600", color: N[700] }}>Cancel request</Text>
      </Pressable>
    </View>
  );
}

const StopLine = ({ label, color, text }) => (
  <View>
    <Text style={{ fontSize: 10, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", color }}>{label}</Text>
    <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 13, fontWeight: "600", color: N[900] }}>{text || label}</Text>
  </View>
);

// ---------- Driver on the way, trip ----------

function PinCard({ otp, arrived }) {
  const tone = arrived ? EM[500] : ORANGE;
  return (
    <LinearGradient colors={[arrived ? EM[50] : "#FFF4ED", "#fff"]} style={[styles.pinCard, { borderColor: arrived ? EM[200] : "rgba(255,106,0,0.2)" }]}>
      <View style={[styles.pinBar, { backgroundColor: tone }]} />
      <View style={[styles.pinBadge, { backgroundColor: arrived ? EM[600] : ORANGE }]}>
        <Shield size={12} color="#fff" />
        <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: "#fff" }}>{arrived ? "Driver arrived" : "Share to start"}</Text>
      </View>
      <Text style={{ marginTop: 10, fontSize: 13, fontWeight: "500", color: N[600] }}>Show this PIN to your driver</Text>
      <View accessible accessibilityLabel={`PIN ${String(otp).split("").join(" ")}`} style={{ marginTop: 14, flexDirection: "row", gap: 8 }}>
        {String(otp).split("").map((d, i) => (
          <View key={i} style={styles.digit}>
            <Text style={{ fontSize: 24, fontWeight: "700", fontFamily: "monospace", color: N[950] }}>{d}</Text>
          </View>
        ))}
      </View>
      <Text style={{ marginTop: 12, fontSize: 11, fontWeight: arrived ? "500" : "400", color: arrived ? EM[700] : N[400] }}>
        {arrived ? "Driver is waiting at pickup" : "Keep this ready when your driver arrives"}
      </Text>
    </LinearGradient>
  );
}

function WaitTimer({ arrivedAt, freeMinutes = 0, rate = 0 }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const start = new Date(arrivedAt).getTime();
  if (!arrivedAt || !Number.isFinite(start)) return null;
  const waited = Math.max(0, Math.floor((now - start) / 1000));
  const free = Math.round(Number(freeMinutes || 0) * 60);
  const over = waited > free;
  const billed = over ? Math.ceil((waited - free) / 60) * Number(rate || 0) : 0;
  return (
    <View style={[styles.wait, over && { backgroundColor: "#fffbeb", borderColor: "#fee685" }]}>
      <View style={styles.inline}>
        <Clock size={14} color={ORANGE} />
        <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 0.66, textTransform: "uppercase", color: N[500] }}>Waiting for you</Text>
      </View>
      <Text style={{ marginTop: 6, fontSize: 28, fontWeight: "700", letterSpacing: 3.4, fontFamily: "monospace", color: N[950] }}>{clock(waited)}</Text>
      {!over ? (
        <Text style={{ marginTop: 4, fontSize: 12, color: N[500] }}>{free > 0 ? `Free wait left · ${clock(free - waited)} of ${freeMinutes} min` : "Driver is waiting at pickup"}</Text>
      ) : (
        <View style={styles.waitOver}>
          <CircleAlert size={16} color="#e17100" style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#461901" }}>Waiting charges apply</Text>
            <Text style={{ marginTop: 2, fontSize: 12, color: "#973c00" }}>
              Free wait of {freeMinutes || 0} min is over.
              {rate > 0 ? ` Extra wait is ${inr(rate)}/min${billed > 0 ? ` (~${inr(billed)} so far)` : ""}.` : " Extra waiting time may be added to your fare."}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

function openMaps(point) {
  const p = toPoint(point);
  if (p) Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`).catch(() => {});
}

function LiveRide({ ride, phase, metrics, pickupLabel, dropLabel, onCancel, cancelling }) {
  const status = String(ride.status || "").toLowerCase();
  const arrived = status === "arrived";
  const trip = phase === "trip";
  const driver = ride.driver || {};
  const tone = trip || arrived ? EM : null;
  const stats = [
    ["Fare", inr(fareOf(ride))],
    ["Left", metersLabel(metrics.meters)],
    [trip ? "ETA drop" : "ETA", metrics.minutes != null ? `${metrics.minutes} min` : "—"],
  ];
  return (
    <View style={styles.live}>
      {ride.rideOtp && ASSIGNED.includes(status) ? (
        <PinCard otp={ride.rideOtp} arrived={arrived} />
      ) : (
        <View style={styles.banner}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: EM[700] }}>{trip ? "You're on the trip — enjoy the ride" : arrived ? "Driver has arrived" : "Driver is on the way to pickup"}</Text>
        </View>
      )}
      {arrived ? <WaitTimer arrivedAt={ride.arrivedAt} freeMinutes={ride.waitPolicy?.freeWaitMinutes} rate={ride.waitPolicy?.perMinWaitRate} /> : null}

      <View style={{ flexDirection: "row", gap: 8 }}>
        {stats.map(([label, value], i) => (
          <View key={i} style={[styles.stat, i === 2 && { backgroundColor: "#FFF4ED", borderColor: "rgba(255,106,0,0.2)" }]}>
            <Text style={{ fontSize: 15, lineHeight: 19, fontWeight: "700", color: i === 2 ? ORANGE : N[950] }}>{value}</Text>
            <Text style={{ marginTop: 2, fontSize: 10, fontWeight: "600", letterSpacing: 0.25, textTransform: "uppercase", color: N[500] }}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.driver}>
        <View style={[styles.driverState, { backgroundColor: tone ? EM[50] : "#FFF4ED" }]}>
          {arrived ? <CircleCheck size={14} color={EM[700]} /> : <LiveDot color={trip ? EM[500] : ORANGE} />}
          <Text style={{ fontSize: 11, fontWeight: "600", color: tone ? EM[700] : ORANGE }}>
            {trip ? "Live trip · heading to your drop" : arrived ? "Driver is at your pickup point" : "Driver en route to pickup"}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View>
            <View style={styles.driverPhoto}>
              {driver.photo ? (
                <AppImage src={driver.photo} width={56} placeholderType="none" style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={{ fontSize: 18, fontWeight: "700", color: ORANGE }}>{(driver.name || "D").charAt(0).toUpperCase()}</Text>
              )}
            </View>
            <View style={styles.driverStar}>
              <Star size={12} color="#ffb900" fill="#ffb900" />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", letterSpacing: -0.32, color: N[950] }}>{driver.name || "Your driver"}</Text>
            <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, fontWeight: "500", color: N[500] }}>
              {Number(driver.rating || 0).toFixed(1)} rating · {driver.vehicleType || ride.vehicleType?.name || "Vehicle"}
            </Text>
          </View>
          <View style={styles.plate}>
            <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.66, textTransform: "uppercase", color: "#fff" }}>{driver.vehicleNumber || "—"}</Text>
          </View>
        </View>
      </View>

      {trip ? (
        toPoint(ride.drop) ? (
          <Pressable accessibilityRole="button" onPress={() => openMaps(ride.drop)} style={styles.maps}>
            <Navigation size={16} color={ORANGE} />
            <Text style={{ fontWeight: "600", color: ORANGE }}>Open in Maps</Text>
          </Pressable>
        ) : null
      ) : arrived ? null : driver.phone ? (
        <Pressable accessibilityRole="button" onPress={() => Linking.openURL(`tel:${driver.phone}`).catch(() => {})} style={styles.primary}>
          <Phone size={16} color="#fff" />
          <Text style={{ fontWeight: "600", color: "#fff" }}>Call driver</Text>
        </Pressable>
      ) : (
        <View style={[styles.primary, { backgroundColor: N[100], boxShadow: undefined }]}>
          <Text style={{ fontWeight: "600", color: N[400] }}>Call unavailable</Text>
        </View>
      )}

      <View style={styles.where}>
        <View style={styles.whereIcon}>
          <MapPin size={14} color={ORANGE} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 10, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", color: N[400] }}>{trip ? "Dropping at" : "Picking up from"}</Text>
          <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 13, fontWeight: "600", color: N[900] }}>{trip ? dropLabel : pickupLabel}</Text>
          {ride.rideNumber ? <Text style={{ marginTop: 4, fontSize: 11, fontWeight: "500", color: N[400] }}>Ride {ride.rideNumber}</Text> : null}
        </View>
      </View>

      {SEARCHING.includes(status) || ASSIGNED.includes(status) ? (
        <Pressable accessibilityRole="button" disabled={cancelling} onPress={onCancel} style={styles.cancel}>
          {cancelling ? <ActivityIndicator size="small" color={N[700]} /> : null}
          <Text style={{ fontWeight: "600", color: N[700] }}>Cancel ride</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------- Paying ----------

function Payment({ ride, busy, onWallet, onOnline }) {
  const fare = fareOf(ride);
  const discount = discountOf(ride);
  const before = Number(ride.fareBreakdown?.originalTotal ?? ride.fare?.originalTotal);
  const code = ride.coupon?.code || ride.fareBreakdown?.couponCode;
  return (
    <View style={[styles.live, { gap: 16 }]}>
      <View style={styles.bill}>
        <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 }}>
          <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 1.1, textTransform: "uppercase", color: "rgba(255,255,255,0.45)" }}>Total payable</Text>
          <Text style={{ marginTop: 4, fontSize: 34, lineHeight: 40, fontWeight: "700", letterSpacing: -1, color: "#fff" }}>{inr(fare)}</Text>
          {ride.rideNumber ? <Text style={{ marginTop: 4, fontSize: 12, color: "rgba(255,255,255,0.5)" }}>Ride {ride.rideNumber}</Text> : null}
        </View>
        <View style={styles.billBody}>
          <Text style={[styles.tinyCaps, { marginBottom: 4 }]}>Fare breakdown</Text>
          {fareRows(ride).map(([label, value]) => (
            <BillRow key={label} label={label} value={inr(value)} />
          ))}
          {discount > 0 ? <BillRow label={`Offer${code ? ` · ${code}` : ""}`} value={`−${inr(discount)}`} color={EM[700]} /> : null}
          {discount > 0 && before > fare ? <BillRow label="Before offer" value={inr(before)} color={N[400]} struck /> : null}
          <View style={styles.billTotal}>
            <Text style={{ fontWeight: "700", color: N[950] }}>Total payable</Text>
            <Text style={{ fontWeight: "700", color: N[950] }}>{inr(fare)}</Text>
          </View>
        </View>
      </View>
      {ride.payment?.status === "paid" ? (
        <View style={[styles.banner, styles.inline, { justifyContent: "center" }]}>
          <CircleCheck size={16} color={EM[700]} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: EM[700] }}>Paid via {String(ride.payment.method || "").replace(/_/g, " ")}</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={onWallet} style={[styles.pay, styles.payWallet, busy && { opacity: 0.5 }]}>
              {busy ? <ActivityIndicator size="small" color="#fff" /> : <Wallet size={16} color="#fff" />}
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#fff" }}>Pay via wallet</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={onOnline} style={[styles.pay, { borderWidth: 1, borderColor: N[200] }, busy && { opacity: 0.5 }]}>
              <CreditCard size={16} color={ORANGE} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: N[900] }}>Pay online</Text>
            </Pressable>
          </View>
          <Text style={{ textAlign: "center", fontSize: 11, lineHeight: 18, color: N[500] }}>Prefer cash or driver’s QR? Pay there — this screen updates automatically.</Text>
        </View>
      )}
    </View>
  );
}

const BillRow = ({ label, value, color, struck }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
    <Text style={{ flex: 1, fontSize: 13, color: color || N[600] }}>{label}</Text>
    <Text style={{ fontSize: 13, fontWeight: struck ? "400" : "600", color: color || N[900], textDecorationLine: struck ? "line-through" : "none" }}>{value}</Text>
  </View>
);

/** Replaces the map once the trip is over. */
export function TripCompleteHero({ pickupLabel, dropLabel, fare }) {
  const insets = useSafeAreaInsets();
  const pin = "M22 2C13.716 2 7 8.716 7 17c0 11.5 15 32 15 32s15-20.5 15-32C37 8.716 30.284 2 22 2z";
  return (
    <LinearGradient colors={["#FFEFE2", "#FFFBF7", "#FFFFFF"]} style={[StyleSheet.absoluteFill, styles.hero, { paddingTop: insets.top + 16 }]}>
      <View style={styles.heroBadge}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE }} />
        <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 0.3, color: ORANGE }}>Trip completed</Text>
      </View>
      <Svg viewBox="0 0 360 200" style={{ flexShrink: 1, height: 160, width: "92%" }} fill="none">
        <Defs>
          <SvgGradient id="route" x1="60" y1="40" x2="300" y2="150" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FF6A00" />
            <Stop offset="0.55" stopColor="#111827" />
            <Stop offset="1" stopColor="#EF4444" />
          </SvgGradient>
        </Defs>
        <Path d="M70 55 C 130 40, 145 145, 195 145 C 245 145, 255 70, 295 85" stroke="url(#route)" strokeWidth={3} strokeLinecap="round" strokeDasharray="9 9" />
        <Circle cx={195} cy={145} r={6} fill="#FF6A00" fillOpacity={0.25} />
        <Circle cx={195} cy={145} r={3} fill="#FF6A00" />
        {[["#16A34A", "translate(48, 8)"], ["#DC2626", "translate(273, 42)"]].map(([fill, transform]) => (
          <Path key={fill} d={pin} fill={fill} transform={transform} />
        ))}
        <Circle cx={70} cy={25} r={6} fill="#fff" />
        <Circle cx={295} cy={59} r={6} fill="#fff" />
      </Svg>
      <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heroCaps, { color: "rgba(0,153,102,0.8)" }]}>From</Text>
          <Text numberOfLines={1} style={styles.heroPlace}>{pickupLabel || "Pickup"}</Text>
        </View>
        <View style={styles.heroArrow}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: ORANGE }}>→</Text>
        </View>
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <Text style={[styles.heroCaps, { color: "rgba(251,44,54,0.8)" }]}>To</Text>
          <Text numberOfLines={1} style={styles.heroPlace}>{dropLabel || "Drop"}</Text>
        </View>
      </View>
      <Text style={{ marginTop: 10, fontSize: 13, fontWeight: "500", color: N[500] }}>
        Amount due <Text style={{ fontSize: 13, fontWeight: "700", color: N[950] }}>{inr(fare)}</Text>
      </Text>
    </LinearGradient>
  );
}

// ---------- The sheet ----------

function titles(phase, status, route) {
  if (phase === "finding") return ["Finding your ride", "Matching nearby drivers…"];
  if (phase === "driver") return status === "arrived" ? ["Driver arrived", "Share your PIN to begin"] : ["Driver on the way", "Track your driver on the map"];
  if (phase === "trip") return ["Trip in progress", "Enjoy the ride · ETA updating live"];
  if (phase === "payment") return ["Pay for your ride", "Complete payment to finish your ride"];
  return ["Choose a ride", route];
}

export default function BookingSheet({
  phase, ride, pickupLabel, dropLabel, vehicles, quotes, quotesLoading, selectedId, onSelect, coupon, onCoupon, distanceKm, booking, onBook,
  metrics, onMinimize, onClose, onCancel, cancelling, paying, onPayWallet, onPayOnline,
}) {
  const insets = useSafeAreaInsets();
  const choosing = phase === "vehicles";
  const [title, subtitle] = titles(phase, ride?.status, [pickupLabel, dropLabel].filter(Boolean).join(" → "));
  const vehicle = vehicles.find((v) => v.id === selectedId);
  const quote = quotes[selectedId];
  const payable = coupon && Number.isFinite(Number(coupon.finalTotal)) ? Number(coupon.finalTotal) : quote?.fare;
  const surge = quote?.quote?.fare;
  const saved = Number(coupon?.discountAmount || 0);

  return (
    <View style={styles.sheet}>
      {choosing ? <View style={styles.grab} /> : null}
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text heading numberOfLines={1} style={styles.headTitle}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, color: N[500] }}>{subtitle}</Text> : null}
        </View>
        {phase === "payment" ? (
          <Pressable accessibilityLabel="Minimize payment" onPress={onMinimize} style={[styles.headBtn, { width: "auto", paddingHorizontal: 14 }]}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: N[700] }}>Later</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityLabel={choosing ? "Close" : "Minimize"} onPress={choosing ? onClose : onMinimize} style={styles.headBtn}>
            {choosing ? <X size={16} color={N[600]} /> : <ChevronDown size={16} color={N[600]} />}
          </Pressable>
        )}
      </View>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: choosing ? 8 : insets.bottom + 12 }}>
        {choosing ? (
          <VehicleList vehicles={vehicles} quotes={quotes} loading={quotesLoading} selectedId={selectedId} onSelect={onSelect} coupon={coupon} distanceKm={distanceKm} />
        ) : phase === "finding" ? (
          <Finding ride={ride} pickupLabel={pickupLabel} dropLabel={dropLabel} onCancel={onCancel} cancelling={cancelling} />
        ) : phase === "payment" ? (
          <Payment ride={ride} busy={paying} onWallet={onPayWallet} onOnline={onPayOnline} />
        ) : (
          <LiveRide ride={ride} phase={phase} metrics={metrics} pickupLabel={pickupLabel} dropLabel={dropLabel} onCancel={onCancel} cancelling={cancelling} />
        )}
      </ScrollView>

      {choosing && !quotesLoading && vehicle && quote?.ok ? (
        <View style={[styles.foot, { paddingBottom: Math.max(14, insets.bottom + 8) }]}>
          <CouponPanel key={selectedId} vehicleId={selectedId} quote={quote} applied={coupon} onApply={onCoupon} onClear={() => onCoupon(null)} disabled={booking} />
          {Number(surge?.timeSlotSurge || 0) > 0 ? (
            <Text style={[styles.note, { color: "#bb4d00" }]}>Includes {surge.surgeSlotName || "peak"} surge: {inr(surge.timeSlotSurge)}</Text>
          ) : null}
          {saved > 0 ? <Text style={[styles.note, { fontWeight: "600", color: EM[700] }]}>Promo saves {inr(saved)} · pay {inr(payable)}</Text> : null}
          <Pressable accessibilityRole="button" disabled={booking} onPress={onBook} style={[styles.primary, booking && { opacity: 0.7 }]}>
            {booking ? <ActivityIndicator size="small" color="#fff" /> : null}
            <Text style={{ fontSize: 15, fontWeight: "600", color: "#fff" }}>
              Book {vehicle.name}
              {payable > 0 ? ` · ${inr(payable)}` : ""}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** The dark bar shown over the home page while a live ride is minimized. */
export function MinimizedRide({ phase, ride, metrics, onPress, bottom }) {
  const fare = fareOf(ride);
  const status = String(ride.status || "").toLowerCase();
  const line =
    status === "arrived"
      ? "Waiting · share your PIN"
      : ride.rideOtp && ASSIGNED.includes(status)
        ? `PIN ${ride.rideOtp}`
        : `${metersLabel(metrics.meters)}${metrics.minutes != null ? ` · ~${metrics.minutes} min` : ""}`;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.mini, { bottom }]}>
      <View style={styles.miniPhoto}>
        {ride.driver?.photo ? (
          <AppImage src={ride.driver.photo} width={44} placeholderType="none" style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={{ fontWeight: "700", color: "#fff" }}>{(ride.driver?.name || "R").charAt(0).toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 10, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", color: "rgba(255,255,255,0.45)" }}>{titles(phase, status)[0]}</Text>
        <Text numberOfLines={1} style={{ fontWeight: "600", color: "#fff" }}>
          {ride.driver?.name || "Your ride"}
          {fare > 0 ? ` · ${inr(fare)}` : ""}
        </Text>
        <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, color: "rgba(255,255,255,0.65)" }}>{line}</Text>
      </View>
      <View style={styles.miniUp}>
        <ChevronUp size={20} color="#fff" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  tinyCaps: { fontSize: 10, fontWeight: "700", letterSpacing: 1.3, textTransform: "uppercase", color: N[400], marginBottom: 8 },
  smallRound: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  applied: { marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,106,0,0.2)", paddingHorizontal: 14, paddingVertical: 12 },
  appliedIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  appliedCheck: { position: "absolute", right: -4, top: -4, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: "#fff", backgroundColor: EM[500], alignItems: "center", justifyContent: "center" },
  promo: { marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, backgroundColor: N[950], paddingHorizontal: 14, paddingVertical: 12 },
  promoIcon: { width: 36, height: 36, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,106,0,0.3)", backgroundColor: "rgba(255,106,0,0.2)", alignItems: "center", justifyContent: "center" },
  promoOpen: { marginBottom: 10, borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", overflow: "hidden" },
  promoHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: N[100], paddingHorizontal: 14, paddingVertical: 8 },
  code: { flex: 1, height: 44, borderRadius: 14, borderWidth: 1, borderColor: N[200], backgroundColor: N[50], paddingHorizontal: 12, paddingVertical: 0, fontSize: 13, color: N[900] },
  apply: { height: 44, minWidth: 68, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, paddingHorizontal: 16 },
  offers: { borderTopWidth: 1, borderStyle: "dashed", borderColor: N[200], paddingHorizontal: 14, paddingVertical: 12 },
  offer: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,106,0,0.15)", backgroundColor: "#FFFBF8", paddingHorizontal: 12, paddingVertical: 10 },
  offerIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,106,0,0.1)" },
  use: { borderRadius: 10, overflow: "hidden", backgroundColor: N[950], paddingHorizontal: 10, paddingVertical: 4, fontSize: 11, fontWeight: "600", color: "#fff" },
  noVehicles: { paddingVertical: 32, textAlign: "center", color: N[500] },
  vehicle: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 24, borderWidth: 2, borderColor: "transparent", padding: 14 },
  vehicleOn: { borderColor: N[900], backgroundColor: N[50] },
  vehicleIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: N[100] },
  vehicleName: { flexShrink: 1, fontSize: 16, fontWeight: "600", color: N[900] },
  best: { borderRadius: 8, overflow: "hidden", backgroundColor: EM[50], paddingHorizontal: 6, paddingVertical: 2, fontSize: 10, fontWeight: "700", letterSpacing: 0.25, textTransform: "uppercase", color: EM[700] },
  struck: { fontSize: 11, fontWeight: "500", color: N[400], textDecorationLine: "line-through" },
  radar: { width: 108, height: 108, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 54, borderWidth: 1 },
  radarPing: { position: "absolute", width: 60, height: 60, borderRadius: 30 },
  orbit: { position: "absolute", width: 92, height: 92, alignItems: "center" },
  orbitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  radarCore: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", boxShadow: "0px 12px 28px rgba(255,106,0,0.35)" },
  findTitle: { marginTop: 16, fontSize: 19, lineHeight: 28, fontWeight: "700", letterSpacing: -0.57, color: N[950] },
  findText: { marginTop: 6, maxWidth: 320, textAlign: "center", fontSize: 13, lineHeight: 21, color: N[500] },
  stops: { marginTop: 20, width: "100%", borderRadius: 20, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", overflow: "hidden" },
  stopRail: { width: 12, alignItems: "center", paddingVertical: 4 },
  stopDot: { width: 10, height: 10, borderRadius: 5 },
  stopFare: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: N[100], backgroundColor: "#FFF8F3", paddingHorizontal: 14, paddingVertical: 10 },
  cancel: { height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff" },
  live: { gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  banner: { borderRadius: 24, borderWidth: 1, borderColor: EM[200], backgroundColor: EM[50], paddingHorizontal: 14, paddingVertical: 12, alignItems: "center" },
  pinCard: { borderRadius: 22, borderWidth: 1, overflow: "hidden", alignItems: "center", padding: 16 },
  pinBar: { position: "absolute", top: 0, left: 0, right: 0, height: 4 },
  pinBadge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  digit: { width: 44, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 8px 20px rgba(15,23,42,0.08)" },
  wait: { borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: N[50], paddingHorizontal: 16, paddingVertical: 14 },
  waitOver: { marginTop: 12, flexDirection: "row", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 10 },
  stat: { flex: 1, alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: N[50], paddingHorizontal: 8, paddingVertical: 10 },
  driver: { borderRadius: 22, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", padding: 14, boxShadow: "0px 10px 28px rgba(15,23,42,0.06)" },
  driverState: { marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  driverPhoto: { width: 56, height: 56, borderRadius: 24, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,106,0,0.15)", backgroundColor: "#FFF4ED" },
  driverStar: { position: "absolute", right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 1px 3px rgba(0,0,0,0.15)" },
  plate: { borderRadius: 14, backgroundColor: N[950], paddingHorizontal: 10, paddingVertical: 8 },
  maps: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,106,0,0.2)", backgroundColor: "#FFF4ED" },
  primary: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, backgroundColor: ORANGE, boxShadow: "0px 8px 22px rgba(255,106,0,0.28)" },
  where: { flexDirection: "row", gap: 10, borderRadius: 20, borderWidth: 1, borderColor: N[200], backgroundColor: N[50], paddingHorizontal: 14, paddingVertical: 12 },
  whereIcon: { width: 28, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  bill: { borderRadius: 22, overflow: "hidden", backgroundColor: N[950] },
  billBody: { marginTop: 12, gap: 6, borderTopLeftRadius: 19, borderTopRightRadius: 19, borderWidth: 1, borderTopWidth: 0, borderColor: N[200], borderBottomLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 14 },
  billTotal: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: N[100], paddingTop: 8 },
  pay: { flex: 1, height: 52, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: 24, backgroundColor: "#fff" },
  payWallet: { backgroundColor: ORANGE, boxShadow: "0px 10px 28px rgba(255,106,0,0.32)" },
  hero: { alignItems: "center", justifyContent: "center", paddingHorizontal: 20, paddingBottom: 8 },
  heroBadge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,106,0,0.15)", backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 4 },
  heroCaps: { fontSize: 10, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase" },
  heroPlace: { fontSize: 12, fontWeight: "600", color: N[800] },
  heroArrow: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 1px 3px rgba(0,0,0,0.12)" },
  sheet: { flex: 1, backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: N[200] },
  grab: { alignSelf: "center", marginTop: 8, marginBottom: 4, width: 40, height: 4, borderRadius: 2, backgroundColor: N[300] },
  head: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: N[100], paddingHorizontal: 16, paddingVertical: 10 },
  headTitle: { fontSize: 17, lineHeight: 25, fontWeight: "700", letterSpacing: -0.34, color: N[950] },
  headBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: N[100] },
  foot: { borderTopWidth: 1, borderTopColor: N[100], backgroundColor: "#fff", paddingHorizontal: 16, paddingTop: 12 },
  note: { marginBottom: 8, textAlign: "center", fontSize: 12, fontWeight: "500" },
  mini: { position: "absolute", left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 22, backgroundColor: N[950], paddingHorizontal: 16, paddingVertical: 14, boxShadow: "0px 16px 40px rgba(15,23,42,0.28)" },
  miniPhoto: { width: 44, height: 44, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
  miniUp: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
});
