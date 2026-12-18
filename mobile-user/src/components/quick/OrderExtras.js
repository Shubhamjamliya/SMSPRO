// Grocery-only parts of the order page: delivery code, return window, return tracking (web
// components/DeliveryOtpDisplay.jsx and components/return/*).
import { router } from "expo-router";
import { AlertTriangle, CheckCircle, ChevronRight, Circle, Clock, MapPin, Package, RefreshCw, Shield, Truck, XCircle } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import quick from "../../api/quick";
import useLatest from "../../hooks/useLatest";
import { subscribeToOrder } from "../../lib/socket";
import { padHour } from "../../lib/time";
import { ACTIVE, countdown, FINISHED, liveEligibility, refundText, STATUS_TEXT, timelineOf } from "../../screens/quick/returns";
import { shadow, tw } from "../../theme/tokens";
import { AppImage, Text, toast } from "../ui";

const RETURN_POLL_MS = 30 * 1000;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function useNow(active, every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [active, every]);
  return now;
}
// Codes are hidden while the app is not in front.
function useInFront() {
  const [front, setFront] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => setFront(state === "active"));
    return () => sub.remove();
  }, []);
  return front;
}

function CodeCard({ title, code, hint, seconds, banner }) {
  const soon = seconds > 0 && seconds <= 120;
  return (
    <View style={{ gap: 16 }}>
      {banner ? (
        <View style={styles.blue}>
          <View style={styles.blueIcon}><MapPin size={20} color="#155dfc" /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6, color: "#1c398e" }}>{banner[0]}</Text>
            <Text style={{ fontSize: 12, lineHeight: 16, color: "#1447e6" }}>{banner[1]}</Text>
          </View>
        </View>
      ) : null}
      <LinearGradient colors={soon ? ["#fffbeb", "#fffbeb"] : ["#faf5ff", "#eff6ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.code, { borderColor: soon ? "#ffd230" : "#e9d4ff" }]}>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
          <Shield size={20} color={soon ? "#e17100" : "#9810fa"} />
          <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "700", letterSpacing: 0.6, color: soon ? "#973c00" : "#6e11b0" }}>{title}</Text>
        </View>
        <Text style={{ fontFamily: "monospace", fontSize: 48, lineHeight: 58, fontWeight: "800", letterSpacing: 14, marginRight: -14, marginBottom: 12, color: soon ? "#461901" : "#3c0366" }}>{code}</Text>
        <Text style={{ fontSize: 12, lineHeight: 16, color: soon ? "#bb4d00" : "#8200db" }}>{hint}</Text>
      </LinearGradient>
      {seconds > 0 ? (
        <View style={[styles.timer, soon && { backgroundColor: "#fffbeb", borderColor: "#fee685" }]}>
          <Clock size={16} color={soon ? "#e17100" : tw.gray600} />
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: soon ? "#7b3306" : tw.gray700 }}>{soon ? "Expiring soon" : "Valid for"}</Text>
          <Text style={{ fontFamily: "monospace", fontSize: 18, lineHeight: 28, fontWeight: "700", color: soon ? "#461901" : tw.gray900 }}>{clock(seconds)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Code the rider asks for; it arrives over the socket when the rider is close. */
export function DeliveryCode({ orderId }) {
  const [code, setCode] = useState(null);
  const [done, setDone] = useState(false);
  const inFront = useInFront();
  const now = useNow(Boolean(code));
  useEffect(
    () =>
      subscribeToOrder(orderId, {
        "delivery:otp:generated": (p) => {
          if (String(p?.orderId) !== String(orderId)) return;
          setCode(p);
          setDone(false);
        },
        "delivery:otp:validated": (p) => {
          if (String(p?.orderId) !== String(orderId)) return;
          setCode(null);
          setDone(true);
        },
      }),
    [orderId],
  );
  if (done) {
    return (
      <View style={styles.confirmed}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#dcfce7", alignItems: "center", justifyContent: "center", marginBottom: 12 }}><CheckCircle size={40} color="#00a63e" /></View>
        <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: "#0d542b", marginBottom: 4 }}>Delivery Confirmed!</Text>
        <Text style={{ fontSize: 14, color: "#008236" }}>Your order has been successfully delivered</Text>
      </View>
    );
  }
  const seconds = code ? Math.max(0, Math.floor((new Date(code.expiresAt).getTime() - now) / 1000)) : 0;
  if (!seconds || !inFront) return null;
  return (
    <View style={{ gap: 16 }}>
      <CodeCard
        title="DELIVERY OTP"
        code={code.otp}
        hint="Share this code with your delivery partner"
        seconds={seconds}
        banner={code.deliveryPersonNearby ? ["DELIVERY PARTNER NEARBY", "Within 0-120 meters of your location"] : null}
      />
      <View style={[styles.timer, { padding: 12 }]}><Text style={{ flex: 1, textAlign: "center", fontSize: 12, lineHeight: 16, color: tw.gray600 }}>🔒 This OTP is valid for 10 minutes and will be hidden when you switch apps</Text></View>
    </View>
  );
}

