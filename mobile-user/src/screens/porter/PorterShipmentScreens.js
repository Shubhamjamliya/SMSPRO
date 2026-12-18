// Web porter/user/pages/ShipmentHistory.jsx, ShipmentDetails.jsx and DeliveryInvoice.jsx.
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { ChevronRight, CircleCheck, Download, FileText, Headphones, MapPin, Package, Scale, Share2, Truck } from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatTripStatusLabel, isTripActive, isTripDelivered, partnerFromTrip, porterApi, TRACKING_TIMELINE, trackingStageIndex, tripBucket } from "../../api/porter";
import { useAction, useLoad } from "../../components/kit";
import { sharePdf } from "../../components/orders/invoicePdf";
import { Art, Avatar, BlueCard, Btn, CallButton, creamCard, CreamLabel, CreamPage, Dashes, PageHead, PorterPage, RouteCard, SectionTitle, useBlue } from "../../components/porter/ui";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { Screen, Skeleton, Text } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { usePorter } from "../../context/PorterContext";
import { goTo } from "../../navigation/back";
import { B, fareRows, GREEN, inr, invoiceHtml, invoiceText, isPaid, payLabel, titleCase, tripTotal, when } from "./lib";

export const STATUS_TONE = { delivered: ["#E7F7EC", "#15803D"], cancelled: ["#F1F3F7", "#5F6B85"], active: ["#E8F0FE", "#1257F5"] };
const TABS = [["all", "All"], ["active", "Active"], ["delivered", "Delivered"], ["cancelled", "Cancelled"]];
const parcelLine = (trip) => [Number(trip.parcel?.weightKg) > 0 ? `${trip.parcel.weightKg} kg` : "", trip.parcel?.goodsTypeName].filter(Boolean).join(" · ");

const Tone = ({ bucket, children }) => {
  const [backgroundColor, color] = STATUS_TONE[bucket] || STATUS_TONE.active;
  return (
    <View style={[styles.pill, { backgroundColor }]}>
      <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", color }}>{children}</Text>
    </View>
  );
};

