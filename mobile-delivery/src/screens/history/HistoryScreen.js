// Port of Frontend/src/modules/DeliveryV2/pages/HistoryV2.jsx: daily / weekly / monthly trips
// (delivery orders + taxi rides + porter trips), module and status filters, COD / earnings
// summary, and the bonus (incentive) drawer.
import { router, useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { ArrowLeft, Check, ChevronDown, Clock, Gift, Search } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getTripHistory } from "../../api/delivery";
import { porterPartnerApi, taxiPartnerApi } from "../../api/partners";
import { SLATE, Sheet, Text, useLoad } from "../../components/kit";
import { getTransactions } from "../../components/pocket";
import { useAuth } from "../../context/AuthContext";
import { getFeedEarnings } from "../../lib/delivery/feedRequestFormatters";
import { getAuthorizedServicesFromUser, getModuleShortLabel, normalizeDriverModuleKey } from "../../lib/driverModules";
import { colors } from "../../theme/tokens";

const GREEN = "#10B981";
const TRIP_TYPES = ["ALL TRIPS", "Completed", "Cancelled", "Pending"];
const MODULE_BADGES = {
  food: { bg: "#FFF7ED", fg: colors.primary },
  "quick-commerce": { bg: "#EFF6FF", fg: "#2563EB" },
  quick: { bg: "#EFF6FF", fg: "#2563EB" },
  porter: { bg: "#ECFDF5", fg: "#047857" },
  parcel: { bg: "#F0FDFA", fg: "#0F766E" },
  taxi: { bg: "#FFF7ED", fg: colors.primary },
};

const tripModule = (t = {}) => normalizeDriverModuleKey(t.module || t.moduleKey || t.orderType || t.serviceType || "") || "food";
const statusLabel = (status) => {
  const s = String(status || "").toLowerCase();
  if (s === "completed") return "Completed";
  if (s.startsWith("cancelled")) return "Cancelled";
  return "Pending";
};
const timeOf = (when) => (when ? new Date(when).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "--:--");
const isCashMethod = (m) => ["cash", "cod"].includes(String(m || "").toLowerCase());

function mapTaxiRide(ride) {
  const total = Number(ride.fare?.total ?? ride.fareEstimateTotal ?? 0);
  const earning = getFeedEarnings({ fare: ride.fare, fareBreakdown: ride.fareBreakdown, fareEstimateTotal: ride.fareEstimateTotal, total });
  const method = ride.payment?.method || "cash";
  const when = ride.completedAt || ride.reachedDropAt || ride.updatedAt || ride.createdAt;
  const status = statusLabel(ride.status);
  return {
    orderId: ride.rideNumber || ride.id,
    module: "taxi",
    status,
    restaurant: "Taxi ride",
    items: [{ name: `${ride.pickup?.address || "Pickup"} → ${ride.drop?.address || "Drop"}`, quantity: 1 }],
    paymentMethod: isCashMethod(method) ? "cash" : method,
    deliveryEarning: earning,
    orderTotal: total,
    codCollectedAmount: isCashMethod(method) && status === "Completed" ? total : 0,
    time: timeOf(when),
    fareBreakdown: ride.fareBreakdown || ride.fare || null,
    paymentStatus: ride.payment?.status || "",
    _sortAt: when ? new Date(when).getTime() : 0,
  };
}

function mapPorterTrip(trip) {
  const total = Number(trip.fare?.total ?? trip.fareEstimateTotal ?? 0);
  const earning = getFeedEarnings({ fare: trip.fare, fareBreakdown: trip.fare, fareEstimateTotal: trip.fareEstimateTotal, total });
  const method = trip.payment?.method || "cash";
  const when = trip.completedAt || trip.updatedAt || trip.createdAt;
  const status = statusLabel(trip.status);
  return {
    orderId: trip.tripNumber || trip.id,
    module: "porter",
    status,
    restaurant: `${trip.vehicle?.name || "Porter"} parcel`,
    items: [{ name: `${trip.pickup?.address || "Pickup"} → ${trip.drop?.address || "Drop"}`, quantity: 1 }],
    paymentMethod: isCashMethod(method) ? "cash" : method,
    deliveryEarning: earning,
    orderTotal: total,
    codCollectedAmount: isCashMethod(method) && status === "Completed" ? total : 0,
    time: timeOf(when),
    paymentStatus: trip.payment?.status || "",
    _sortAt: when ? new Date(when).getTime() : 0,
  };
}

const itemsText = (trip) => {
  const items = trip.items || trip.orderItems || [];
  if (!items.length) return "Standard Delivery";
  const first = items[0];
  return `${first.quantity || first.qty || 1}x ${first.name || first.itemName || "Item"}${items.length > 1 ? ` +${items.length - 1} more` : ""}`;
};