const LEVELS = {
  normal: ["#d0fae5", "#ecfdf5", "#004f3b", "#007a55", "#009966"],
  warning: ["#fee685", "#fffbeb", "#7b3306", "#bb4d00", "#e17100"],
  critical: ["#ffccd3", "#fff1f2", "#8b0836", "#c70036", "#ec003f"],
  expired: [tw.slate200, tw.slate50, tw.slate800, tw.slate600, tw.slate500],
};
export function ReturnWindowBanner({ eligibility, deliveredAt }) {
  const now = useNow(Boolean(eligibility) && eligibility.returnsEnabled !== false);
  if (!eligibility) return null;
  const live = liveEligibility(eligibility, now);
  const left = live.remainingSeconds;
  const off = eligibility.returnsEnabled === false;
  const level = off || live.expired || left <= 0 ? "expired" : left <= 2 * 3600 ? "critical" : left <= 24 * 3600 ? "warning" : "normal";
  const [border, background, title, subtitle, icon] = LEVELS[level];
  const date = new Date(deliveredAt || eligibility.deliveredAt || NaN);
  const delivered = Number.isNaN(date.getTime())
    ? null
    : padHour(date.toLocaleString("en-IN", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }));
  const days = Math.max(1, Math.round((Number(eligibility.returnWindowHours) || 72) / 24));
  const closed = live.items.length - live.open.length;
  const mixed = new Set(live.open.map((i) => i.returnEligibleUntil)).size > 1;
  const Icon = level === "normal" ? Clock : AlertTriangle;
  return (
    <View style={{ borderRadius: 14, borderWidth: 1, borderColor: border, backgroundColor: background, padding: 16 }}>
      {delivered ? <Text style={styles.small}>Delivered <Text style={{ fontSize: 12, fontWeight: "600", color: tw.slate700 }}>{delivered}</Text></Text> : null}
      <View style={delivered && { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: border }}>
        {level === "expired" ? (
          <>
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: title }}>{off ? "Returns unavailable" : "Return window expired"}</Text>
            <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: subtitle }}>
              {off ? "Returns are currently disabled by the store." : `Returns were available for ${days} day${days === 1 ? "" : "s"} after delivery.`}
            </Text>
          </>
        ) : (
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Icon size={20} color={icon} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: title }}>{live.open.length ? `${live.open.length} item${live.open.length === 1 ? "" : "s"} returnable` : "Return available"}</Text>
              <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, fontWeight: "600", color: subtitle }}>{mixed ? "Earliest window closes in " : ""}{countdown(left)} left</Text>
              {closed > 0 ? <Text style={[styles.small, { marginTop: 4 }]}>{closed} item{closed === 1 ? "'s" : "s'"} return window has already closed.</Text> : null}
              {level === "warning" ? <Text style={{ marginTop: 4, fontSize: 12, color: subtitle }}>Return window closing soon.</Text> : null}
              {level === "critical" ? <Text style={{ marginTop: 4, fontSize: 12, color: subtitle }}>Hurry! Return window ends very soon.</Text> : null}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