function TripCard({ trip }) {
  const t = useBlue();
  const address = { flex: 1, fontSize: 12.5, lineHeight: 18.75, color: t.text };
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/porter/shipment/${trip.id}`)} style={({ pressed }) => [styles.trip, pressed && { transform: [{ scale: 0.99 }] }]}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: t.soft }]}>
          <Truck size={19} color={t.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ lineHeight: 21, fontWeight: "700", color: t.text }}>{titleCase(trip.vehicle?.name || "Vehicle")}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, color: t.muted }}>{parcelLine(trip) || trip.tripNumber}</Text>
        </View>
        <Tone bucket={tripBucket(trip.status)}>{titleCase(formatTripStatusLabel(trip.status))}</Tone>
      </View>
      <View style={styles.route}>
        <Dashes style={{ position: "absolute", left: 16, top: 22, bottom: 22 }} />
        <View style={styles.stop}>
          <View style={styles.halo}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#16A34A" }} /></View>
          <Text numberOfLines={1} style={address}>{trip.pickup?.address || "—"}</Text>
        </View>
        <View style={styles.stop}>
          <View style={styles.halo0}><MapPin size={12} color="#F6F9FE" fill={t.primary} /></View>
          <Text numberOfLines={1} style={address}>{trip.drop?.address || "—"}</Text>
        </View>
      </View>
      <View style={[styles.between, { marginTop: 12 }]}>
        <Text style={{ fontSize: 11.5, color: t.muted }}>
          {when(trip.createdAt)}
          {trip.tripNumber ? <Text style={{ fontSize: 10.5, color: "#9AA4B8" }}>{"  "}#{String(trip.tripNumber).slice(-8)}</Text> : null}
        </Text>
        <View style={[styles.row, { gap: 4 }]}>
          <Text style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "700", color: t.text }}>{inr(tripTotal(trip))}</Text>
          <ChevronRight size={16} color="#9AA4B8" />
        </View>
      </View>
    </Pressable>
  );
}

const PAGE = 50;

export function PorterShipmentsScreen() {
  const t = useBlue();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState("all");
  const [more, setMore] = useState({ records: [], page: 1, hasNext: null, busy: false });
  const { data, loading, error, reload, refresh, refreshing } = useLoad(async () => {
    const first = await porterApi.listTrips({ page: 1, limit: PAGE });
    setMore({ records: [], page: 1, hasNext: null, busy: false });
    return first;
  }, [], { silent: true });

  // A trip moves on while its details are open, so reload on the way back.
  const openedRef = useRef(false);
  const reloadRef = useRef(reload);
  useFocusEffect(
    useCallback(() => {
      if (openedRef.current) reloadRef.current();
      openedRef.current = true;
    }, []),
  );

  const trips = useMemo(() => [...(data?.records || []), ...more.records], [data, more.records]);
  const hasNext = more.hasNext ?? data?.hasNext;
  const loadMore = async () => {
    if (!hasNext || more.busy || loading) return;
    setMore((m) => ({ ...m, busy: true }));
    try {
      const next = await porterApi.listTrips({ page: more.page + 1, limit: PAGE });
      setMore((m) => ({ records: [...m.records, ...next.records], page: m.page + 1, hasNext: next.hasNext, busy: false }));
    } catch {
      setMore((m) => ({ ...m, busy: false }));
    }
  };

  const counts = { all: data?.total || trips.length, active: 0, delivered: 0, cancelled: 0 };
  trips.forEach((trip) => {
    const b = tripBucket(trip.status);
    if (b !== "all") counts[b] += 1;
  });
  const shown = tab === "all" ? trips : trips.filter((trip) => tripBucket(trip.status) === tab);
  const total = loading ? "Loading…" : counts.all ? `${counts.all} ${counts.all === 1 ? "delivery" : "deliveries"} in total` : "Parcel delivery history";
  const failed = error && !data;

  const header = (
    <View>
      <View style={[styles.band, { top: -16 - insets.top, height: 132 + insets.top, backgroundColor: t.primary }]} />
      <PageHead title="My shipments" subtitle={total} />
      <View style={styles.tabs}>
        {TABS.map(([id, label]) => {
          const on = tab === id;
          return (
            <Pressable key={`${id}${on}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(id)} style={[styles.tab, on && { backgroundColor: t.primary }]}>
              <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, fontWeight: "600", color: on ? "#fff" : t.muted }}>{label}</Text>
              {!loading && counts[id] > 0 ? (
                <View style={[styles.count, on && { backgroundColor: "rgba(255,255,255,0.25)" }]}>
                  <Text style={{ fontSize: 10, lineHeight: 16, fontWeight: "600", color: on ? "#fff" : "#5F6B85" }}>{counts[id]}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <Screen edges={[]} background={t.background} statusBarStyle="light">
      <FlatList
        data={loading ? [] : shown}
        keyExtractor={(trip) => String(trip.id)}
        renderItem={({ item }) => <TripCard trip={item} />}
        ListHeaderComponent={header}
        ItemSeparatorComponent={<View style={{ height: 12 }} />}
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 168, borderRadius: 18, backgroundColor: "#fff" }} />)}</View>
          ) : (
            <BlueCard style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 }}>
              <Art name="parcel" style={{ width: 80, height: 80 }} />
              <Text style={{ marginTop: 12, fontSize: 15, fontWeight: "700", color: t.text }}>{failed ? "Could not load shipments" : tab === "all" ? "No shipments yet" : `No ${tab} shipments`}</Text>
              <Text style={{ marginTop: 4, fontSize: 12.5, textAlign: "center", color: t.muted }}>{failed ? error.message : tab === "all" ? "Your deliveries will show up here." : "Try another tab to see the rest."}</Text>
              {failed || tab === "all" ? <Btn title={failed ? "Retry" : "Book a delivery"} color={t.primary} onPress={failed ? refresh : () => router.push("/porter/book")} style={{ marginTop: 16, minHeight: 42, borderRadius: 21, paddingHorizontal: 20 }} /> : null}
            </BlueCard>
          )
        }
        ListFooterComponent={more.busy ? <ActivityIndicator color={t.primary} style={{ paddingVertical: 16 }} /> : null}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[t.primary]} />}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: NAV_CLEARANCE + insets.bottom }}
      />
    </Screen>
  );
}

// ---------- Details ----------

const InfoTile = ({ icon: Icon, label, value }) => {
  const t = useBlue();
  return (
    <View style={{ flex: 1, borderRadius: 14, backgroundColor: t.background, paddingHorizontal: 12, paddingVertical: 10 }}>
      <Icon size={15} color={t.primary} />
      <Text style={{ marginTop: 6, fontSize: 11, lineHeight: 16.5, color: t.muted }}>{label}</Text>
      <Text numberOfLines={1} style={{ fontSize: 13.5, lineHeight: 20, fontWeight: "600", color: t.text }}>{value || "—"}</Text>
    </View>
  );
};