const dateLabel = (date) => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day = date.toLocaleDateString("en-US", { day: "numeric", month: "short" });
  if (date.toDateString() === today.toDateString()) return `Today: ${day}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday: ${day}`;
  return day;
};

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function HistoryScreen() {
  const { user } = useAuth();
  // Light status-bar icons over the black header while this tab is focused.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle("light");
      return () => setStatusBarStyle("dark");
    }, []),
  );
  const modules = getAuthorizedServicesFromUser(user);
  const [tab, setTab] = useState("daily");
  const [date, setDate] = useState(() => new Date());
  const [tripType, setTripType] = useState("ALL TRIPS");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [picker, setPicker] = useState(null);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [bonuses, setBonuses] = useState([]);
  const [bonusLoading, setBonusLoading] = useState(false);

  const recentDates = useMemo(() => [...Array(30)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return d;
  }), []);

  const { data: trips, loading, refreshing, refresh } = useLoad(async () => {
    const day = ymd(date);
    const dayStart = new Date(`${day}T00:00:00`).getTime();
    const dayEnd = new Date(`${day}T23:59:59`).getTime();
    const nonDelivery = ["taxi", "porter", "parcel"].includes(moduleFilter);
    const wantFood = moduleFilter === "all" || !nonDelivery;
    const wantTaxi = moduleFilter === "all" || moduleFilter === "taxi";
    const wantPorter = moduleFilter === "all" || moduleFilter === "porter" || moduleFilter === "parcel";
    const [food, rides, porter] = await Promise.all([
      wantFood
        ? getTripHistory({
            period: tab,
            date: day,
            status: tripType !== "ALL TRIPS" ? tripType : undefined,
            module: moduleFilter !== "all" && !nonDelivery ? moduleFilter : undefined,
            limit: 1000,
          }).catch(() => null)
        : null,
      wantTaxi ? taxiPartnerApi.listRides({ limit: 100 }).catch(() => []) : [],
      wantPorter ? porterPartnerApi.listTrips({ limit: 100 }).catch(() => []) : [],
    ]);
    const keep = (t) => {
      if (tab === "daily" && t._sortAt && !(t._sortAt >= dayStart && t._sortAt <= dayEnd)) return false;
      return tripType === "ALL TRIPS" || String(t.status).toLowerCase() === tripType.toLowerCase();
    };
    return [
      ...(food?.trips || []),
      ...(Array.isArray(rides) ? rides : []).map(mapTaxiRide).filter(keep),
      ...(Array.isArray(porter) ? porter : []).map(mapPorterTrip).filter(keep),
    ].sort((a, b) => (b._sortAt || 0) - (a._sortAt || 0));
  }, [tab, date.toDateString(), tripType, moduleFilter], { initial: [] });

  const list = trips || [];
  const metrics = useMemo(
    () =>
      list.reduce(
        (acc, t) => {
          if (t.status !== "Completed") return acc;
          acc.earnings += getFeedEarnings(t);
          if (isCashMethod(t.paymentMethod)) acc.cod += Number(t.codCollectedAmount || t.orderTotal || 0);
          return acc;
        },
        { earnings: 0, cod: 0 },
      ),
    [list],
  );

  useEffect(() => {
    if (!bonusOpen) return;
    setBonusLoading(true);
    getTransactions("bonus", 50)
      .then(setBonuses)
      .catch(() => setBonuses([]))
      .finally(() => setBonusLoading(false));
  }, [bonusOpen]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#121212" }} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/feed"))} style={styles.headerBtn} accessibilityLabel="Back">
          <ArrowLeft size={20} color="#fff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: "900", color: "#fff", letterSpacing: -0.5 }}>TRIP HISTORY</Text>
          <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[500], letterSpacing: 1.5 }}>YOUR DELIVERY MILESTONES</Text>
        </View>
        <Pressable onPress={() => setBonusOpen(true)} style={[styles.headerBtn, { borderRadius: 12, backgroundColor: "rgba(16,185,129,0.1)", borderColor: "rgba(16,185,129,0.2)" }]} accessibilityLabel="Bonuses">
          <Gift size={20} color={GREEN} />
        </Pressable>
      </View>

      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <View style={styles.tabs}>
          {["daily", "weekly", "monthly"].map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={{ paddingVertical: 14 }}>
              <Text style={{ fontSize: 16, fontWeight: "500", color: tab === t ? GREEN : SLATE[400], textTransform: "capitalize" }}>{t}</Text>
              {tab === t ? <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 2, backgroundColor: GREEN }} /> : null}
            </Pressable>
          ))}
        </View>

        <View style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 12 }}>
          {modules.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {["all", ...modules].map((m) => {
                const on = moduleFilter === m;
                return (
                  <Pressable key={m} onPress={() => setModuleFilter(m)} style={[styles.filter, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                    <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 1, color: on ? "#fff" : SLATE[500] }}>{m === "all" ? "ALL" : getModuleShortLabel(m).toUpperCase()}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable onPress={() => setPicker("date")} style={[styles.select, { flex: 1 }]}>
              <Text style={{ fontSize: 14, fontWeight: "500" }}>{dateLabel(date)}</Text>
              <ChevronDown size={16} color={SLATE[400]} />
            </Pressable>
            <Pressable onPress={() => setPicker("type")} style={[styles.select, { width: 140 }]}>
              <Text style={{ fontSize: 14, fontWeight: "500" }}>{tripType}</Text>
              <ChevronDown size={16} color={SLATE[400]} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 16 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[GREEN]} />}>
          <View style={styles.summary}>
            <View>
              <Text style={styles.summaryLabel}>COD Collected</Text>
              <Text style={styles.summaryValue}>₹{metrics.cod.toFixed(2)}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.summaryLabel}>Earnings</Text>
              <Text style={styles.summaryValue}>₹{metrics.earnings.toFixed(2)}</Text>
            </View>
          </View>

          {loading && !list.length ? (
            <View style={{ alignItems: "center", paddingVertical: 60, gap: 10 }}>
              <ActivityIndicator size="large" color={GREEN} />
              <Text style={{ fontSize: 12, color: SLATE[400] }}>Fetching trips...</Text>
            </View>
          ) : !list.length ? (
            <View style={{ alignItems: "center", paddingVertical: 60 }}>
              <Clock size={48} color={SLATE[100]} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginTop: 14 }}>NO TRIPS RECORDED</Text>
            </View>
          ) : (
            list.map((trip, idx) => {
              const s = String(trip.status || "").toLowerCase();
              const completed = s === "completed";
              const cod = isCashMethod(trip.paymentMethod);
              const payout = getFeedEarnings(trip);
              const collection = cod ? Number(trip.codCollectedAmount || trip.orderTotal || 0) : Number(trip.orderTotal || trip.totalAmount || 0);
              const mod = tripModule(trip);
              const badge = MODULE_BADGES[mod] || { bg: SLATE[50], fg: SLATE[600] };
              const returnPickup = String(trip.tripType || "").trim() === "return_pickup" || String(trip.documentType || "").trim() === "seller_return";
              return (
                <View key={`${trip.orderId || "t"}-${idx}`} style={styles.trip}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: "700" }}>{trip.orderId || "ORDER-ID"}</Text>
                      <Text style={{ fontSize: 14, color: SLATE[500], marginTop: 2 }} numberOfLines={1}>
                        {trip.restaurant || trip.restaurantName || trip.pickupPoints?.[0]?.name || trip.items?.[0]?.sourceName || "Store"}
                      </Text>
                      <Text style={{ fontSize: 12, color: SLATE[400], marginTop: 2 }} numberOfLines={1}>{itemsText(trip)}</Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: completed ? GREEN : "#EF4444" }}>{trip.status || "Status"}</Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 12 }}>
                    <Text style={[styles.badge, { backgroundColor: badge.bg, color: badge.fg }]}>{getModuleShortLabel(mod).toUpperCase()}</Text>
                    {returnPickup ? <Text style={[styles.badge, { backgroundColor: "#FFFBEB", color: "#B45309" }]}>Return Pickup</Text> : null}
                    <Text style={[styles.badge, cod ? { backgroundColor: "#FEF2F2", color: "#DC2626" } : { backgroundColor: "#F0FDF4", color: GREEN }]}>{cod ? "COD" : "Online"}</Text>
                    {trip.paymentStatus ? <Text style={[styles.badge, { backgroundColor: SLATE[50], color: SLATE[600], textTransform: "capitalize" }]}>{trip.paymentStatus}</Text> : null}
                  </View>
                  <View style={{ flexDirection: "row", paddingTop: 14, borderTopWidth: 1, borderTopColor: SLATE[50] }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.metaLabel}>Time</Text>
                      <Text style={styles.metaValue}>{trip.time || "--:--"}</Text>
                    </View>
                    <View style={{ flex: 1, alignItems: "center" }}>
                      <Text style={styles.metaLabel}>{cod ? "COD" : "Paid"}</Text>
                      <Text style={styles.metaValue}>₹{collection.toFixed(2)}</Text>
                    </View>
                    <View style={{ flex: 1, alignItems: "flex-end" }}>
                      <Text style={styles.metaLabel}>Earning</Text>
                      <Text style={styles.metaValue}>₹{payout.toFixed(2)}</Text>
                    </View>
                  </View>
                  {trip.fareBreakdown && mod === "taxi" ? (
                    <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: SLATE[50], gap: 4 }}>
                      {[
                        ["Base", trip.fareBreakdown.base],
                        ["Distance", trip.fareBreakdown.distance],
                        ["Time", trip.fareBreakdown.time],
                        ["Waiting", trip.fareBreakdown.waiting],
                        ["Platform fee", trip.fareBreakdown.platformFee],
                      ]
                        .filter(([, v]) => v != null && Number(v) !== 0)
                        .map(([label, value]) => (
                          <View key={label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                            <Text style={{ fontSize: 12, color: SLATE[600] }}>{label}</Text>
                            <Text style={{ fontSize: 12, fontWeight: "600" }}>₹{Number(value).toFixed(0)}</Text>
                          </View>
                        ))}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      <Modal visible={Boolean(picker)} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setPicker(null)}>
          <View style={styles.picker}>
            <ScrollView style={{ maxHeight: 380 }}>
              {(picker === "date" ? recentDates : TRIP_TYPES).map((item) => {
                const label = picker === "date" ? dateLabel(item) : item;
                const on = picker === "date" ? item.toDateString() === date.toDateString() : item === tripType;
                return (
                  <Pressable
                    key={label}
                    onPress={() => {
                      if (picker === "date") setDate(item);
                      else setTripType(item);
                      setPicker(null);
                    }}
                    style={[{ padding: 16, borderRadius: 12, flexDirection: "row", alignItems: "center" }, on && { backgroundColor: "#F0FDF4" }]}
                  >
                    <Text style={{ flex: 1, fontSize: 14, fontWeight: on ? "700" : "500", color: on ? GREEN : SLATE[700] }}>{label}</Text>
                    {on ? <Check size={16} color={GREEN} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      <Sheet
        visible={bonusOpen}
        onClose={() => setBonusOpen(false)}
        title="Incentive Records"
        footer={
          <Pressable onPress={() => setBonusOpen(false)} style={{ backgroundColor: "#000", borderRadius: 16, paddingVertical: 18, alignItems: "center" }}>
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>Okay, Got it</Text>
          </Pressable>
        }
      >
        <Text style={{ fontSize: 12, color: SLATE[400], marginBottom: 16 }}>Extra bonuses credited by team</Text>
        {bonusLoading ? (
          <ActivityIndicator size="large" color={GREEN} style={{ marginVertical: 48 }} />
        ) : bonuses.length ? (
          bonuses.map((tx, i) => (
            <View key={tx._id || i} style={{ backgroundColor: SLATE[50], borderRadius: 16, padding: 18, borderWidth: 1, borderColor: SLATE[100], flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: "700" }}>₹{Number(tx.amount || 0).toFixed(2)}</Text>
                <Text style={{ fontSize: 14, color: SLATE[600] }} numberOfLines={1}>{tx.description || "Bonus Payout"}</Text>
                <Text style={{ fontSize: 10, color: SLATE[400], marginTop: 4 }}>{new Date(tx.createdAt || tx.date).toLocaleDateString("en-IN")}</Text>
              </View>
              <Text style={[styles.badge, { backgroundColor: "#DCFCE7", color: GREEN }]}>DELIVERED</Text>
            </View>
          ))
        ) : (
          <View style={{ alignItems: "center", paddingVertical: 48 }}>
            <Search size={48} color={SLATE[100]} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[400], marginTop: 14 }}>Nothing to show</Text>
          </View>
        )}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: "#121212", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.1)" },
  headerBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", gap: 32, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  filter: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff" },
  select: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#f8f9fa", borderWidth: 1, borderColor: SLATE[100], borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  summary: { backgroundColor: "#E9F9F4", borderRadius: 16, padding: 22, borderWidth: 1, borderColor: "#D1F2E8", flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  summaryLabel: { fontSize: 11, fontWeight: "700", color: GREEN, marginBottom: 4 },
  summaryValue: { fontSize: 20, fontWeight: "700" },
  trip: { backgroundColor: "#fff", borderRadius: 16, padding: 18, borderWidth: 1, borderColor: SLATE[100], boxShadow: "0px 1px 2px rgba(15,23,42,0.05)" },
  badge: { fontSize: 10, fontWeight: "700", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: "hidden" },
  metaLabel: { fontSize: 11, fontWeight: "500", color: SLATE[400], marginBottom: 4 },
  metaValue: { fontSize: 14, fontWeight: "700" },
  pickerBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)", justifyContent: "center", padding: 16 },
  picker: { backgroundColor: "#fff", borderRadius: 16, padding: 8, borderWidth: 1, borderColor: SLATE[100] },
});