function PickupCode({ orderId, ret }) {
  const [code, setCode] = useState(null);
  const inFront = useInFront();
  const now = useNow(Boolean(code));
  const wanted = ["return_approved", "return_pickup_assigned", "return_in_transit"].includes(ret.returnStatus);
  const sellerId = ret.sellerId;
  useEffect(() => {
    if (!wanted || !inFront) return undefined;
    let active = true;
    const load = () =>
      quick.getReturnPickupOtp(orderId, sellerId ? { sellerId } : {}).then(
        (res) => {
          const found = res?.result || res?.data;
          if (active && found?.otp) setCode({ ...found, until: found.expiresAt ? new Date(found.expiresAt).getTime() : Date.now() + 600000 });
        },
        () => {},
      );
    load();
    const timer = setInterval(load, RETURN_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [orderId, sellerId, wanted, inFront]);
  if (!wanted || !code || !inFront) return null;
  return (
    <CodeCard
      title="PICKUP OTP"
      code={code.otp}
      hint="Give this code to the delivery partner at pickup"
      seconds={Math.max(0, Math.floor((code.until - now) / 1000))}
      banner={["RETURN PICKUP RIDER", "Share this OTP when the rider arrives to collect items"]}
    />
  );
}

function Progress({ ret }) {
  const steps = timelineOf(ret);
  if (["return_rejected", "return_cancelled"].includes(ret.returnStatus)) {
    return (
      <View style={{ borderRadius: 32, borderWidth: 1, borderColor: "#ffccd3", backgroundColor: "#fff1f2", padding: 20 }}>
        <Text style={{ textAlign: "center", fontSize: 16, fontWeight: "600", color: "#c70036" }}>{ret.returnStatus === "return_rejected" ? "Return Rejected" : "Return Cancelled"}</Text>
        {ret.returnRejectedReason ? <Text style={{ marginTop: 8, textAlign: "center", fontSize: 14, color: "#ec003f" }}>{ret.returnRejectedReason}</Text> : null}
      </View>
    );
  }
  return (
    <View style={styles.progress}>
      {steps.length ? <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 2.4, color: tw.slate500, marginBottom: 16 }}>RETURN PROGRESS</Text> : <Text style={{ textAlign: "center", fontSize: 14, color: tw.slate500 }}>Return progress is loading...</Text>}
      {steps.map((step, i) => {
        const done = step.status === "completed";
        const active = step.status === "active";
        const bad = step.status === "rejected";
        const last = i === steps.length - 1;
        return (
          <View key={step.id || i} style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingBottom: last ? 0 : 16 }}>
            {last ? null : <View style={{ position: "absolute", left: 21, top: 44, bottom: 0, width: 2, backgroundColor: done ? "#00bc7d" : tw.slate200 }} />}
            <View style={[styles.stepDot, done && { backgroundColor: "#00bc7d" }, active && { backgroundColor: "#fef3c6", borderWidth: 2, borderColor: "#ffb900" }, bad && { backgroundColor: "#ffe4e6" }]}>
              {done ? <CheckCircle size={22} color="#ffffff" /> : active ? <ActivityIndicator size="small" color="#e17100" /> : <Circle size={20} color={bad ? "#ec003f" : tw.slate400} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: bad ? "#c70036" : done ? tw.slate900 : active ? "#bb4d00" : tw.slate400 }}>{step.label}</Text>
              {active ? <Text style={{ marginTop: 2, fontSize: 12, fontWeight: "500", color: "#e17100" }}>In progress...</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function ReturnCard({ ret, orderId, refreshing, onReload }) {
  const [cancelling, setCancelling] = useState(false);
  const finished = FINISHED.includes(ret.returnStatus);
  const coming = ["return_pickup_assigned", "return_in_transit"].includes(ret.returnStatus);
  const canCancel = ["return_requested", "return_approved", "return_pickup_assigned"].includes(ret.returnStatus);
  const hasRider = ret.dispatch?.acceptedAt || ["assigned", "accepted", "completed"].includes(String(ret.dispatch?.status || "").toLowerCase());
  const cancel = async () => {
    setCancelling(true);
    try {
      await quick.cancelReturn(orderId, { reason: "Cancelled by customer" });
      toast.success("Return request cancelled");
      await onReload();
    } catch (err) {
      toast.error(err?.message || "Failed to cancel return");
    } finally {
      setCancelling(false);
    }
  };
  const ask = () => Alert.alert("Cancel this return request?", undefined, [{ text: "No", style: "cancel" }, { text: "Yes", style: "destructive", onPress: cancel }]);
  return (
    <View style={styles.return}>
      <View style={styles.returnHead}>
        <Package size={20} color="#e17100" />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.slate900 }}>{finished ? "Return update" : "Return in progress"}</Text>
          <Text style={styles.small}>{STATUS_TEXT[ret.returnStatus] || "Unknown"}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh return status" hitSlop={8} disabled={refreshing} onPress={onReload} style={{ padding: 8 }}>
          {refreshing ? <ActivityIndicator size="small" color={tw.slate500} /> : <RefreshCw size={16} color={tw.slate500} />}
        </Pressable>
      </View>
      <View style={{ padding: 16, gap: 16 }}>
        <Progress ret={ret} />
        {ret.returnItems?.length ? (
          <View style={{ borderRadius: 14, borderWidth: 1, borderColor: tw.slate100, padding: 12, gap: 8 }}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 1.2, color: tw.slate500 }}>RETURNED ITEMS</Text>
            {ret.returnItems.map((item, i) => {
              const price = Number(item.unitPrice ?? item.price ?? 0);
              const of = Number(item.orderedQty ?? 0);
              const variant = item.variantName || item.notes;
              return (
                <View key={item.lineKey || item.itemId || i} style={styles.returnItem}>
                  <View style={styles.returnImage}>{item.image || item.mainImage ? <AppImage src={item.image || item.mainImage} width={48} placeholderType="none" style={{ width: 48, height: 48 }} /> : <Package size={20} color={tw.slate300} />}</View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: tw.slate900 }}>{item.name || "Item"}</Text>
                    {variant ? <Text style={{ marginTop: 2, fontSize: 11, fontWeight: "600", color: tw.red600 }}>{variant}</Text> : null}
                    <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 16, color: tw.slate500 }}>
                      Returning {Number(item.returnedQty ?? item.quantity ?? 0)}{of > 0 ? ` of ${of} delivered` : ""}{price > 0 ? ` · ₹${price.toFixed(2)} each` : ""}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
        <PickupCode orderId={orderId} ret={ret} />
        {coming ? (
          <View style={styles.live}>
            <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: "#fef3c6", alignItems: "center", justifyContent: "center" }}><Truck size={20} color="#bb4d00" /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#7b3306" }}>Live return pickup</Text>
              <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: "#bb4d00" }}>Your return pickup rider is en route. Share the pickup OTP when they arrive.</Text>
              {hasRider ? <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "600", color: "#973c00" }}>Rider assigned</Text> : null}
            </View>
          </View>
        ) : null}
        <View style={{ borderRadius: 14, backgroundColor: tw.slate50, padding: 12, gap: 4 }}>
          {[
            ["Refund method", String(ret.refundMethod || "—").toUpperCase()],
            ["Refund amount", `₹${Number(ret.returnRefundAmount || 0).toFixed(2)}`],
            ret.refundStatus && ret.refundStatus !== "none" && ["Refund status", ret.refundStatusLabel || refundText(ret.refundStatus)],
          ].filter(Boolean).map(([label, value]) => (
            <Text key={label} style={{ fontSize: 12, lineHeight: 16, color: tw.slate600 }}>{label}: <Text style={{ fontSize: 12, fontWeight: "700", color: tw.slate600 }}>{value}</Text></Text>
          ))}
        </View>
        {canCancel ? (
          <Pressable accessibilityRole="button" disabled={cancelling} onPress={ask} style={[styles.cancel, cancelling && { opacity: 0.6 }]}>
            <XCircle size={16} color="#ec003f" />
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#ec003f" }}>{cancelling ? "Cancelling..." : "Cancel return request"}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Return window, running returns and the "Return items" link of a delivered order. */
export function ReturnSection({ order, orderId }) {
  const [returns, setReturns] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const orderRef = useLatest(orderId);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const load = useCallback(async () => {
    setRefreshing(true);
    const res = await quick.getReturnStatus(orderRef.current).catch(() => null);
    if (!aliveRef.current) return;
    const result = res?.data || res?.result;
    setReturns((old) => result?.returns || old || []);
    if (result?.returnEligibility) setFresh(result.returnEligibility);
    setRefreshing(false);
  }, [orderRef]);
  const running = (returns || []).some((r) => ACTIVE.includes(r.returnStatus));
  useEffect(() => {
    load();
  }, [load, orderId]);
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => AppState.currentState === "active" && load(), RETURN_POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  const now = useNow(true, 30000);
  const eligibility = fresh || order.returnEligibility;
  const live = liveEligibility(eligibility, now);
  const open = live?.open.length || 0;
  const canReturn = Boolean(live?.canReturn);
  return (
    <View style={{ gap: 16 }}>
      <ReturnWindowBanner eligibility={eligibility} deliveredAt={eligibility?.deliveredAt || order.deliveryState?.deliveredAt || order.deliveredAt} />
      {(returns || []).filter((r) => STATUS_TEXT[r.returnStatus]).map((r) => <ReturnCard key={r.returnId || r.id} ret={r} orderId={orderId} refreshing={refreshing} onReload={load} />)}
      {canReturn ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/quick/orders/${orderId}/return`)} style={styles.cta}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "#fffbeb", alignItems: "center", justifyContent: "center" }}><Package size={20} color="#e17100" /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.gray900 }}>Return items</Text>
            <Text style={{ fontSize: 14, lineHeight: 20, color: tw.gray500 }}>{open ? `${open} item${open === 1 ? "" : "s"} still eligible for return` : "Request a return for eligible items"}</Text>
          </View>
          <ChevronRight size={20} color={tw.gray400} />
        </Pressable>
      ) : running || returns === null ? null : (
        <Text style={{ paddingHorizontal: 16, textAlign: "center", fontSize: 14, lineHeight: 20, color: tw.slate500 }}>No items on this order are returnable anymore.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: 12, lineHeight: 16, color: tw.slate500 },
  blue: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: "#bedbff", backgroundColor: "#eff6ff", padding: 12 },
  blueIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#dbeafe", alignItems: "center", justifyContent: "center" },
  code: { borderRadius: 24, borderWidth: 1, padding: 24, alignItems: "center" },
  timer: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: tw.gray200, backgroundColor: tw.gray50, padding: 16 },
  confirmed: { alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: "#b9f8cf", backgroundColor: "#f0fdf4", padding: 24 },
  progress: { borderRadius: 32, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", padding: 20, ...shadow.sm },
  stepDot: { width: 44, height: 44, borderRadius: 22, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center" },
  return: { borderRadius: 14, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", ...shadow.sm },
  returnHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  returnItem: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: tw.slate50, padding: 12 },
  returnImage: { width: 48, height: 48, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  live: { flexDirection: "row", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: "#fef3c6", backgroundColor: "#fffbeb", padding: 16 },
  cancel: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "#ffccd3", paddingVertical: 12 },
  cta: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, backgroundColor: "#ffffff", padding: 16, ...shadow.sm },
});
