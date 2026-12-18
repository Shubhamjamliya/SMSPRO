// Web MyBookings (/services/bookings): live bookings first, past ones under their own heading.
import { router } from "expo-router";
import { Calendar, ChevronRight, Clock, LoaderCircle, Star, User } from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import HsBell from "../../components/services/Bell";
import { Spin } from "../../components/services/BookingParts";
import { Bones, H, HsHeader, idOf, LoadError, Media } from "../../components/services/ui";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { Screen, Text, toast } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import useLatest from "../../hooks/useLatest";
import { listen } from "../../lib/hsSocket";
import { isClosed, partnerOf, refOf, shortDate, starsOf, statusOf } from "./booking";
import { toService } from "./catalog";
import { timeText } from "./slots";
import useHsCart from "./useHsCart";

const TABS = [
  ["all", "All Bookings"],
  ["confirmed", "Confirmed", "confirmed,assigned,pending_admin"],
  ["in-progress", "In Progress", "in_progress,journey_started,visited,awaiting_payment,work_done"],
  ["completed", "Completed", "completed"],
  ["cancelled", "Cancelled", "cancelled,rejected,no_vendors"],
];
const LABELS = {
  pending_admin: "Awaiting Admin Review",
  in_progress: "In Progress",
  journey_started: "On The Way",
  visited: "Arrived",
  items_booked: "Booked",
  awaiting_payment: "Request Accepted",
  work_done: "Work Completed",
  no_vendors: "Cancelled",
};
const labelOf = (s) => LABELS[s] || (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : "Unknown");
const GREEN = ["#D8F3EA", "#A6E2CC", "#007a55"];
const AMBER = ["#FDEBD3", "#FBD3A0", "#bb4d00"];
const ROSE = ["#FDDFE5", "#FBB4C1", "#ec003f"];
const TONES = {
  pending_admin: ["#FFE9D9", "#FED2B0", "#f54900"],
  items_booked: GREEN, confirmed: GREEN, completed: GREEN,
  in_progress: AMBER, journey_started: AMBER, visited: AMBER, awaiting_payment: AMBER,
  cancelled: ROSE, rejected: ROSE, no_vendors: ROSE,
};
const toneOf = (s) => TONES[s] || ["#E6E7EA", "#CED0D5", "#4a5565"];

// A consultation whose final bill is out reads "Booked" rather than the visit's own status.
const shownStatus = (b) => {
  const rec = b.consultantRecommendation;
  return !isClosed(b) && rec?.items?.length > 0 && !["declined", "cancelled"].includes(rec.order?.status) ? "items_booked" : statusOf(b);
};

const stock = (id) => `https://images.unsplash.com/photo-${id}?w=150&auto=format&fit=crop&q=80`;
const imageOf = (b) => {
  const item = b.bookedItems?.[0];
  const own = b.serviceId?.iconUrl || b.serviceImage || b.categoryIcon || item?.icon || item?.image || item?.card?.icon || item?.card?.image;
  if (own) return own;
  const t = (b.serviceName || "").toLowerCase();
  if (/massage|spa|wellness|therapy/.test(t)) return stock("1544161515-4ab6ce6db874");
  if (/haircut|salon|hair|barber/.test(t)) return stock("1560066984-138dadb4c035");
  if (/clean|wash|sofa|leak|plumb/.test(t)) return stock("1581578731548-c64695cc6952");
  return stock("1581092921461-eab62e97a780");
};
const amountOf = (b) => `₹${Number(b.finalAmount || b.totalAmount || 0).toLocaleString("en-IN")}`;
const whenOf = (b) => timeText(b.scheduledTime || b.timeSlot?.start) || "N/A";
const open = (b) => router.push(`/services/booking/${idOf(b)}`);

function StatusTag({ status, small }) {
  const [backgroundColor, borderColor, color] = toneOf(status);
  return (
    <View style={[styles.tag, { backgroundColor, borderColor }, small && { paddingHorizontal: 5, paddingVertical: 1 }]}>
      <Text style={{ fontSize: small ? 8 : 10, lineHeight: small ? 11 : 15, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color }}>{labelOf(status)}</Text>
    </View>
  );
}

