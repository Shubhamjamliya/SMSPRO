// Port of DeliveryV2 components/modals/NewOrderModal.jsx: the incoming offer sheet with a 30s
// countdown ring, road distances, details, slide-to-accept and decline.
import { ChevronDown, Clock3, CreditCard, MapPin, Navigation, Route, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { getRoadDistance } from "../../api/delivery";
import { buildFeedRequestViewModel, getFeedServiceKey } from "../../lib/delivery/feedRequestFormatters";
import { getHaversineDistance } from "../../lib/delivery/geo";
import { formatDeliveryAddressText, getPrimaryPickupLocation, getReturnDropLocation, isReturnPickupTrip, normalizePickupPoints } from "../../lib/delivery/orderRouting";
import { useDeliveryStore } from "../../store/deliveryStore";
import { colors } from "../../theme/tokens";
import { SLATE, Text } from "../kit";
import ActionSlider from "../trip/ActionSlider";
import RequestCard, { formatRequestId } from "./RequestCard";

const OFFER_SECONDS = 30;

function CountdownRing({ seconds }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const urgent = seconds <= 8;
  return (
    <View style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
      <Svg width={44} height={44} viewBox="0 0 44 44" style={[StyleSheet.absoluteFill, { transform: [{ rotate: "-90deg" }] }]}>
        <Circle cx="22" cy="22" r={r} fill="none" stroke="#E5E5E5" strokeWidth={3} />
        <Circle cx="22" cy="22" r={r} fill="none" stroke={urgent ? "#EF4444" : colors.primary} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, seconds / OFFER_SECONDS)))} />
      </Svg>
      <Text style={{ fontSize: 12, fontWeight: "700", color: urgent ? "#DC2626" : "#171717" }}>{seconds}</Text>
    </View>
  );
}

const Pill = ({ icon: Icon, children }) =>
  children ? (
    <View style={styles.pill}>
      <Icon size={12} color={SLATE[400]} />
      <Text style={{ fontSize: 11, fontWeight: "600", color: "#404040" }}>{children}</Text>
    </View>
  ) : null;

