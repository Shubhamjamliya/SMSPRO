// Web service-provider Dashboard + BookingAlerts: online switch, today's numbers, the open job
// requests (accept / decline, live over the home-service socket) and recent jobs.
import { useCallback, useMemo, useState } from "react";
import { Alert, Switch, Vibration, View } from "react-native";
import { router } from "expo-router";
import { Bell, BellRing } from "lucide-react-native";
import {
  Card, EmptyState, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Stat, StatusPill, Text, rupees, toast, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import sp from "../../api/serviceProvider";
import { useHsSocket } from "../../lib/hsSocket";
import { formatAddress, idOf, serviceName, slotText } from "./spShared";

function AlertCard({ alert, onDone }) {
  const [busy, run] = useAction();
  const id = String(alert.bookingId);
  const accept = () => run(async () => {
    const res = await sp.acceptBooking(id);
    toast.success(res?.message || "Job accepted.");
    onDone();
    router.push(`/service-provider/bookings/${id}`);
  });
  const decline = () => Alert.alert("Decline this job?", "", [
    { text: "Cancel", style: "cancel" },
    { text: "Decline", style: "destructive", onPress: () => run(async () => { await sp.rejectBooking(id, "Not available"); onDone(); }, { success: "Job declined." }) },
  ]);
  return (
    <Card style={{ borderColor: "#FDBA74", backgroundColor: "#FFF7ED" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ fontWeight: "800", flex: 1 }}>{serviceName(alert)}</Text>
        <Text style={{ fontWeight: "800" }}>{rupees(alert.price)}</Text>
      </View>
      <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 4 }}>{slotText(alert)}</Text>
      <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 2 }} numberOfLines={2}>
        {[formatAddress(alert.address), alert.distance != null ? `${Number(alert.distance).toFixed(1)} km away` : ""].filter(Boolean).join(" · ")}
      </Text>
      {alert.requiredCredits > 0 ? <Text style={{ fontSize: 12, color: "#B45309", marginTop: 4 }}>Accepting uses {alert.requiredCredits} credits</Text> : null}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
        <PrimaryButton title="Decline" variant="outline" tone={SLATE[600]} style={{ flex: 1 }} disabled={busy} onPress={decline} />
        <PrimaryButton title="Accept" style={{ flex: 1 }} loading={busy} onPress={accept} />
      </View>
    </Card>
  );
}

export default function SPDashboardScreen() {
  const { user, setUser } = useAuth();
  const [busy, run] = useAction();
  const [online, setOnline] = useState(null);
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [dash, alerts] = await Promise.all([sp.getDashboard(), sp.getPendingAlerts().catch(() => [])]);
    return { stats: dash.stats || {}, recent: (dash.recentBookings || []).slice(0, 5), alerts };
  });
  const stats = data?.stats || {};
  const isOnline = online ?? Boolean(stats.isOnline ?? user?.isOnline);

  const onRequest = useCallback(() => {
    Vibration.vibrate([0, 400, 200, 400]);
    toast.success("New job request!");
    reload();
  }, [reload]);
  const handlers = useMemo(() => ({ new_booking_request: onRequest, booking_taken: reload, booking_cancelled: reload, booking_updated: reload }), [onRequest, reload]);
  useHsSocket(idOf(user), handlers);

  const toggle = (v) => run(async () => {
    await sp.setOnline(v);
    setOnline(v);
    setUser((u) => (u ? { ...u, isOnline: v } : u));
  }, { success: v ? "You're online." : "You're offline." });

  return (
    <Page
      title={user?.businessName || user?.name || "Service provider"}
      subtitle={stats.currentLevel ? `Level ${stats.currentLevel} · ★ ${stats.rating || 0}` : undefined}
      refreshing={refreshing}
      onRefresh={refresh}
      right={<Bell size={22} color={SLATE[900]} onPress={() => router.push("/service-provider/notifications")} />}
    >
      <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800" }}>{isOnline ? "You're online" : "You're offline"}</Text>
          <Text style={{ fontSize: 12, color: SLATE[500] }}>{isOnline ? "New job requests can reach you." : "Go online to receive job requests."}</Text>
        </View>
        <Switch value={isOnline} disabled={busy} onValueChange={toggle} />
      </Card>
      {loading && !data ? <Loader /> : (
        <>
          {stats.trainingStatus && stats.trainingStatus !== "completed" ? (
            <Card style={{ marginTop: 12, backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }}>
              <Text style={{ fontWeight: "700", color: "#92400E" }}>Training not completed</Text>
              <Text style={{ fontSize: 12, color: "#92400E", marginTop: 2 }}>You may not be able to go online until the admin marks your training complete.</Text>
            </Card>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <Stat label="Today's earnings" value={rupees(stats.todayEarnings)} />
            <Stat label="Total earnings" value={rupees(stats.walletBalance)} />
            <Stat label="Active jobs" value={String(stats.inProgressBookings ?? 0)} />
            <Stat label="Completed" value={String(stats.completedBookings ?? 0)} />
          </View>
          {stats.walletDues > 0 ? (
            <Card style={{ marginTop: 12 }} onPress={() => router.push("/service-provider/settlement")}>
              <Text style={{ fontWeight: "700" }}>Dues to settle: {rupees(stats.walletDues)}</Text>
              <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>Commission on cash jobs. Tap to pay the platform.</Text>
            </Card>
          ) : null}
          <Section title={`Job requests${data.alerts.length ? ` (${data.alerts.length})` : ""}`}>
            {data.alerts.length ? (
              <View style={{ gap: 10 }}>
                {data.alerts.map((a) => <AlertCard key={String(a.requestId || a.bookingId)} alert={a} onDone={reload} />)}
              </View>
            ) : <EmptyState icon={BellRing} title="No new requests" detail={isOnline ? "New jobs near you will show up here." : "Go online to start receiving jobs."} />}
          </Section>
          <Section title="Recent jobs" action={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={() => router.push("/service-provider/bookings")}>See all</Text>}>
            {data.recent.length ? (
              <View style={{ gap: 10 }}>
                {data.recent.map((b) => (
                  <ListRow key={idOf(b)} title={serviceName(b)} subtitle={[b.bookingNumber, slotText(b)].filter(Boolean).join(" · ")} badges={<StatusPill status={b.status} />} onPress={() => router.push(`/service-provider/bookings/${idOf(b)}`)} />
                ))}
              </View>
            ) : <EmptyState title="No jobs yet" />}
          </Section>
        </>
      )}
    </Page>
  );
}