function LiveCard({ b }) {
  const partner = partnerOf(b);
  const photo = partner?.profilePhoto || partner?.profileImage;
  return (
    <Pressable onPress={() => open(b)} style={styles.card}>
      <View style={[styles.between, { marginBottom: 10 }]}>
        <View style={[styles.row, { gap: 8, flex: 1 }]}>
          <StatusTag status={shownStatus(b)} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 10, fontWeight: "600", color: "#62748e" }}>#{refOf(b)}</Text>
        </View>
        {b.serviceCategory ? <Text style={styles.category}>{b.serviceCategory}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 12, marginBottom: 10 }}>
        <Media src={imageOf(b)} width={64} style={styles.picture} />
        <View style={{ flex: 1, paddingVertical: 2 }}>
          <Text heading numberOfLines={1} style={{ marginBottom: 8, fontSize: 14, lineHeight: 17.5, fontWeight: "500", color: H.text }}>{b.serviceName || "Service Request"}</Text>
          <View style={[styles.row, { gap: 6 }]}>
            <Calendar size={14} color="#90a1b9" />
            <Text style={styles.small}>{shortDate(b.scheduledDate)}</Text>
            <Text style={{ fontSize: 12, color: "#cad5e2" }}>•</Text>
            <Text numberOfLines={1} style={[styles.small, { flexShrink: 1 }]}>{whenOf(b)}</Text>
          </View>
        </View>
      </View>
      <View style={[styles.between, styles.foot]}>
        <View style={[styles.row, { gap: 8, flex: 1 }]}>
          <View style={styles.avatar}>
            {photo ? <Media src={photo} width={32} style={StyleSheet.absoluteFill} /> : partner ? <User size={16} color="#90a1b9" /> : <Spin icon={LoaderCircle} size={16} color="#90a1b9" />}
          </View>
          {partner ? (
            <View style={{ flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: H.text }}>{partner.name}</Text>
              <Text style={{ fontSize: 10, lineHeight: 15, color: "#90a1b9" }}>Partner assigned</Text>
            </View>
          ) : (
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#62748e" }}>Finding partner...</Text>
          )}
        </View>
        <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: H.text }}>{amountOf(b)}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        {shownStatus(b) !== "items_booked" ? (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/services/track/${idOf(b)}`)} style={[styles.action, { backgroundColor: H.brand, borderColor: H.brand }]}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#fff" }}>Track Booking</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => open(b)} style={styles.action}>
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#62748e" }}>View Details</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

function PastCard({ b, busy, onAgain }) {
  const stars = starsOf(b);
  return (
    <Pressable onPress={() => open(b)} style={[styles.card, { flexDirection: "row", gap: 12 }]}>
      <Media src={imageOf(b)} width={64} style={styles.picture} />
      <View style={{ flex: 1, minWidth: 0, justifyContent: "space-between", paddingVertical: 2 }}>
        <View style={{ gap: 4 }}>
          <View style={[styles.row, { gap: 6, flexWrap: "wrap" }]}>
            <Text style={{ fontSize: 10, fontWeight: "500", color: H.muted }}>#{refOf(b)}</Text>
            {b.serviceCategory ? <Text style={styles.pastCategory}>{b.serviceCategory}</Text> : null}
          </View>
          <Text heading numberOfLines={1} style={{ fontSize: 14, lineHeight: 17.5, fontWeight: "500", color: H.text }}>{b.serviceName || "Service Request"}</Text>
          {stars ? (
            <View style={[styles.row, { gap: 4 }]}>
              <Star size={12} color="#fe9a00" fill="#fe9a00" />
              <Text style={{ fontSize: 11, lineHeight: 13, fontWeight: "500", color: H.sub }}>{stars}</Text>
              {b.review ? <Text style={{ fontSize: 11, lineHeight: 13, color: H.muted, opacity: 0.7 }}>(Reviewed)</Text> : null}
            </View>
          ) : null}
        </View>
        <View style={{ marginTop: 8 }}>
          {statusOf(b) === "completed" && !stars ? (
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: H.brand }}>Write a review</Text>
          ) : (
            <Text numberOfLines={1} style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", color: H.sub }}>
              <Text style={{ fontSize: 10, fontWeight: "600", color: H.text }}>{shortDate(b.scheduledDate)}</Text> • {whenOf(b)}
            </Text>
          )}
        </View>
      </View>
      <View style={{ alignItems: "flex-end", justifyContent: "space-between", paddingVertical: 2 }}>
        <StatusTag status={statusOf(b)} small />
        <View style={{ alignItems: "flex-end", gap: 4, marginTop: 8 }}>
          <View style={[styles.row, { gap: 8 }]}>
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: H.text }}>{amountOf(b)}</Text>
            <ChevronRight size={20} color={H.sub} />
          </View>
          <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={onAgain}>
            <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#e7000b", opacity: busy ? 0.5 : 1 }}>Book Again</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const Empty = ({ tab }) => (
  <View style={{ alignItems: "center", paddingVertical: 96, paddingHorizontal: 24 }}>
    <View style={styles.emptyIcon}><Clock size={32} color={H.sub} /></View>
    <Text heading style={{ marginBottom: 8, fontSize: 18, lineHeight: 28, fontWeight: "500", color: H.text }}>No Bookings Found</Text>
    <Text style={{ maxWidth: 320, fontSize: 14, lineHeight: 22.75, textAlign: "center", color: H.sub }}>
      {tab === "all" ? "Looks like you haven't booked any services yet. Explore our services to get started!" : `You don't have any ${tab.replace("-", " ")} bookings at the moment.`}
    </Text>
  </View>
);

export default function ServicesBookingsScreen() {
  const [tab, setTab] = useState("all");
  const [again, setAgain] = useState(null);
  const { location } = useAppLocation();
  const cart = useHsCart();
  const { data, setData, loading, refreshing, error, reload, refresh } = useLoad(async () => {
    const status = TABS.find(([id]) => id === tab)[2];
    const list = (await hs.getBookings({ limit: 100, ...(status ? { status } : {}) }))?.data || [];
    const at = (b) => new Date(b.createdAt || b.scheduledDate).getTime();
    return [...list].sort((a, b) => at(b) - at(a));
  }, [tab], { silent: true });

  // Status changes arrive over the socket in bursts; one quiet refetch covers them.
  const reloadRef = useLatest(reload);
  useEffect(() => {
    let timer;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reloadRef.current(), 2000);
    };
    const stop = listen({ booking_updated: soon, notification: soon });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [reloadRef]);

  // The service is read again so it goes in at today's price; one with options opens its own page.
  const bookAgain = async (b) => {
    const id = idOf(b.serviceId);
    if (!id) return toast.error("This service is no longer available.");
    setAgain(idOf(b));
    try {
      const res = await hs.getServiceDetails(id, location);
      if (!res?.service) throw new Error();
      const service = toService(res.service);
      const choices = res.variants?.length || res.fields?.some((f) => f.showToUser !== false) || service.serviceType !== "package_base" || service.packages?.length || service.serviceGroups?.length;
      if (choices) router.push(`/services/service/${id}`);
      else if (await cart.add(service, { id: idOf(b.categoryId), title: b.categoryId?.title || b.serviceCategory })) {
        toast.success(`${b.serviceName || "Service"} added to cart!`);
        router.push("/services/cart");
      }
    } catch {
      toast.error("Failed to add service to cart.");
    }
    setAgain(null);
    return undefined;
  };

  const live = (data || []).filter((b) => !isClosed(b));
  const past = (data || []).filter(isClosed);
  const rows = [...live, ...(past.length ? [{ heading: true }] : []), ...past];

  return (
    <Screen background="#fff" statusBarStyle="dark" edges={[]}>
      <HsHeader title="My Bookings" size={20} box={40} onBack={() => router.replace("/services")} right={<HsBell />} />
      <View style={styles.tabs}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingVertical: 6 }}>
          {TABS.map(([id, label]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} hitSlop={{ top: 8, bottom: 8 }} onPress={() => { if (tab !== id) { setData(null); setTab(id); } }} style={[styles.tab, tab === id && { backgroundColor: H.brand, borderColor: H.brand }]}>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: tab === id ? "#fff" : H.text }}>{label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {!data ? (
        error && !loading ? <LoadError text="Failed to load bookings. Please try again." onRetry={refresh} /> : <Bones shapes={[["100%", 200, 8], ["100%", 200, 8], ["100%", 200, 8]]} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(b) => (b.heading ? "heading" : idOf(b))}
          renderItem={({ item }) =>
            item.heading ? <Text heading style={{ marginTop: live.length ? 16 : 8, fontSize: 18, lineHeight: 28, fontWeight: "500", color: "#1d293d" }}>Past Bookings</Text>
              : isClosed(item) ? <PastCard b={item} busy={Boolean(again)} onAgain={() => bookAgain(item)} /> : <LiveCard b={item} />
          }
          ListEmptyComponent={<Empty tab={tab} />}
          contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  tabs: { borderBottomWidth: 1, borderBottomColor: H.border, backgroundColor: "#fff" },
  tab: { paddingHorizontal: 12, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  card: { padding: 10, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  tag: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: 4, borderWidth: 1 },
  category: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, backgroundColor: "#fef2f2", fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: "#e7000b" },
  pastCategory: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: "#FFF0E6", fontSize: 8, lineHeight: 12, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", color: H.brand },
  picture: { width: 64, height: 64, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  small: { fontSize: 12, lineHeight: 16, color: H.sub },
  foot: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: H.border },
  avatar: { width: 32, height: 32, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#f1f5f9" },
  action: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: "#e2e8f0" },
  emptyIcon: { width: 80, height: 80, marginBottom: 24, borderRadius: 40, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
});
