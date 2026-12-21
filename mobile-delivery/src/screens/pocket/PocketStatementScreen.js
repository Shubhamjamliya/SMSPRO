// Port of Frontend/src/modules/DeliveryV2/pages/pocket/PocketStatementV2.jsx: completed trips and
// bonuses for the selected week, with a summary.
import { CheckCircle, Clock } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { getTripHistory } from "../../api/delivery";
import { Page, SLATE, Text, useLoad } from "../../components/kit";
import { POCKET_BG, WeekSelector, getTransactions, txDate, weekRangeOf } from "../../components/pocket";
import { colors } from "../../theme/tokens";

const DOTS = ["#22C55E", "#EF4444", "#3B82F6"];
const tripEarning = (t) => t.deliveryEarning || t.deliveryPayout || t.payout || t.estimatedEarnings?.totalEarning || 0;
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function PocketStatementScreen() {
  const [range, setRange] = useState(() => weekRangeOf());
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [trips, bonuses] = await Promise.all([
      getTripHistory({ period: "weekly", date: isoDay(range.start), status: "Completed", limit: 1000 }),
      getTransactions("bonus", 1000).catch(() => []),
    ]);
    return { trips: trips?.trips || [], bonuses };
  }, [range.start.getTime()], { initial: { trips: [], bonuses: [] } });
  const trips = data?.trips || [];
  const bonuses = data?.bonuses || [];

  const summary = useMemo(() => {
    const totalEarning = trips.reduce((sum, t) => sum + tripEarning(t), 0);
    const totalBonus = bonuses
      .filter((b) => {
        const d = new Date(b.date || b.createdAt);
        return d >= range.start && d <= range.end;
      })
      .reduce((sum, b) => sum + (b.amount || 0), 0);
    return { totalEarning, totalBonus, grandTotal: totalEarning + totalBonus };
  }, [trips, bonuses, range]);

  return (
    <Page title="Pocket statement" backTo="/pocket" refreshing={refreshing} onRefresh={refresh} contentStyle={{ backgroundColor: POCKET_BG, flexGrow: 1, paddingTop: 24 }}>
      <WeekSelector range={range} onChange={setRange} />
      <View style={{ backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: SLATE[100], padding: 20, marginTop: 16, marginBottom: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <CheckCircle size={16} color={colors.primary} />
          <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[800] }}>POCKET SUMMARY</Text>
        </View>
        <View style={{ flexDirection: "row" }}>
          {[
            ["ORDERS", summary.totalEarning, "#000", "left"],
            ["BONUS", summary.totalBonus, "#000", "center"],
            ["TOTAL", summary.grandTotal, colors.primary, "right"],
          ].map(([label, value, color, align]) => (
            <View key={label} style={{ flex: 1, alignItems: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center" }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], marginBottom: 4 }}>{label}</Text>
              <Text style={{ fontSize: 16, fontWeight: "700", color }}>₹{value.toFixed(0)}</Text>
            </View>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={{ alignItems: "center", paddingVertical: 60, gap: 10 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>LOADING STATEMENT...</Text>
        </View>
      ) : !trips.length ? (
        <View style={{ backgroundColor: "#fff", borderRadius: 12, padding: 40, alignItems: "center", borderWidth: 1, borderColor: SLATE[100] }}>
          <Clock size={40} color={SLATE[200]} />
          <Text style={{ fontSize: 18, fontWeight: "700", marginTop: 16 }}>No transactions</Text>
          <Text style={{ fontSize: 14, color: SLATE[400], marginTop: 4 }}>No transactions found for this week.</Text>
        </View>
      ) : (
        trips.map((trip, i) => {
          const id = String(trip.orderId || trip.id || trip._id || "");
          const earning = tripEarning(trip);
          const bonus = bonuses.filter((b) => b.orderId === id).reduce((sum, b) => sum + (b.amount || 0), 0);
          return (
            <View key={id || i} style={{ backgroundColor: "#fff", borderRadius: 12, padding: 18, borderWidth: 1, borderColor: SLATE[100], marginBottom: 14, flexDirection: "row" }}>
              <View style={{ flex: 1, flexDirection: "row", gap: 14 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: DOTS[i % 3], marginTop: 6 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700" }}>Order #{id.slice(-6) || "..."}</Text>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: SLATE[400], marginVertical: 2 }}>
                    {txDate(trip.deliveredAt || trip.completedAt || trip.createdAt || trip.orderTime, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).toUpperCase()}
                  </Text>
                  {trip.restaurantName ? <Text style={{ fontSize: 12, color: SLATE[500], fontStyle: "italic" }}>{trip.restaurantName}</Text> : null}
                </View>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400] }}>EARNING</Text>
                <Text style={{ fontSize: 14, fontWeight: "700", marginBottom: 6 }}>₹{earning}</Text>
                {bonus > 0 ? (
                  <>
                    <Text style={{ fontSize: 10, fontWeight: "700", color: colors.primary }}>BONUS</Text>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: colors.primary, marginBottom: 6 }}>+ ₹{bonus}</Text>
                  </>
                ) : null}
                <View style={{ borderTopWidth: 1, borderTopColor: SLATE[50], paddingTop: 6, alignItems: "flex-end" }}>
                  <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[800] }}>TOTAL</Text>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: colors.primary }}>₹{earning + bonus}</Text>
                </View>
              </View>
            </View>
          );
        })
      )}
    </Page>
  );
}
