// Port of Frontend/src/modules/DeliveryV2/pages/pocket/DeductionStatementV2.jsx: manual wallet
// deductions (withdrawal / deposit adjustments) for the selected week.
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Page, SLATE, Text, rupees, useLoad } from "../../components/kit";
import { POCKET_BG, WeekSelector, getTransactions, txDate, weekRangeOf } from "../../components/pocket";
import { colors } from "../../theme/tokens";

const DOTS = ["#22C55E", "#EF4444", "#3B82F6"];

export default function DeductionsScreen() {
  const [range, setRange] = useState(() => weekRangeOf());
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const all = await getTransactions("deduction");
    return all.filter((t) => {
      const type = String(t.type || "").trim().toLowerCase();
      if (type !== "withdrawal" && type !== "deposit") return false;
      const d = new Date(t.date || t.createdAt);
      return d >= range.start && d <= range.end;
    });
  }, [range.start.getTime()], { initial: [] });
  const list = data || [];

  return (
    <Page title="Deduction statement" backTo="/pocket" refreshing={refreshing} onRefresh={refresh} contentStyle={{ backgroundColor: POCKET_BG, flexGrow: 1, paddingTop: 24 }}>
      <WeekSelector range={range} onChange={setRange} />
      {loading ? (
        <View style={{ alignItems: "center", paddingVertical: 48, gap: 14 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ color: SLATE[600] }}>Loading deductions...</Text>
        </View>
      ) : !list.length ? (
        <View style={{ alignItems: "center", paddingVertical: 40 }}>
          {DOTS.map((c) => (
            <View key={c} style={{ width: 256, backgroundColor: "#fff", borderRadius: 8, padding: 16, marginBottom: 8, opacity: 0.5, flexDirection: "row", gap: 12 }}>
              <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: c, marginTop: 4 }} />
              <View style={{ flex: 1, gap: 8 }}>
                <View style={{ height: 6, backgroundColor: SLATE[100], borderRadius: 3, width: "75%" }} />
                <View style={{ height: 6, backgroundColor: SLATE[100], borderRadius: 3, width: "50%" }} />
              </View>
            </View>
          ))}
          <Text style={{ fontSize: 16, fontWeight: "700", color: SLATE[600], marginTop: 16 }}>No transactions</Text>
          <Text style={{ fontSize: 12, color: SLATE[400], marginTop: 4 }}>No deductions this week.</Text>
        </View>
      ) : (
        <View style={{ marginTop: 16 }}>
          {list.map((item, i) => (
            <View key={item._id || i} style={{ backgroundColor: "#fff", borderRadius: 12, padding: 16, borderWidth: 1, borderColor: SLATE[100], marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: DOTS[i % 3] }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700" }}>{item.description || "System Deduction"}</Text>
                <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], marginTop: 4 }}>
                  {txDate(item.createdAt, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).toUpperCase()}
                </Text>
              </View>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#DC2626" }}>-{rupees(item.amount)}</Text>
            </View>
          ))}
        </View>
      )}
    </Page>
  );
}