export function PorterShipmentScreen() {
  const t = useBlue();
  const { id } = useLocalSearchParams();
  const { update } = usePorter();
  const { data: trip, loading, error, refresh, refreshing } = useLoad(() => porterApi.getTrip(id), [id], { silent: true });
  const back = () => goTo("/porter/shipments");
  const muted = { color: t.muted };

  if (!trip) {
    const missing = !error || error.status === 404 || error.status === 400;
    return (
      <PorterPage title="Shipment details" subtitle={loading ? "Loading…" : undefined}>
        {loading ? (
          [150, 120, 96].map((height) => <Skeleton key={height} style={{ height, marginBottom: 12, borderRadius: 18, backgroundColor: "#fff" }} />)
        ) : (
          <BlueCard style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 }}>
            <Art name="parcel" style={{ width: 80, height: 80 }} />
            <Text style={{ marginTop: 12, fontSize: 15, fontWeight: "700", color: t.text }}>{missing ? "Shipment not found" : "Could not load this shipment"}</Text>
            <Text style={[{ marginTop: 4, fontSize: 12.5, textAlign: "center" }, muted]}>{missing ? "It may have been removed, or the link is wrong." : error.message}</Text>
            <Btn title={missing ? "Back to shipments" : "Retry"} color={t.primary} onPress={missing ? back : refresh} style={{ alignSelf: "stretch", marginTop: 20 }} />
          </BlueCard>
        )}
      </PorterPage>
    );
  }

  const bucket = tripBucket(trip.status);
  const active = isTripActive(trip.status);
  const delivered = isTripDelivered(trip.status);
  const searching = ["quoted", "searching"].includes(trip.status);
  const stage = trackingStageIndex(trip.status);
  const progress = delivered ? 1 : searching || stage < 0 ? 0 : (stage + 1) / TRACKING_TIMELINE.length;
  const partner = partnerFromTrip(trip);
  const vehicle = titleCase(trip.vehicle?.name || "Vehicle");
  const total = inr(tripTotal(trip));
  const openLive = () => {
    update({ activeTripId: trip.id });
    const step = searching ? "finding-partner" : /^(assigned|en_route_pickup|at_pickup)$/.test(trip.status) ? "partner-assigned" : "tracking";
    router.push(`/porter/${step}`);
  };

  return (
    <PorterPage
      title="Shipment details"
      subtitle={trip.tripNumber ? `#${trip.tripNumber}` : undefined}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[t.primary]} />}
      right={
        <Pressable accessibilityLabel="Help and support" onPress={() => router.push(`/profile/support?backTo=/porter/shipment/${trip.id}`)} style={styles.glass}>
          <Headphones size={18} color="#fff" />
        </Pressable>
      }
      footer={
        active ? (
          <Btn color={t.primary} title={searching ? "View search" : "Track parcel"} onPress={openLive} />
        ) : delivered ? (
          <Btn outline ink={t.primary} icon={FileText} title="View invoice" onPress={() => router.push(`/porter/invoice/${trip.id}`)} />
        ) : null
      }
    >
      <BlueCard style={{ padding: 16 }}>
        <View style={[styles.row, { alignItems: "flex-start" }]}>
          <View style={[styles.icon, { width: 44, height: 44, backgroundColor: t.soft }]}>
            <Truck size={20} color={t.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, lineHeight: 21, fontWeight: "700", color: t.text }}>{titleCase(formatTripStatusLabel(trip.status))}</Text>
            <Text numberOfLines={1} style={[{ marginTop: 2, fontSize: 12.5, lineHeight: 18.75 }, muted]}>{[vehicle, parcelLine(trip)].filter(Boolean).join(" · ")}</Text>
          </View>
          <Tone bucket={bucket}>{delivered ? "Delivered" : bucket === "cancelled" ? "Cancelled" : "In progress"}</Tone>
        </View>
        {bucket !== "cancelled" ? (
          <View style={{ marginTop: 16 }}>
            <View style={{ height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: t.soft }}>
              <View style={{ height: "100%", borderRadius: 3, width: `${Math.max(progress, 0.04) * 100}%`, backgroundColor: delivered ? "#16A34A" : t.primary }} />
            </View>
            <Text style={[{ marginTop: 6, fontSize: 11.5, lineHeight: 17 }, muted]}>{delivered ? `Delivered ${when(trip.completedAt)}` : searching ? "Looking for a delivery partner" : TRACKING_TIMELINE[Math.max(stage, 0)].label}</Text>
          </View>
        ) : trip.cancelReason ? (
          <Text style={styles.reason}>{trip.cancelReason}</Text>
        ) : null}
        <Text style={[styles.booked, muted]}>Booked {when(trip.createdAt)}</Text>
      </BlueCard>

      <SectionTitle>Route</SectionTitle>
      <RouteCard pickup={trip.pickup?.address} drop={trip.drop?.address} />

      {partner ? (
        <>
          <SectionTitle>Delivery partner</SectionTitle>
          <BlueCard style={[styles.row, { padding: 16 }]}>
            <Avatar partner={partner} color={t.primary} soft={t.soft} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 21.75, fontWeight: "600", color: t.text }}>{partner.name}</Text>
              <Text style={[{ fontSize: 12, lineHeight: 18 }, muted]}>{partner.vehicleNumber}</Text>
            </View>
            <CallButton phone={partner.phone} color={t.primary} />
          </BlueCard>
        </>
      ) : null}

      <SectionTitle>Parcel</SectionTitle>
      <BlueCard style={{ flexDirection: "row", gap: 8, padding: 12 }}>
        <InfoTile icon={Package} label="Goods" value={titleCase(trip.parcel?.goodsTypeName)} />
        <InfoTile icon={Scale} label="Weight" value={`${trip.parcel?.weightKg || 0} kg`} />
        <InfoTile icon={Truck} label="Vehicle" value={vehicle} />
      </BlueCard>

      <SectionTitle>Payment</SectionTitle>
      <BlueCard style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
        <View style={[styles.between, { paddingVertical: 6 }]}>
          <Text style={[{ fontSize: 13 }, muted]}>Delivery fare</Text>
          <Text style={{ fontSize: 13.5, fontWeight: "500", color: t.text }}>{total}</Text>
        </View>
        <View style={{ height: 1, marginVertical: 6, backgroundColor: "#E2E8F0" }} />
        <View style={[styles.between, { paddingVertical: 6 }]}>
          <Text style={{ fontWeight: "600", color: t.text }}>Total</Text>
          <Text style={{ fontSize: 17, lineHeight: 25.5, fontWeight: "700", color: t.text }}>{total}</Text>
        </View>
        <View style={{ marginTop: 8, flexDirection: "row", gap: 6 }}>
          {[[trip.payment?.method || "cash", t.background, t.text], isPaid(trip) ? [trip.payment.status, "#E7F7EC", "#15803D"] : [trip.payment?.status || "pending", "#FFF4E5", "#B54708"]].map(([label, backgroundColor, color], i) => (
            <View key={i} style={[styles.pill, { backgroundColor }]}>
              <Text style={{ fontSize: 11.5, lineHeight: 17, fontWeight: "500", color }}>{titleCase(String(label).replace(/_/g, " "))}</Text>
            </View>
          ))}
        </View>
      </BlueCard>
    </PorterPage>
  );
}

