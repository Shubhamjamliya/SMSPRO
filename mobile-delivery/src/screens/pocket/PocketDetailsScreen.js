// Port of Frontend/src/modules/DeliveryV2/pages/pocket/PocketDetailsV2.jsx: total payout summary
// and every trip with its earning, bonus and payment method.
import { Package, Receipt, TrendingUp } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { getPocketDetails } from "../../api/delivery";
import { Page, SLATE, Text, rupees, useLoad } from "../../components/kit";
import { colors } from "../../theme/tokens";

export default function PocketDetailsScreen() {
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const p = (await getPocketDetails({ limit: 2000 })) || {};
    const trips = p.trips || p.orders || [];
    const payments = p.transactions?.payment || [];
    const bonuses = p.transactions?.bonus || [];
    const s = p.summary || {};
    const earnSum = payments.reduce((sum, x) => sum + (x.amount || 0), 0);
    const bonusSum = bonuses.reduce((sum, x) => sum + (x.amount || 0), 0);
    const totalEarning = Number(s.totalEarning) || earnSum;
    const totalBonus = Number(s.totalBonus) || bonusSum;
    return {
      trips: Array.isArray(trips) ? trips : [],
      payments,
      bonuses,
      summary: { totalEarning, totalBonus, grandTotal: Number(s.grandTotal) || totalEarning + totalBonus },
    };
  }, [], { initial: { trips: [], payments: [], bonuses: [], summary: { totalEarning: 0, totalBonus: 0, grandTotal: 0 } } });
  const { trips, payments, bonuses, summary } = data;

  const earningOf = (id, order) => {
    const p = payments.find((x) => (x.orderId || x.metadata?.orderId) === id);
    return p ? p.amount || 0 : order?.deliveryEarning || order?.earningAmount || order?.amount || 0;
  };
  const bonusOf = (id) => bonuses.find((x) => (x.orderId || x.metadata?.orderId) === id)?.amount || 0;

  return (
    <Page
      title="Pocket Details"
      subtitle="Trips & Earnings History"
      backTo="/pocket"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#DBEAFE", alignItems: "center", justifyContent: "center" }}>
          <Receipt size={20} color="#2563EB" />
        </View>
      }
    >
      <View style={{ backgroundColor: "#000", borderRadius: 24, padding: 24, marginBottom: 24, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <View>
            <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 2 }}>TOTAL PAYOUT</Text>
            <Text style={{ fontSize: 34, fontWeight: "900", color: "#fff", letterSpacing: -1 }}>{rupees(summary.grandTotal)}</Text>
          </View>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" }}>
            <TrendingUp size={24} color={colors.primary} />
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 14 }}>
          <View style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 16, padding: 14 }}>
            <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>TRIP EARNINGS</Text>
            <Text style={{ fontSize: 18, fontWeight: "900", color: "#fff" }}>{rupees(summary.totalEarning)}</Text>
          </View>
          <View style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 16, padding: 14 }}>
            <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>WEEKLY BONUS</Text>
            <Text style={{ fontSize: 18, fontWeight: "900", color: "#22C55E" }}>+{rupees(summary.totalBonus)}</Text>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <Text style={{ fontSize: 12, fontWeight: "900", letterSpacing: 1.5 }}>TRIPS HISTORY</Text>
        <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[600], backgroundColor: SLATE[200], borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, overflow: "hidden" }}>{trips.length} Orders</Text>
      </View>

      {loading && !trips.length ? (
        <View style={{ alignItems: "center", paddingVertical: 60 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginTop: 14 }}>SYNCING HISTORY...</Text>
        </View>
      ) : !trips.length ? (
        <View style={{ paddingVertical: 60, alignItems: "center", backgroundColor: "#fff", borderRadius: 28, borderWidth: 2, borderStyle: "dashed", borderColor: SLATE[100] }}>
          <Package size={32} color={SLATE[200]} />
          <Text style={{ fontSize: 18, fontWeight: "900", marginTop: 14 }}>NO TRIPS FOUND</Text>
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], marginTop: 4 }}>START DELIVERING TO SEE HISTORY</Text>
        </View>
      ) : (
        trips.map((order, i) => {
          const id = String(order.orderId || order._id || order.id || i);
          const earning = earningOf(id, order);
          const bonus = bonusOf(id);
          const cod = String(order.paymentMethod || "").toLowerCase() === "cod";
          const date = new Date(order.deliveredAt || order.createdAt);
          return (
            <View key={id} style={{ backgroundColor: "#fff", padding: 18, borderRadius: 24, borderWidth: 1, borderColor: SLATE[100], marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: SLATE[50], borderWidth: 1, borderColor: SLATE[100], alignItems: "center", justifyContent: "center" }}>
                <Package size={24} color={SLATE[900]} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontWeight: "900" }}>
                  #{id.slice(-6)}
                  <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400] }}>  • {Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }).toUpperCase()}</Text>
                </Text>
                <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[500], marginTop: 2 }} numberOfLines={1}>
                  {String(order.restaurantName || order.restaurantId?.name || "Restaurant").toUpperCase()}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 16, fontWeight: "900" }}>{rupees(earning + bonus)}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                  {bonus > 0 ? <Text style={{ fontSize: 9, fontWeight: "700", color: "#22C55E" }}>+{rupees(bonus)} BP</Text> : null}
                  <Text style={{ fontSize: 9, fontWeight: "700", borderRadius: 6, borderWidth: 1, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden", color: cod ? "#D97706" : "#16A34A", backgroundColor: cod ? "#FFFBEB" : "#F0FDF4", borderColor: cod ? "#FEF3C7" : "#DCFCE7" }}>
                    {String(order.paymentMethod || "Online").toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>
          );
        })
      )}
    </Page>
  );
}
