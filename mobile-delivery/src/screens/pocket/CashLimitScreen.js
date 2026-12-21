// Port of Frontend/src/modules/DeliveryV2/pages/pocket/CashLimitInfoV2.jsx.
import { HelpCircle, ShieldCheck } from "lucide-react-native";
import { ActivityIndicator, Pressable, View } from "react-native";
import { getWallet } from "../../api/delivery";
import { Page, SLATE, Text, goBack, rupees, useLoad } from "../../components/kit";
import { DetailRow, POCKET_BG } from "../../components/pocket";
import { colors } from "../../theme/tokens";

export default function CashLimitScreen() {
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const w = (await getWallet())?.wallet || {};
    return {
      total: Number(w.totalCashLimit) || 0,
      cashInHand: Number(w.cashInHand) || 0,
      deductions: Number(w.deductions) || 0,
      withdrawals: Number(w.totalWithdrawn) || 0,
      available: Number(w.availableCashLimit) || 0,
    };
  }, []);
  const s = data || {};

  return (
    <Page title="Available cash limit" backTo="/pocket" refreshing={refreshing} onRefresh={refresh} contentStyle={{ backgroundColor: POCKET_BG, flexGrow: 1, paddingTop: 24 }}>
      {loading ? (
        <View style={{ alignItems: "center", paddingVertical: 80, gap: 10 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>CHECKING LIMITS...</Text>
        </View>
      ) : (
        <>
          <View style={{ backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: SLATE[100], padding: 20, marginBottom: 24, overflow: "hidden" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: "#FFF7ED", alignItems: "center", justifyContent: "center" }}>
                <ShieldCheck size={24} color={colors.primary} />
              </View>
              <View>
                <Text style={{ fontSize: 17, fontWeight: "900" }}>Total cash limit</Text>
                <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>{rupees(s.total)}</Text>
              </View>
            </View>
            <DetailRow label="Total cash limit" value={rupees(s.total)} subLabel="Resets every Monday and increases with earnings" />
            <DetailRow label="Cash in hand" value={rupees(s.cashInHand)} />
            <DetailRow label="Deductions" value={rupees(s.deductions)} />
            <DetailRow label="Pocket withdrawals" value={rupees(s.withdrawals)} last />
            <View style={{ marginHorizontal: -20, marginBottom: -20, paddingHorizontal: 20, paddingVertical: 18, backgroundColor: "rgba(255,247,237,0.6)", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "900", color: "#7C2D12" }}>AVAILABLE CASH LIMIT</Text>
              <Text style={{ fontSize: 18, fontWeight: "900", color: colors.primary }}>{rupees(s.available)}</Text>
            </View>
          </View>

          <View style={{ backgroundColor: "#fff", borderRadius: 12, padding: 28, alignItems: "center", borderWidth: 1, borderColor: SLATE[100], marginBottom: 24 }}>
            <HelpCircle size={32} color={SLATE[200]} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginVertical: 8 }}>HOW IT WORKS?</Text>
            <Text style={{ fontSize: 11, color: SLATE[500], textAlign: "center", lineHeight: 17 }}>
              Your available limit is the maximum cash you can carry in hand. As you receive cash orders, this limit decreases. Settling your dues or earning more will increase this limit.
            </Text>
          </View>

          <Pressable onPress={() => goBack("/pocket")} style={{ backgroundColor: "#000", borderRadius: 12, paddingVertical: 16, alignItems: "center" }}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>Okay</Text>
          </Pressable>
        </>
      )}
    </Page>
  );
}