// ---------- Invoice ----------

export function PorterInvoiceScreen() {
  const company = useCompanyName();
  const { id } = useLocalSearchParams();
  const { data: trip, loading, error, refresh } = useLoad(() => porterApi.getTrip(id), [id], { silent: true });
  const [saving, runSave] = useAction();
  const [sharing, runShare] = useAction();
  const dark = { color: "#101828" };
  const grey = { color: "#6a7282" };

  if (!isTripDelivered(trip?.status)) {
    return (
      <CreamPage title="Delivery invoice">
        {loading ? (
          <View style={{ alignItems: "center", gap: 12, paddingVertical: 64 }}>
            <ActivityIndicator color={B} size="large" />
            <Text style={[{ fontSize: 13 }, grey]}>Loading invoice…</Text>
          </View>
        ) : (
          <>
            <Text style={grey}>{trip ? "The invoice is ready once the parcel is delivered." : error?.message || "Invoice not found."}</Text>
            {error ? <Btn outline title="Retry" onPress={refresh} style={{ marginTop: 16 }} /> : null}
            <Btn title="Back to shipments" onPress={() => goTo("/porter/shipments")} style={{ marginTop: 12 }} />
          </>
        )}
      </CreamPage>
    );
  }

  const line = (label, value, strong) => (
    <View key={label} style={[styles.between, { paddingVertical: 6 }]}>
      <Text style={strong ? [{ fontSize: 13, fontWeight: "700" }, dark] : [{ fontSize: 13 }, grey]}>{label}</Text>
      <Text style={[strong ? { fontSize: 16, fontWeight: "800" } : { fontSize: 13, fontWeight: "600" }, dark]}>{value}</Text>
    </View>
  );
  const number = trip.tripNumber || trip.id;
  return (
    <CreamPage title="Delivery invoice" subtitle={number}>
      <View style={styles.done}>
        <CircleCheck size={48} color={GREEN} />
        <Text heading style={[{ marginTop: 8, fontSize: 18, lineHeight: 27, fontWeight: "800" }, dark]}>Delivery completed</Text>
        <Text style={[{ fontSize: 12, lineHeight: 18 }, grey]}>{when(trip.completedAt || trip.createdAt)}</Text>
      </View>

      <CreamLabel>Shipment details</CreamLabel>
      <View style={[creamCard, { marginBottom: 16, padding: 16, gap: 4 }]}>
        {[["Tracking ID", number], ["Vehicle", trip.vehicle?.name], ["Partner", trip.driver?.name]].filter(([, v]) => v).map(([label, value]) => (
          <Text key={label} style={[{ fontSize: 13, lineHeight: 19.5 }, grey]}>{label}: <Text style={[{ fontSize: 13, fontWeight: "700" }, dark]}>{value}</Text></Text>
        ))}
      </View>

      <CreamLabel>Route</CreamLabel>
      <View style={[creamCard, { marginBottom: 16, padding: 16 }]}>
        <Text style={[styles.stopTitle, dark]}>Pickup</Text>
        <Text style={[styles.stopText, grey]}>{trip.pickup?.address}</Text>
        <View style={{ flexDirection: "row", gap: 12, marginVertical: 8 }}>
          <Dashes color="#e5e7eb" style={{ flex: 0, width: 2, alignSelf: "stretch" }} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.stopTitle, dark]}>Drop</Text>
            <Text style={[styles.stopText, grey]}>{trip.drop?.address}</Text>
          </View>
        </View>
      </View>

      <CreamLabel>Payment summary</CreamLabel>
      <View style={[creamCard, { marginBottom: 16, padding: 16 }]}>
        {fareRows(trip).map((r) => line(r.label, inr(r.value)))}
        <View style={{ height: 1, marginVertical: 8, backgroundColor: "#f3f4f6" }} />
        {line("Total paid", inr(tripTotal(trip)), true)}
        <Text style={{ marginTop: 8, fontSize: 11, color: "#99a1af" }}>Paid via {payLabel(trip, company)}</Text>
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Btn outline icon={Download} title="Download PDF" busy={saving} onPress={() => runSave(() => sharePdf(invoiceHtml(trip, company), `porter-invoice-${number}.pdf`), { errorFallback: "Could not download invoice" })} style={{ flex: 1 }} />
        <Btn outline icon={Share2} title="Share" busy={sharing} onPress={() => runShare(() => Share.share({ message: invoiceText(trip, company) }), { errorFallback: "Could not share invoice" })} style={{ flex: 1 }} />
      </View>
      <Btn title="Book another parcel" onPress={() => goTo("/porter")} style={{ marginTop: 12 }} />
    </CreamPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  band: { position: "absolute", left: -16, right: -16, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  glass: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  tabs: { marginTop: 20, marginBottom: 16, flexDirection: "row", gap: 4, borderRadius: 24, backgroundColor: "#fff", padding: 4, boxShadow: "0px 6px 24px rgba(20,45,100,0.07)" },
  tab: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 4 },
  count: { minWidth: 18, alignItems: "center", borderRadius: 999, backgroundColor: "#EEF2F8", paddingHorizontal: 4 },
  trip: { borderRadius: 18, backgroundColor: "#fff", padding: 14, boxShadow: "0px 6px 24px rgba(20,45,100,0.07)" },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  route: { marginTop: 12, gap: 10, borderRadius: 14, backgroundColor: "#F6F9FE", paddingHorizontal: 9, paddingVertical: 10 },
  stop: { flexDirection: "row", alignItems: "center", gap: 7 },
  halo: { width: 16, height: 16, borderRadius: 8, backgroundColor: "#DDF4E3", alignItems: "center", justifyContent: "center" },
  halo0: { width: 16, height: 16, alignItems: "center", justifyContent: "center" },
  reason: { marginTop: 12, borderRadius: 14, overflow: "hidden", backgroundColor: "#FDECEC", paddingHorizontal: 12, paddingVertical: 8, fontSize: 12.5, lineHeight: 18.75, color: "#B42318" },
  booked: { marginTop: 12, borderTopWidth: 1, borderTopColor: "#EEF1F5", paddingTop: 10, fontSize: 11.5, lineHeight: 17 },
  done: { alignItems: "center", marginBottom: 16, borderRadius: 24, backgroundColor: "#fff", padding: 24, boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  stopTitle: { fontSize: 12, lineHeight: 18, fontWeight: "700" },
  stopText: { fontSize: 12, lineHeight: 18 },
});
