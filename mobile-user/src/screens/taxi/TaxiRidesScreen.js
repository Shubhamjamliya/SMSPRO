// Port of Frontend/src/modules/taxi/user/pages/Rides.jsx.
import { Car, ChevronDown, ChevronUp, Clock3, MapPin } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import taxi, { isActiveRide, rideTotal } from "../../api/taxi";
import { useLoad } from "../../components/kit";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { TaxiPage } from "../../components/taxi/ui";
import { Text } from "../../components/ui";
import { shadow } from "../../theme/tokens";
import { discountOf, EM, fareRows, G, inr, ORANGE } from "./lib";

const words = (v) => String(v || "—").replaceAll("_", " ");

function RideCard({ ride }) {
  const [open, setOpen] = useState(false);
  const total = rideTotal(ride);
  const discount = discountOf(ride);
  const code = ride.coupon?.code || ride.fareBreakdown?.couponCode;
  const rows = [...fareRows(ride), ...(discount > 0 ? [[code ? `Offer · ${code}` : "Offer", -discount]] : []), ["Total", total]];
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ lineHeight: 20, fontWeight: "800", color: G[900] }}>{ride.rideNumber || ride.id}</Text>
          <Text style={{ marginTop: 4, fontSize: 12, textTransform: "capitalize", color: G[500] }}>{words(ride.status)}</Text>
        </View>
        <Text style={{ fontWeight: "700", color: ORANGE }}>{inr(total)}</Text>
      </View>
      <View style={{ marginTop: 12, gap: 4 }}>
        {[
          [Clock3, G[400], ride.pickup?.address || "Pickup"],
          [MapPin, ORANGE, ride.drop?.address || "Drop"],
        ].map(([Icon, color, text], i) => (
          <View key={i} style={{ flexDirection: "row", gap: 8 }}>
            <Icon size={14} color={color} style={{ marginTop: 1 }} />
            <Text numberOfLines={2} style={{ flex: 1, fontSize: 12, lineHeight: 16, color: G[600] }}>{text}</Text>
          </View>
        ))}
      </View>
      {ride.payment ? <Text style={styles.payment}>{words(ride.payment.method)} · {words(ride.payment.status)}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.details}>
        <Text style={{ fontSize: 11, fontWeight: "700", color: G[600] }}>Fare details</Text>
        {open ? <ChevronUp size={14} color={G[600]} /> : <ChevronDown size={14} color={G[600]} />}
      </Pressable>
      {open ? (
        <View style={styles.breakdown}>
          {rows.map(([label, value]) => (
            <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ fontSize: 12, color: value < 0 ? EM[700] : G[600] }}>{label}</Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: G[900] }}>{value < 0 ? `−${inr(-value)}` : inr(value)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function TaxiRidesScreen() {
  const [tab, setTab] = useState("active");
  const { data, loading } = useLoad(() => taxi.listRides({ limit: 50 }));
  const active = tab === "active";
  const rides = (data || []).filter((r) => isActiveRide(r) === active);
  const Icon = active ? Car : MapPin;
  return (
    <TaxiPage
      title="Rides"
      subtitle="Active & history"
      backTo="/taxi"
      nav
      gap={12}
      refreshControl={<ScreenRefreshControl />}
      header={
        <View style={styles.tabs}>
          {["active", "history"].map((id) => (
            <Pressable key={`${id}${tab === id}`} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={[styles.tab, tab === id && styles.tabOn]}>
              <Text style={[styles.tabText, tab === id && { color: ORANGE }]}>{id}</Text>
            </Pressable>
          ))}
        </View>
      }
    >
      {loading ? (
        <Text style={{ marginTop: 8, textAlign: "center", color: G[500] }}>Loading rides…</Text>
      ) : rides.length ? (
        rides.map((r) => <RideCard key={r.id} ride={r} />)
      ) : (
        <View style={[styles.card, { marginTop: 8, alignItems: "center", paddingVertical: 40, paddingHorizontal: 20 }]}>
          <View style={styles.emptyIcon}>
            <Icon size={24} color={ORANGE} />
          </View>
          <Text heading style={{ marginTop: 16, fontSize: 16, fontWeight: "800", color: G[900] }}>{active ? "No active ride" : "No ride history yet"}</Text>
          <Text style={{ marginTop: 4, lineHeight: 20, textAlign: "center", color: G[500] }}>
            {active ? "When you book a taxi, live trip details will appear here." : "Completed trips will be listed here."}
          </Text>
        </View>
      )}
    </TaxiPage>
  );
}

export default withScreenRefresh(TaxiRidesScreen);

const styles = StyleSheet.create({
  tabs: { marginTop: 12, flexDirection: "row", gap: 4, borderRadius: 14, backgroundColor: G[100], padding: 4 },
  tab: { flex: 1, alignItems: "center", borderRadius: 10, paddingVertical: 8 },
  tabOn: { backgroundColor: "#fff", ...shadow.sm },
  tabText: { fontSize: 11, lineHeight: 16, fontWeight: "700", letterSpacing: 0.28, textTransform: "uppercase", color: G[500] },
  card: { borderRadius: 24, borderWidth: 1, borderColor: G[100], backgroundColor: "#fff", padding: 16, ...shadow.sm },
  payment: { marginTop: 8, fontSize: 11, fontWeight: "600", letterSpacing: 0.28, textTransform: "uppercase", color: G[500] },
  details: { marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 14, backgroundColor: G[50], paddingVertical: 8 },
  breakdown: { marginTop: 8, gap: 4, borderRadius: 14, backgroundColor: G[50], paddingHorizontal: 12, paddingVertical: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,106,0,0.1)" },
});
