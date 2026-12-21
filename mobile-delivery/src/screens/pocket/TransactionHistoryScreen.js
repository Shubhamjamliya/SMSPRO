// Ports of PayoutV2.jsx (withdrawals) and LimitSettlementV2.jsx (cash limit deposits): wallet
// transactions of one type as status cards.
import { Clock } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { Page, SLATE, Text, useLoad } from "../../components/kit";
import { POCKET_BG, getTransactions, txDate, txStatus } from "../../components/pocket";
import { colors } from "../../theme/tokens";

const VARIANTS = {
  withdrawal: {
    title: "Withdrawal History",
    loading: "Loading withdrawal history...",
    emptyTitle: "No withdrawal history",
    emptyText: "You haven't made any withdrawal requests yet. Your withdrawal history will appear here.",
  },
  deposit: {
    title: "Available limit settlement",
    loading: "Loading transactions...",
    emptyTitle: "No settlement transactions",
    emptyText: "Whenever you settle the available limit, the payment transactions will appear here.",
  },
};

export default function TransactionHistoryScreen({ type }) {
  const v = VARIANTS[type];
  const { data, loading, refreshing, refresh } = useLoad(() => getTransactions(type), [type], { initial: [] });
  const list = data || [];

  return (
    <Page title={v.title} backTo="/pocket" refreshing={refreshing} onRefresh={refresh} contentStyle={{ backgroundColor: POCKET_BG, flexGrow: 1, paddingTop: 24 }}>
      {loading && !list.length ? (
        <View style={{ alignItems: "center", paddingVertical: 48, gap: 14 }}>
          <ActivityIndicator size="large" color={type === "deposit" ? colors.primary : SLATE[400]} />
          <Text style={{ color: SLATE[600] }}>{v.loading}</Text>
        </View>
      ) : !list.length ? (
        <View style={{ alignItems: "center", paddingVertical: 72, paddingHorizontal: 24 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
            <Clock size={32} color={SLATE[200]} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 8 }}>{v.emptyTitle}</Text>
          <Text style={{ fontSize: 13, color: SLATE[400], textAlign: "center", lineHeight: 19 }}>{v.emptyText}</Text>
        </View>
      ) : (
        list.map((t, i) => {
          const st = txStatus(t.status);
          const Icon = st.icon;
          const status = t.status || "Pending";
          return (
            <View key={t._id || t.id || i} style={{ backgroundColor: "#fff", borderRadius: 12, padding: 16, borderWidth: 1, borderColor: st.border, marginBottom: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <Icon size={18} color={st.fg} />
                <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: st.fg, backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: "hidden" }}>
                  {String(status).toUpperCase()}
                </Text>
              </View>
              <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 4 }}>₹{type === "deposit" ? Number(t.amount || 0).toFixed(2) : t.amount || 0}</Text>
              {type === "deposit" ? <Text style={{ fontSize: 14, color: SLATE[600], fontWeight: "500", marginBottom: 4 }}>{t.description || "Available limit settlement"}</Text> : null}
              <Text style={{ fontSize: 11, color: SLATE[500], fontWeight: "500" }}>
                {type === "deposit" ? "Date" : "Requested"}: {txDate(t.date || t.createdAt)}
              </Text>
              {t.processedAt ? <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 4 }}>Processed: {txDate(t.processedAt)}</Text> : null}
              {t.failureReason ? <Text style={{ fontSize: 11, color: "#DC2626", fontWeight: "700", marginTop: 8 }}>Reason: {t.failureReason}</Text> : null}
              {String(status).toLowerCase() === "rejected" && t.rejectionReason ? (
                <View style={{ marginTop: 10, padding: 10, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FEE2E2", borderRadius: 8 }}>
                  <Text style={{ fontSize: 12, color: "#B91C1C" }}>
                    <Text style={{ fontWeight: "700", color: "#B91C1C" }}>Rejection Reason: </Text>
                    {t.rejectionReason}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </Page>
  );
}
