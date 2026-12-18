// Web BookingTrack (/services/track/:id): the professional on the map, with a sheet for the
// address, start code, extra work to pay for and a call button. Position comes over the socket.
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowLeft, ChevronDown, ChevronUp, CircleCheck, Clock, Crosshair, IndianRupee, KeyRound, LoaderCircle, MapPin, Maximize, Minimize, Phone, Star, User } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { AppState, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { calcHeading, distanceMeters, fetchDrivingRoute, findClosestPointIndex } from "../../components/orders/mapGeo";
import { PaymentDialog } from "../../components/services/BookingDialogs";
import { call, IconBox, Spin } from "../../components/services/BookingParts";
import { Bones, hsBack, HsHeader, idOf, LoadError, Media } from "../../components/services/ui";
import { NoMap } from "../../components/taxi/TaxiMaps";
import { Screen, Text, toast } from "../../components/ui";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import useLatest from "../../hooks/useLatest";
import { trackBooking } from "../../lib/hsSocket";
import { addonDue, addressText, codeOf, extraTotal, firstPhone, isClosed, isWorkOver, partnerOf, payCodeOf, photoOf, ratingOf, statusOf } from "./booking";
import useBookingPay from "./useBookingPay";

const RIDER = require("../../../assets/images/MapRider.png");
const TEAL = "#009689";
const pointOf = (o) => {
  const lat = parseFloat(o?.lat);
  const lng = parseFloat(o?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { lat, lng } : null;
};
const coord = (p) => ({ latitude: p.lat, longitude: p.lng });

/** Straight-line distance and the time it takes at 30 km/h, as on the web. */
const farOff = (from, to) => {
  if (!from || !to) return {};
  const metres = distanceMeters(from, to);
  const minutes = Math.round(metres / 500);
  return {
    distance: metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`,
    eta: minutes < 1 ? "< 1 min" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`,
  };
};

const Round = ({ icon: Icon, label, onPress, on, style }) => (
  <Pressable accessibilityLabel={label} hitSlop={6} onPress={onPress} style={[styles.round, on && { backgroundColor: TEAL }, style]}><Icon size={16} color={on ? "#fff" : "#364153"} /></Pressable>
);

function RiderMap({ rider, home, bottom, recenter, onPan }) {
  const map = useRef(null);
  const [path, setPath] = useState([]);
  const both = Boolean(rider && home);
  const pathRef = useLatest(path);
  const fit = () => {
    const points = [rider, home].filter(Boolean).map(coord);
    if (points.length > 1) map.current?.fitToCoordinates(points, { edgePadding: { top: 140, right: 70, bottom: bottom + 40, left: 50 }, animated: true });
    else if (points.length) map.current?.animateCamera({ center: points[0], zoom: 15 });
  };
  const fitRef = useLatest(fit);
  // The road is asked for once; what is already behind the rider is cut off below.
  useEffect(() => {
    if (!both) return undefined;
    let live = true;
    if (!pathRef.current.length) fetchDrivingRoute(rider, home).then((route) => live && route && setPath(route.path));
    const t = setTimeout(() => fitRef.current(), 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [both]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (recenter) fitRef.current();
  }, [recenter, fitRef]);

  if (!GOOGLE_MAPS_API_KEY) return <NoMap style={{ paddingBottom: bottom }} />;
  const ahead = rider && path.length > 1 ? [rider, ...path.slice(findClosestPointIndex(path, rider) + 1)] : [];
  const heading = Number(rider?.heading) || (ahead.length > 1 ? calcHeading(ahead[0].lat, ahead[0].lng, ahead[1].lat, ahead[1].lng) : 0);
  const start = home || rider || { lat: 20.5937, lng: 78.9629 };
  return (
    <MapView
      ref={map}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialRegion={{ ...coord(start), latitudeDelta: home || rider ? 0.04 : 20, longitudeDelta: home || rider ? 0.04 : 20 }}
      onMapReady={() => fitRef.current()}
      onPanDrag={onPan}
      toolbarEnabled={false}
      showsMyLocationButton={false}
    >
      {ahead.length > 1 ? <Polyline coordinates={ahead.map(coord)} strokeColor="#0F766E" strokeWidth={6} /> : null}
      {home ? <Marker coordinate={coord(home)} pinColor="#e7000b" /> : null}
      {rider ? (
        <Marker coordinate={coord(rider)} anchor={{ x: 0.5, y: 0.5 }} rotation={heading} flat>
          <Image source={RIDER} style={{ width: 56, height: 56 }} resizeMode="contain" />
        </Marker>
      ) : null}
    </MapView>
  );
}

const Strip = ({ icon, title, note, colors, onPress }) => (
  <Pressable disabled={!onPress} onPress={onPress}>
    <LinearGradient colors={colors} style={[styles.row, { gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 }]}>
      <IconBox icon={icon} size={26} glyph={14} color="#fff" background="rgba(255,255,255,0.2)" border="rgba(255,255,255,0.3)" />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 10, lineHeight: 13, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: "#fff" }}>{title}</Text>
        <Text style={{ fontSize: 10, lineHeight: 13, color: "#fff" }}>{note}</Text>
      </View>
    </LinearGradient>
  </Pressable>
);

function Addons({ b, due, busy, onPay }) {
  const [cash, setCash] = useState(false);
  const chooseCash = () => {
    setCash(true);
    toast.success("You selected Cash. Please hand over the amount to the professional.");
  };
  return (
    <LinearGradient colors={["#615fff", "#9810fa", "#432dd7"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20, borderRadius: 24 }}>
      <View style={{ flexDirection: "row", gap: 12, marginBottom: 12 }}>
        <IconBox icon={IndianRupee} size={40} glyph={20} color="#fff" background="rgba(255,255,255,0.2)" border="rgba(255,255,255,0.3)" style={{ borderRadius: 14 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: "rgba(255,255,255,0.8)" }}>Extra Add-on Added</Text>
          <Text style={{ marginBottom: 8, fontSize: 12, lineHeight: 16, fontWeight: "500", color: "#fff" }}>Professional added extra services.</Text>
          <View style={{ padding: 8, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.1)" }}>
            {b.bill.services.filter((s) => !s.isOriginal).map((s, i) => (
              <View key={i} style={[styles.between, { paddingVertical: 2 }]}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 11, fontWeight: "500", color: "#fff" }}>{s.name}</Text>
                <Text style={{ fontSize: 11, fontWeight: "500", color: "#fff" }}>₹{extraTotal(s)}</Text>
              </View>
            ))}
            <View style={[styles.between, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.2)" }]}>
              <Text style={{ fontWeight: "900", color: "#fff" }}>Total Extra</Text>
              <Text style={{ fontWeight: "900", color: "#fff" }}>₹{due.toFixed(2)}</Text>
            </View>
          </View>
        </View>
      </View>
      {cash ? (
        <View style={{ alignItems: "center", padding: 10, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", backgroundColor: "rgba(255,255,255,0.2)" }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#fff" }}>Cash Payment Noted</Text>
          <Text style={{ marginTop: 2, fontSize: 9, color: "rgba(255,255,255,0.8)" }}>Please hand over ₹{due.toFixed(2)} to the professional.</Text>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={chooseCash} style={[styles.addonBtn, { borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", backgroundColor: "rgba(255,255,255,0.2)" }]}><Text style={{ fontSize: 11, fontWeight: "700", color: "#fff" }}>Pay Cash</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={onPay} style={[styles.addonBtn, { backgroundColor: "#fff" }]}><Text style={{ fontSize: 11, fontWeight: "700", color: "#432dd7" }}>Pay Online</Text></Pressable>
        </View>
      )}
    </LinearGradient>
  );
}

const TITLES = { in_progress: "Service In Progress", visited: "Professional Arrived", journey_started: "On the way", work_done: "Work Completed", awaiting_payment: "Request Accepted" };

function Tracking({ b, live, config, reload }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState(false);
  const [whole, setWhole] = useState(false);
  const [paying, setPaying] = useState(false);
  const [center, setCenter] = useState({ on: true, n: 0 });
  const [sheet, setSheet] = useState(230);
  const id = idOf(b);
  const pay = useBookingPay(b, async () => {
    await reload();
    router.replace(`/services/booking/${id}`);
  });

  const status = statusOf(b);
  const partner = partnerOf(b);
  const rider = live || pointOf(partner?.location) || pointOf(partner?.address);
  const home = pointOf(b.address);
  const { distance, eta } = status === "journey_started" || live ? farOff(rider, home) : {};
  const here = ["visited", "in_progress"].includes(status);
  const code = ["confirmed", "assigned", "journey_started"].includes(status) ? codeOf(b) : "";
  const due = isWorkOver(b) ? 0 : addonDue(b);
  const paid = b.paymentStatus === "success";
  const started = here || ["journey_started", "work_done"].includes(status);
  const helpline = firstPhone(config?.supportPhone);
  const phone = started ? firstPhone(partner?.phone) : "";
  const photo = photoOf(b);
  const rating = ratingOf(b);
  const Chevron = whole ? ChevronUp : ChevronDown;

  return (
    <View style={{ flex: 1 }}>
      <RiderMap rider={rider} home={home} bottom={full ? insets.bottom : sheet} recenter={center.n} onPan={() => center.on && setCenter((c) => ({ ...c, on: false }))} />
      {!rider ? (
        <View pointerEvents="none" style={[styles.waiting, { bottom: sheet + 40 }]}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: "#00bba7" }} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#364153" }}>Waiting for rider location...</Text>
        </View>
      ) : null}
      <Round icon={ArrowLeft} label="Go back" onPress={() => hsBack("/services/bookings")} style={{ top: insets.top + 12, left: 12 }} />
      <Round icon={full ? Minimize : Maximize} label={full ? "Show details" : "Full screen map"} onPress={() => setFull(!full)} style={{ top: insets.top + 64, right: 12 }} />
      <Round icon={Crosshair} label="Centre the map" on={center.on && Boolean(rider)} onPress={() => setCenter((c) => ({ on: true, n: c.n + 1 }))} style={{ top: insets.top + 112, right: 12 }} />
      {full && distance ? (
        <View style={[styles.summary, { top: insets.top + 12 }]}>
          {[[MapPin, "Remaining", distance, TEAL, "#f0fdfa"], [Clock, "ETA", eta, "#ff6900", "#fff7ed"]].map(([Icon, label, value, color, backgroundColor]) => (
            <View key={label} style={[styles.row, { gap: 8 }]}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor }}><Icon size={16} color={color} /></View>
              <View><Text style={styles.tiny}>{label}</Text><Text style={{ fontSize: 14, fontWeight: "900", color: "#1e2939" }}>{value}</Text></View>
            </View>
          ))}
        </View>
      ) : null}
      {full ? null : (
        <View onLayout={(e) => setSheet(e.nativeEvent.layout.height)} style={[styles.sheet, { maxHeight: open ? height * 0.85 : 350 + insets.bottom }]}>
          <Pressable accessibilityLabel={open ? "Show less" : "Show more"} onPress={() => setOpen(!open)} style={{ alignItems: "center", paddingVertical: 8 }}><View style={{ width: 40, height: 6, borderRadius: 3, backgroundColor: "#d1d5dc" }} /></Pressable>
          <ScrollView contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 20 }}>
            <View style={styles.between}>
              <View style={{ flex: 1 }}>
                <View style={[styles.row, { gap: 4 }]}>
                  <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: TEAL }} />
                  <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", color: TEAL }}>{here ? "Expert at your location" : eta ? `Arriving in ${eta}` : status === "journey_started" ? "Calculating time..." : partner ? "Professional assigned" : "Finding your expert"}</Text>
                </View>
                <Text heading style={{ fontSize: 16, lineHeight: 20, fontWeight: "500", color: "#101828" }}>{TITLES[status] || (partner ? "Booking Confirmed" : "Booking Placed")}</Text>
              </View>
              {distance ? <View style={{ alignItems: "flex-end" }}><Text style={styles.tiny}>Distance</Text><Text style={{ fontSize: 14, lineHeight: 17.5, fontWeight: "700", color: "#1e2939" }}>{distance}</Text></View> : null}
            </View>
            <Pressable onPress={() => setWhole(!whole)} style={styles.box}>
              <View style={[styles.row, { gap: 10 }]}>
                <View style={[styles.dot, { width: 26, height: 26 }]}><MapPin size={14} color={TEAL} /></View>
                <View style={{ flex: 1 }}>
                  <Text heading style={{ fontSize: 10, lineHeight: 12.5, fontWeight: "500", letterSpacing: 0.5, textTransform: "uppercase", color: "#101828" }}>Your Location</Text>
                  <Text numberOfLines={whole ? undefined : 1} style={{ marginTop: 2, fontSize: 12, lineHeight: 17, fontWeight: "500", color: "#4a5565" }}>{addressText(b.address)}</Text>
                </View>
                <View style={styles.dot}><Chevron size={14} color="#99a1af" /></View>
              </View>
            </Pressable>
            {code ? (
              <View style={[styles.box, styles.between, { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#fff" }]}>
                <View style={[styles.row, { gap: 8 }]}>
                  <IconBox icon={KeyRound} size={26} glyph={14} color={TEAL} background="#f0fdfa" border="#cbfbf1" />
                  <View>
                    <Text style={styles.tiny}>Start Code</Text>
                    <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: "900", letterSpacing: 2.4, color: TEAL }}>{code}</Text>
                  </View>
                </View>
                <Text style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#f9fafb", fontSize: 8, fontWeight: "700", color: "#6a7282" }}>Waiting</Text>
              </View>
            ) : null}
            {status === "visited" && !codeOf(b) ? <Strip icon={CircleCheck} title="Professional Arrived" note="Expert is starting the work now." colors={["#00bba7", "#007a55"]} /> : null}
            {status === "work_done" && !b.customerConfirmationOTP && !b.cashCollected ? (
              <View style={[styles.box, styles.row, { gap: 8, backgroundColor: "#fff", borderColor: "#cbfbf1" }]}>
                <Spin icon={LoaderCircle} size={16} color={TEAL} />
                <View style={{ flex: 1 }}><Text style={{ fontSize: 11, fontWeight: "700", color: "#101828" }}>Finalizing Bill</Text><Text style={{ fontSize: 10, color: "#6a7282" }}>Professional is finalizing payment details. Please wait...</Text></View>
              </View>
            ) : null}
            {due ? <Addons b={b} due={due} busy={pay.busy} onPay={pay.payOnline} /> : null}
            {(payCodeOf(b) || paid) && status === "work_done" && !b.cashCollected ? (
              <Strip icon={paid ? CircleCheck : IndianRupee} title={paid ? "Payment Received" : "Final Payment"} note={paid ? "Verified Successfully" : `₹${Number(b.finalAmount || 0).toLocaleString("en-IN")} — Tap to pay`} colors={paid ? ["#00c950", "#007a55"] : ["#ff6900", "#e7000b"]} onPress={() => setPaying(true)} />
            ) : null}
            {partner ? (
              <View style={[styles.box, styles.row, { gap: 8, paddingHorizontal: 10 }]}>
                <View style={[styles.dot, { width: 34, height: 34, overflow: "hidden" }]}>{photo ? <Media src={photo} width={34} style={StyleSheet.absoluteFill} /> : <User size={16} color="#99a1af" />}</View>
                <View style={{ flex: 1 }}>
                  <Text heading numberOfLines={1} style={{ fontSize: 12, lineHeight: 14, fontWeight: "500", color: "#101828" }}>{partner.name || "Service Partner"}</Text>
                  <View style={[styles.row, { gap: 4, marginTop: 2 }]}>
                    {rating > 0 ? <><Star size={10} color="#f0b100" fill="#f0b100" /><Text style={{ fontSize: 10, fontWeight: "700", color: "#364153" }}>{rating.toFixed(1)}</Text></> : null}
                    <Text style={{ fontSize: 9, fontWeight: "500", color: "#99a1af" }}>{rating > 0 ? "• " : ""}Verified</Text>
                  </View>
                </View>
                {phone ? (
                  <Pressable accessibilityLabel="Call the professional" hitSlop={8} onPress={() => call(phone)} style={[styles.dot, { width: 34, height: 34, borderColor: "#dcfce7", backgroundColor: "#dcfce7" }]}><Phone size={14} color="#008236" /></Pressable>
                ) : helpline ? (
                  <Pressable accessibilityLabel="Call customer care" hitSlop={8} onPress={() => call(helpline)} style={styles.care}><Phone size={12} color="#e17100" /><Text style={{ fontSize: 7.5, lineHeight: 9, fontWeight: "700", textTransform: "uppercase", color: "#e17100" }}>Care</Text></Pressable>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      )}
      <PaymentDialog visible={paying} b={b} busy={pay.busy} onlineOff={config?.isOnlinePaymentEnabled === false} onClose={() => setPaying(false)} onPay={pay.payOnline} />
    </View>
  );
}

export default function ServicesTrackScreen() {
  const { id } = useLocalSearchParams();
  const [live, setLive] = useState(null);
  const { data: config } = useLoad(async () => (await hs.getConfig())?.settings || {}, [], { silent: true });
  const { data: b, loading, reload, refresh } = useLoad(async () => (await hs.getBooking(id))?.data || null, [id], { silent: true });
  const reloadRef = useLatest(reload);
  useEffect(() => trackBooking(id, { onLocation: setLive, onUpdate: () => reloadRef.current() }), [id, reloadRef]);
  useEffect(() => {
    const t = setInterval(() => AppState.currentState === "active" && reloadRef.current(), 10000);
    return () => clearInterval(t);
  }, [reloadRef]);

  // Nothing left to follow: the booking page shows how it ended.
  const over = b && isClosed(b);
  useEffect(() => {
    if (over) router.replace(`/services/booking/${id}`);
  }, [over, id]);

  return (
    <Screen background="#fff" statusBarStyle="dark" edges={[]}>
      {b && !over ? <Tracking b={b} live={live} config={config} reload={reload} /> : (
        <>
          <HsHeader title="Track Booking" size={18} box={40} onBack={() => hsBack("/services/bookings")} />
          {loading || over ? <Bones shapes={[["100%", 420, 24], ["100%", 160, 24]]} /> : <LoadError text="Could not load this booking." onRetry={refresh} />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  round: { position: "absolute", width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 4px 15px rgba(0,0,0,0.15)" },
  waiting: { position: "absolute", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: "#cbfbf1", backgroundColor: "#fff", boxShadow: "0px 8px 20px rgba(0,0,0,0.1)" },
  summary: { position: "absolute", alignSelf: "center", flexDirection: "row", gap: 24, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 32, backgroundColor: "#fff", boxShadow: "0px 8px 24px rgba(0,0,0,0.15)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: "#fff", boxShadow: "0px -6px 30px rgba(0,0,0,0.18)" },
  tiny: { fontSize: 8, lineHeight: 10, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", color: "#99a1af" },
  box: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#f9fafb" },
  dot: { width: 20, height: 20, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#e5e7eb", backgroundColor: "#fff" },
  care: { width: 38, height: 32, gap: 2, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb" },
  addonBtn: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 14 },
});
