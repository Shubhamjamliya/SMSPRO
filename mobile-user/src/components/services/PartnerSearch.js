// Waiting for a professional to accept the booking (web VendorSearchModal): live over the socket,
// with a check every few seconds in case an event is missed.
import { CircleAlert, Clock, X, Check } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Animated, Modal, Pressable, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import useLatest from "../../hooks/useLatest";
import { listen } from "../../lib/hsSocket";
import { useLoop } from "../home/anim";
import { errorMessage, useAction } from "../kit";
import { Text } from "../ui";
import { H, HsButton, idOf } from "./ui";

const TAKEN = ["accepted", "assigned", "confirmed"];
const ENDED = ["no_vendors", "rejected", "cancelled"];
/** The server lets a customer cancel an unassigned booking for three minutes. */
const CANCEL_MS = 3 * 60 * 1000;
const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function Radar() {
  const a = useLoop(3000);
  const b = useLoop(3000, { delay: 600 });
  const ring = (v, opacity) => ({ opacity: v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [opacity, 0, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.6, 1.3, 1.3] }) }] });
  return (
    <View style={styles.radar}>
      <Animated.View style={[styles.ring, { borderWidth: 2 }, ring(a, 0.6)]} />
      <Animated.View style={[styles.ring, { margin: 16 }, ring(b, 0.8)]} />
      <View style={styles.hub}><View style={styles.hubDot} /></View>
    </View>
  );
}