function TaxiOfferBody({ vm }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.box, { backgroundColor: "#FFF8F2" }]}>
        <Text style={styles.caption}>ESTIMATED FARE</Text>
        <Text style={{ fontSize: 32, fontWeight: "900", letterSpacing: -0.5, marginTop: 4 }}>{vm.earningsLabel || "—"}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          <Pill icon={CreditCard}>{vm.paymentLabel}</Pill>
          <Pill icon={Route}>{vm.tripDistanceLabel}</Pill>
          <Pill icon={Clock3}>{vm.etaLabel}</Pill>
        </View>
      </View>
      <View style={styles.box}>
        {[
          ["PICKUP", vm.pickup, "#10B981", "#059669"],
          ["DROP", vm.drop, "#EF4444", "#EF4444"],
        ].map(([label, stop, dot, fg], i) => (
          <View key={label} style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ alignItems: "center", paddingTop: 4 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} />
              {i === 0 ? <View style={{ flex: 1, minHeight: 28, borderLeftWidth: 1, borderStyle: "dashed", borderColor: SLATE[300], marginVertical: 4 }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: i === 0 ? 12 : 0 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: fg }}>{label}</Text>
              <Text style={{ fontSize: 13, fontWeight: "700", marginTop: 2 }} numberOfLines={1}>{stop.title}</Text>
              <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2 }} numberOfLines={2}>{stop.address}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[
          [Navigation, "TO PICKUP", vm.pickupDistanceLabel || "—"],
          [MapPin, "RIDE ID", formatRequestId(vm.requestId)],
        ].map(([Icon, label, value]) => (
          <View key={label} style={[styles.box, { flex: 1, backgroundColor: "#FAFAFA", padding: 12 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon size={14} color={SLATE[400]} />
              <Text style={{ fontSize: 10, fontWeight: "600", color: SLATE[400] }}>{label}</Text>
            </View>
            <Text style={{ fontSize: 14, fontWeight: "700", marginTop: 4 }}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const toPoint = (lat, lng) => (Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);

export default function NewOrderModal({ order, onAccept, onReject, onMinimize }) {
  const insets = useSafeAreaInsets();
  const riderLocation = useDeliveryStore((s) => s.riderLocation);
  const activeModule = useDeliveryStore((s) => s.activeModule);
  const [timeLeft, setTimeLeft] = useState(OFFER_SECONDS);
  const [showDetails, setShowDetails] = useState(false);
  const [roadLegs, setRoadLegs] = useState({ pickup: null, drop: null });
  const offerKey = [order?.orderId, order?._id, order?.id, order?.rideId, order?.dispatchAttempt, order?.attemptNumber].join("|");
  const primaryPickup = normalizePickupPoints(order)[0] || null;
  const isTaxi = getFeedServiceKey(order) === "taxi" || String(activeModule || "").toLowerCase() === "taxi";

  useEffect(() => {
    setTimeLeft(OFFER_SECONDS);
    setShowDetails(false);
    const id = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(id);
  }, [offerKey]);

  useEffect(() => {
    if (timeLeft <= 0) onReject();
  }, [timeLeft, onReject]);

  const coords = useMemo(() => {
    if (!order) return { pickup: null, drop: null };
    if (isReturnPickupTrip(order)) return { pickup: getPrimaryPickupLocation(order), drop: getReturnDropLocation(order) };
    const rest = primaryPickup?.location || order.restaurantLocation || order.restaurantId?.location || order.pickup || {};
    const pickup = toPoint(parseFloat(order.restaurant_lat || order.restaurantLat || rest.latitude || rest.lat), parseFloat(order.restaurant_lng || order.restaurantLng || rest.longitude || rest.lng));
    const geo = order?.deliveryAddress?.location?.coordinates;
    const raw = order.customerLocation || order.deliveryLocation || order.drop || (Array.isArray(geo) && geo.length >= 2 ? { lat: geo[1], lng: geo[0] } : null);
    return { pickup, drop: toPoint(parseFloat(raw?.lat ?? raw?.latitude), parseFloat(raw?.lng ?? raw?.longitude)) };
  }, [order, primaryPickup]);

  const local = useMemo(() => {
    if (!order) return { distanceKm: null, etaMins: null };
    const rawEta = order.estimatedTime || order.duration || order.eta;
    const rawDist = isReturnPickupTrip(order) ? null : order.pickupDistanceKm || order.distanceKm;
    if (rawDist != null) return { distanceKm: Number(rawDist).toFixed(1), etaMins: rawEta > 0 ? Math.ceil(rawEta) : Math.ceil((rawDist * 1000) / 416) + 5 };
    if (riderLocation && coords.pickup) {
      const m = getHaversineDistance(riderLocation.lat, riderLocation.lng, coords.pickup.lat, coords.pickup.lng);
      return { distanceKm: (m / 1000).toFixed(1), etaMins: rawEta > 0 ? Math.ceil(rawEta) : Math.ceil(m / 416) + (order.prepTime || 5) };
    }
    return { distanceKm: null, etaMins: rawEta > 0 ? Math.ceil(rawEta) : order.prepTime || 15 };
  }, [order, riderLocation, coords.pickup]);

  // Road distances when the server can route them (falls back to straight-line above).
  useEffect(() => {
    setRoadLegs({ pickup: null, drop: null });
    if (!order) return undefined;
    let cancelled = false;
    const leg = (from, to, key) => {
      if (!from || !to) return;
      getRoadDistance(from, to)
        .then((d) => {
          if (!cancelled && d && Number.isFinite(Number(d.distanceKm)) && d.source !== "haversine") setRoadLegs((p) => ({ ...p, [key]: d }));
        })
        .catch(() => {});
    };
    leg(riderLocation ? { lat: riderLocation.lat, lng: riderLocation.lng } : null, coords.pickup, "pickup");
    leg(coords.pickup, coords.drop, "drop");
    return () => {
      cancelled = true;
    };
  }, [offerKey, coords.pickup?.lat, coords.pickup?.lng, coords.drop?.lat, coords.drop?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const enriched = useMemo(() => {
    if (!order) return null;
    const isReturn = isReturnPickupTrip(order);
    const pickupKm = roadLegs.pickup?.distanceKm != null ? Number(roadLegs.pickup.distanceKm) : local.distanceKm != null ? Number(local.distanceKm) : isReturn ? null : order.pickupDistanceKm;
    const backendTrip = Number(order.tripDistanceKm ?? order.pickupDistanceKm ?? order.distanceKm);
    const roadTrip = roadLegs.drop?.distanceKm != null ? Number(roadLegs.drop.distanceKm) : null;
    const tripKm = isReturn
      ? roadTrip > 0 ? roadTrip : backendTrip > 0 ? backendTrip : null
      : roadTrip != null ? roadTrip : order.tripDistanceKm ?? order.deliveryDistanceKm;
    return { ...order, pickupDistanceKm: pickupKm, tripDistanceKm: tripKm, estimatedTime: roadLegs.pickup?.durationMinutes ?? roadLegs.drop?.durationMinutes ?? local.etaMins ?? order.estimatedTime };
  }, [order, roadLegs, local]);

  const vm = useMemo(() => buildFeedRequestViewModel(enriched, { expiresInSec: timeLeft, riderLocation }), [enriched, timeLeft, riderLocation]);
  if (!order || !vm) return null;
  const note = order?.note || order?.deliveryInstructions || "";
  const items = Array.isArray(order?.items) ? order.items : [];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onMinimize} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" }}>
        <View style={[styles.sheet, { backgroundColor: isTaxi ? "#fff" : SLATE[100] }]}>
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <Pressable onPress={onMinimize} style={{ alignSelf: "center", alignItems: "center", padding: 6 }} accessibilityLabel="Minimize offer">
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: isTaxi ? "rgba(255,106,0,0.3)" : SLATE[300], marginBottom: 2 }} />
              <ChevronDown size={16} color={SLATE[400]} />
            </Pressable>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 1.3, color: isTaxi ? colors.primary : SLATE[500] }}>{isTaxi ? "NEW RIDE REQUEST" : "NEW REQUEST"}</Text>
                <Text style={{ fontSize: 16, fontWeight: "700", marginTop: 2 }}>{isTaxi ? "Accept before it expires" : "Review & respond"}</Text>
              </View>
              <CountdownRing seconds={Math.max(0, timeLeft)} />
              <Pressable onPress={onMinimize} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#F5F5F5", alignItems: "center", justifyContent: "center" }} accessibilityLabel="Minimize">
                <X size={16} color={SLATE[500]} />
              </Pressable>
            </View>
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}>
            {isTaxi ? (
              <TaxiOfferBody vm={vm} />
            ) : (
              <>
                <RequestCard viewModel={vm} order={enriched} highlighted expanded={showDetails} onViewDetails={() => setShowDetails((v) => !v)} />
                {showDetails ? (
                  <View style={[styles.box, { gap: 10 }]}>
                    {note ? (
                      <View>
                        <Text style={styles.caption}>INSTRUCTIONS</Text>
                        <Text style={{ fontSize: 12, color: SLATE[700], marginTop: 4, lineHeight: 18 }}>{note}</Text>
                      </View>
                    ) : null}
                    <View>
                      <Text style={styles.caption}>DROP ADDRESS</Text>
                      <Text style={{ fontSize: 12, color: SLATE[700], marginTop: 4, lineHeight: 18 }}>
                        {formatDeliveryAddressText(order?.deliveryAddress || {}, order.customerAddress || order.customer_address || "") || vm.drop.address}
                      </Text>
                    </View>
                    {items.length ? (
                      <View>
                        <Text style={[styles.caption, { marginBottom: 6 }]}>ITEMS ({items.length})</Text>
                        {items.slice(0, 6).map((it, i) => (
                          <Text key={i} style={{ fontSize: 12, fontWeight: "600", color: SLATE[800] }}>
                            {Number(it.quantity || 1)} × {it.name || "Item"}
                          </Text>
                        ))}
                        {items.length > 6 ? <Text style={{ fontSize: 11, color: SLATE[400] }}>+{items.length - 6} more</Text> : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
          <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 16, gap: 10, borderTopWidth: 1, borderTopColor: SLATE[200], backgroundColor: "#fff" }}>
            <ActionSlider label={isTaxi ? "Slide to accept ride" : "Slide to Accept"} successLabel={isTaxi ? "Ride accepted ✓" : "Accepted ✓"} onConfirm={() => onAccept(order)} />
            <Pressable onPress={onReject} style={{ height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.6, color: SLATE[500] }}>DECLINE</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  box: { borderRadius: 16, borderWidth: 1, borderColor: "rgba(0,0,0,0.05)", backgroundColor: "#fff", padding: 14 },
  caption: { fontSize: 10, fontWeight: "700", letterSpacing: 1.3, color: SLATE[400] },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: "#fff", borderWidth: 1, borderColor: "rgba(0,0,0,0.06)", paddingHorizontal: 10, paddingVertical: 4 },
});