function Searching({ booking, others, minutes, onCancel }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const created = new Date(booking?.createdAt || start).getTime();
  const cancelLeft = CANCEL_MS - (now - created);
  return (
    <View style={styles.pane}>
      <Radar />
      <Text heading style={styles.title}>Searching Experts</Text>
      <Text style={styles.caps}>Finding nearby professionals{".".repeat((Math.floor((now - start) / 1000) % 3) + 1)}</Text>
      <View style={styles.timer}>
        <Clock size={14} color={H.muted} />
        <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 0.5, textTransform: "uppercase", color: H.sub }}>Search expires in <Text style={{ fontSize: 11, fontWeight: "700", color: H.text }}>{clock(minutes * 60000 - (now - start))}</Text></Text>
      </View>
      {others.length ? (
        <View style={styles.others}>
          <Text style={[styles.caps, { fontWeight: "700", marginBottom: 8 }]}>Also booking ({others.length})</Text>
          {others.map((b) => {
            const state = String(b.status || "").toLowerCase();
            const [label, color] = TAKEN.includes(state) ? ["Accepted", "#009966"] : ENDED.includes(state) ? ["Needs admin", "#fb2c36"] : ["Searching", H.muted];
            return (
              <View key={idOf(b)} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 6 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 11, fontWeight: "600", color: H.sub }}>{b.serviceCategory || b.serviceName || "Service"}</Text>
                <Text style={{ fontSize: 10, fontWeight: "700", textTransform: "uppercase", color }}>{label}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <Text style={[styles.caps, { marginBottom: 24, color: "#d1d5dc" }]}>Up to {minutes} min search window</Text>
      {booking && cancelLeft > 0 ? (
        <HsButton title={`Cancel Search (${clock(cancelLeft)})`} icon={X} outline color={H.red} onPress={onCancel} style={styles.cancel} textStyle={{ fontSize: 12, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase" }} />
      ) : null}
    </View>
  );
}

function Result({ colors, icon: Icon, title, text, detail, button, onPress }) {
  return (
    <View style={[styles.pane, { paddingHorizontal: 32 }]}>
      <LinearGradient colors={colors} style={styles.badge}><Icon size={46} color="#fff" strokeWidth={3} /></LinearGradient>
      <Text heading style={[styles.title, { fontSize: 30, lineHeight: 36, textAlign: "center" }]}>{title}</Text>
      {text ? <Text style={[styles.caps, { lineHeight: 20, textAlign: "center" }]}>{text}</Text> : null}
      <View style={{ width: "100%", marginVertical: 28 }}>{detail}</View>
      <HsButton title={button} color="#000" onPress={onPress} style={{ width: "100%", height: 56, borderRadius: 32 }} textStyle={{ fontSize: 12, fontWeight: "400", letterSpacing: 2.4, textTransform: "uppercase" }} />
    </View>
  );
}

/**
 * `search`: null, or { booking, others, error }. `booking` is missing while the request is being sent.
 * `onDone(id)` opens the booking; `onBack()` returns to the cart after a failure or a cancelled search.
 */
export default function PartnerSearch({ search, minutes, onDone, onBack }) {
  const [state, setState] = useState({ step: "waiting" });
  const [others, setOthers] = useState({});
  const [asking, setAsking] = useState(false);
  const [busy, run] = useAction();
  const booking = search?.booking;
  const id = idOf(booking);
  const [lastId, setLastId] = useState(id);
  if (id !== lastId) {
    setLastId(id);
    setState({ step: "waiting" });
    setOthers({});
    setAsking(false);
  }
  const actions = useLatest({ onDone });
  const step = search?.error != null ? "failed" : state.step;

  const read = useLatest((status, message, partner) => {
    const s = String(status || "").toLowerCase();
    if (s === "pending_admin") actions.current.onDone(id, "Request sent to Admin for manual assignment!");
    else if (TAKEN.includes(s)) setState({ step: "accepted", partner });
    else if (ENDED.includes(s)) setState({ step: "failed", message });
  });

  useEffect(() => {
    if (!id || step !== "waiting") return undefined;
    const mine = (data) => String(data?.bookingId) === id;
    const note = (data, status) => setOthers((o) => ({ ...o, [String(data?.bookingId)]: status }));
    const check = async () => {
      const res = await hs.getBooking(id).catch(() => null);
      if (res?.data) read.current(res.data.status, "", res.data.vendorId);
    };
    const stop = listen({
      booking_accepted: (d) => (mine(d) ? read.current("accepted", "", d.vendor) : note(d, "accepted")),
      booking_search_failed: (d) => (mine(d) ? read.current("no_vendors", d.message) : note(d, "no_vendors")),
      booking_updated: (d) => (mine(d) ? read.current(d.status, d.message) : note(d, d?.status)),
    });
    const timer = setInterval(check, 4000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [id, step, read]);

  useEffect(() => {
    if (step !== "accepted") return undefined;
    const t = setTimeout(() => actions.current.onDone(id), 2000);
    return () => clearTimeout(t);
  }, [step, id, actions]);

  const cancel = () => run(async () => {
    await hs.cancelBooking(id, "User cancelled search");
    setAsking(false);
    onBack(true);
  }, { errorFallback: "Could not cancel the search." });
  // Closing this while the search runs leaves it running; the booking page shows how it goes.
  const close = () => (step === "failed" ? onBack() : id ? onDone(id) : null);
  const message = search?.error ? errorMessage(search.error, "Failed to search for partners. Please try again.") : state.message;

  return (
    <Modal visible={Boolean(search)} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={styles.shade}>
        <View style={styles.card}>
          {step === "waiting" ? (
            <Searching booking={booking} others={(search?.others || []).map((b) => ({ ...b, status: others[idOf(b)] || b.status }))} minutes={minutes} onCancel={() => setAsking(true)} />
          ) : step === "accepted" ? (
            <Result
              colors={["#00bba7", "#009966"]}
              icon={Check}
              title="Booked!"
              text="Preparing for your service"
              detail={
                <View style={styles.partner}>
                  <Text heading style={{ fontSize: 20, fontWeight: "600", color: H.text }}>{state.partner?.businessName || state.partner?.name || "Service Partner"}</Text>
                  <Text style={styles.confirmed}>Confirmed</Text>
                </View>
              }
              button="Go to Details"
              onPress={() => onDone(id)}
            />
          ) : (
            <Result
              colors={message ? ["#ffb900", "#ff6900"] : ["#fb2c36", "#ec003f"]}
              icon={message ? Clock : X}
              title={message ? "Temporarily Unavailable" : "No Partners!"}
              text={message ? "" : "Nobody nearby could take this right now"}
              detail={<Text style={{ textAlign: "center", lineHeight: 22, color: H.sub }}>{message || "We couldn't find any available professionals for your request at the moment."}</Text>}
              button={message ? "Okay, Got It" : "Back to Details"}
              onPress={() => onBack()}
            />
          )}
          {id || step === "failed" ? <Pressable accessibilityLabel="Close" hitSlop={6} onPress={close} style={styles.close}><X size={16} color={H.sub} strokeWidth={3} /></Pressable> : null}
          {asking && step === "waiting" ? (
            <View style={styles.confirm}>
              <View style={styles.confirmIcon}><CircleAlert size={32} color="#fb2c36" /></View>
              <Text heading style={{ fontSize: 20, fontWeight: "700", color: H.text }}>Cancel Search?</Text>
              <Text style={{ marginTop: 8, marginBottom: 32, lineHeight: 22, textAlign: "center", color: H.sub }}>{"Your booking request will be cancelled and you'll be returned to checkout."}</Text>
              <HsButton title={busy ? "Cancelling..." : "Yes, Cancel Search"} busy={busy} color="#fb2c36" onPress={cancel} style={styles.confirmButton} textStyle={styles.confirmText} />
              <HsButton title="Keep Searching" outline color={H.text} disabled={busy} onPress={() => setAsking(false)} style={[styles.confirmButton, { marginTop: 12, borderColor: H.border }]} textStyle={styles.confirmText} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16, backgroundColor: "rgba(0,0,0,0.6)" },
  card: { width: "100%", maxWidth: 384, minHeight: 480, borderRadius: 40, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, overflow: "hidden" },
  pane: { minHeight: 480, alignItems: "center", justifyContent: "center", paddingTop: 40, paddingBottom: 32, paddingHorizontal: 24 },
  radar: { width: 208, height: 208, marginBottom: 24, alignItems: "center", justifyContent: "center" },
  ring: { ...StyleSheet.absoluteFill, borderRadius: 104, borderWidth: 1, borderColor: H.brand },
  hub: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF6F0", boxShadow: "0px 10px 15px rgba(0,0,0,0.1)" },
  hubDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: H.brand },
  title: { marginBottom: 8, fontSize: 20, lineHeight: 28, fontStyle: "italic", textTransform: "uppercase", color: H.text },
  caps: { fontSize: 10, lineHeight: 15, letterSpacing: 1.6, textTransform: "uppercase", color: H.muted },
  timer: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16, marginBottom: 20, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  others: { width: "100%", marginBottom: 20, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  cancel: { width: "100%", height: 46, borderRadius: 24, borderWidth: 2, borderColor: "#FCDADA", backgroundColor: "#FDECEC" },
  badge: { width: 96, height: 96, marginBottom: 28, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  partner: { width: "100%", padding: 24, borderRadius: 40, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  confirmed: { alignSelf: "flex-start", marginTop: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: H.border, fontSize: 10, textTransform: "uppercase", color: "#009689" },
  close: { position: "absolute", top: 24, right: 24, padding: 9, borderRadius: 20, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  confirm: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, backgroundColor: H.card },
  confirmIcon: { width: 64, height: 64, marginBottom: 20, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: "#FDE9E9" },
  confirmButton: { width: "100%", height: 52, borderRadius: 24 },
  confirmText: { fontSize: 14, fontWeight: "600", letterSpacing: 0.7, textTransform: "uppercase" },
});
