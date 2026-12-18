// Port of Frontend/src/modules/Food/pages/user/Wallet.jsx. One shared balance; `?from=` scopes the history.
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import {
  ArrowDownLeft, ArrowLeft, ArrowUpRight, Gift, Plus, RefreshCw, Sparkles, Wallet as WalletIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getWallet } from "../../api";
import AddMoneyModal from "../../components/account/AddMoneyModal";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { Screen, Text, toast } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import {
  isModuleWalletTransaction, resolveWalletFrom, walletModuleTitle, walletSourceModuleForApi,
} from "../../lib/walletModule";
import { useAppBack } from "../../navigation/back";
import { tw } from "../../theme/tokens";
import { clockTime } from "../../lib/time";

const ORANGE = "#FF6A00";
const FILTERS = [
  { id: "all", label: "All" },
  { id: "addition", label: "Added" },
  { id: "deduction", label: "Spent" },
  { id: "refund", label: "Refunds" },
];
const TX_LOOK = {
  addition: { Icon: ArrowDownLeft, bg: "#ecfdf5", color: "#009966", prefix: "+" },
  deduction: { Icon: ArrowUpRight, bg: tw.red50, color: tw.red600, prefix: "-" },
  refund: { Icon: RefreshCw, bg: tw.blue50, color: tw.blue600, prefix: "+" },
};
const TX_DEFAULT = { Icon: WalletIcon, bg: tw.gray50, color: tw.gray700, prefix: "" };

const isReferral = (tx) =>
  tx?.metadata?.source === "referral_signup" || String(tx?.description || "").toLowerCase().startsWith("referral reward");

function formatAmount(amount) {
  const numeric = Number(amount ?? 0);
  return `₹${(Number.isFinite(numeric) ? numeric : 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "N/A";
  const date = new Date(value);
  const time = clockTime(date);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return `Today, ${time}`;
  now.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${time}`;
}

function Skeleton() {
  const bar = (width, height, radius = 6) => ({ width, height, borderRadius: radius, backgroundColor: tw.gray100 });
  return (
    <View style={{ padding: 16, paddingTop: 20, gap: 24 }}>
      <View style={[styles.skeletonCard, { borderRadius: 32, padding: 24 }]}>
        <View style={[bar(96, 12), { marginBottom: 16 }]} />
        <View style={[bar(160, 40, 12), { marginBottom: 24 }]} />
        <View style={bar("100%", 48, 16)} />
      </View>
      <View style={{ gap: 12 }}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.skeletonCard, styles.skeletonRow]}>
            <View style={bar(44, 44, 12)} />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={bar("60%", 16)} />
              <View style={bar("40%", 12)} />
            </View>
            <View style={bar(64, 20)} />
          </View>
        ))}
      </View>
    </View>
  );
}

function BalanceCard({ balance, referralEarnings, moduleLabel, companyName, onAdd }) {
  return (
    <LinearGradient colors={["#FF6A00", "#E85D04", "#C84B00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balance}>
      <View style={styles.balanceTop}>
        <View style={{ flex: 1 }}>
          <View style={styles.balanceChip}>
            <WalletIcon size={14} color="#ffffff" />
            <Text style={styles.balanceChipText}>AVAILABLE BALANCE</Text>
          </View>
          <Text style={styles.amount}>{formatAmount(balance)}</Text>
        </View>
        <View style={styles.sparkles}><Sparkles size={20} color="rgba(255,255,255,0.9)" /></View>
      </View>
      {referralEarnings > 0 ? (
        <View style={styles.referralBox}>
          <Gift size={16} color="rgba(255,255,255,0.8)" />
          <View>
            <Text style={styles.referralLabel}>REFERRAL EARNINGS</Text>
            <Text style={styles.referralAmount}>{formatAmount(referralEarnings)}</Text>
          </View>
        </View>
      ) : null}
      <Text style={styles.balanceNote}>
        {moduleLabel
          ? `Showing ${moduleLabel.toLowerCase()} refunds, deductions, and credits. Balance is shared across ${companyName}.`
          : `Add money for one-tap, seamless payments across ${companyName}`}
      </Text>
      <Pressable accessibilityRole="button" onPress={onAdd} style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.92 }]}>
        <Plus size={16} color={ORANGE} />
        <Text style={styles.addText}>Add money</Text>
      </Pressable>
    </LinearGradient>
  );
}

function Transaction({ tx, showReferralTag }) {
  const { Icon, bg, color, prefix } = TX_LOOK[tx.type] || TX_DEFAULT;
  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: bg }]}><Icon size={18} color={color} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{tx.description || "Wallet transaction"}</Text>
        {showReferralTag && isReferral(tx) ? (
          <View style={styles.rowTag}>
            <Gift size={12} color="#009966" />
            <Text style={styles.rowTagText}>REFERRAL REWARD</Text>
          </View>
        ) : null}
        <Text style={styles.rowDate}>{formatDate(tx.date || tx.createdAt)}</Text>
      </View>
      <Text style={[styles.rowAmount, { color }]}>{prefix}{formatAmount(tx.amount)}</Text>
    </View>
  );
}

function WalletScreen() {
  const companyName = useCompanyName();
  const goBack = useAppBack();
  const insets = useSafeAreaInsets();
  const { from } = useLocalSearchParams();
  const moduleKey = resolveWalletFrom(from);
  const moduleLabel = moduleKey ? walletModuleTitle(moduleKey) : null;
  const apiSource = walletSourceModuleForApi(moduleKey);

  const [filter, setFilter] = useState("all");
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getWallet({ force: true, ...(apiSource ? { source: apiSource } : {}) });
      setWallet(res?.data?.wallet || null);
    } catch (err) {
      setError(err?.status ? err.message : "Failed to load wallet");
      toast.error("Failed to load wallet data");
    } finally {
      setLoading(false);
    }
  }, [apiSource]);

  useEffect(() => {
    load();
  }, [load]);

  const { history, referralEarnings } = useMemo(() => {
    const all = Array.isArray(wallet?.transactions) ? wallet.transactions : [];
    const earned = wallet?.referralEarnings != null
      ? Number(wallet.referralEarnings) || 0
      : all
          .filter((tx) => tx.type === "addition" && tx.status === "Completed" && isReferral(tx))
          .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    return {
      history: all.filter((tx) => isModuleWalletTransaction(tx, moduleKey || "food")),
      referralEarnings: moduleKey ? 0 : earned,
    };
  }, [wallet, moduleKey]);
  const shown = useMemo(() => (filter === "all" ? history : history.filter((tx) => tx.type === filter)), [history, filter]);

  const emptyCopy = filter !== "all"
    ? "No transactions match this filter."
    : moduleLabel
      ? `${moduleLabel} wallet activity will show up here.`
      : "Your wallet activity will show up here once you add money or place orders.";

  let body;
  if (loading) body = <Skeleton />;
  else if (error) {
    body = (
      <View style={styles.error}>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={load} hitSlop={8} style={{ marginTop: 12, alignSelf: "flex-start" }}>
          <Text style={styles.retry}>Try again</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <FlatList
        refreshControl={<ScreenRefreshControl />}
        data={shown}
        keyExtractor={(tx, index) => String(tx.id || tx._id || index)}
        renderItem={({ item }) => <Transaction tx={item} showReferralTag={!moduleKey} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={
          <View style={{ marginBottom: 12 }}>
            <BalanceCard
              balance={wallet?.balance || 0}
              referralEarnings={referralEarnings}
              moduleLabel={moduleLabel}
              companyName={companyName}
              onAdd={() => setAdding(true)}
            />
            <View style={styles.historyHead}>
              <Text heading numberOfLines={1} style={styles.historyTitle}>
                {moduleLabel ? `${moduleLabel} activity` : "Transaction history"}
              </Text>
              <Text style={styles.records}>{shown.length} record{shown.length === 1 ? "" : "s"}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {FILTERS.map(({ id, label }) => {
                const on = filter === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setFilter(id)}
                    style={[styles.chip, on && { backgroundColor: ORANGE, borderColor: ORANGE }]}
                  >
                    <Text style={[styles.chipText, on && { color: "#ffffff" }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}><WalletIcon size={28} color="rgba(255,106,0,0.6)" /></View>
            <Text heading style={styles.emptyTitle}>No transactions yet</Text>
            <Text style={styles.emptyText}>{emptyCopy}</Text>
            {filter !== "all" ? (
              <Pressable accessibilityRole="button" onPress={() => setFilter("all")} hitSlop={8} style={{ marginTop: 16 }}>
                <Text style={styles.showAll}>Show all transactions</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />
    );
  }

  return (
    <Screen background="#fcfcff">
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.back} hitSlop={6}>
          <ArrowLeft size={20} color={tw.gray700} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text heading numberOfLines={1} style={styles.title}>{moduleLabel ? `${moduleLabel} Wallet` : "Wallet"}</Text>
          <Text numberOfLines={1} style={styles.subtitle}>
            {moduleLabel ? `Shared ${companyName} balance · ${moduleLabel} activity` : `${companyName} Money`}
          </Text>
        </View>
      </View>
      {body}
      <AddMoneyModal open={adding} onOpenChange={setAdding} sourceModule={apiSource || "FOOD"} onSuccess={load} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14,
    backgroundColor: "#ffffff", borderBottomWidth: 1, borderBottomColor: tw.gray100,
  },
  back: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 16, lineHeight: 24, fontWeight: "800", letterSpacing: -0.4, color: tw.gray900 },
  subtitle: { fontSize: 11, lineHeight: 16, fontWeight: "500", color: tw.gray400 },

  balance: {
    borderRadius: 24, padding: 16, borderWidth: 1, borderColor: "rgba(255,214,167,0.3)",
    boxShadow: "0px 16px 48px -16px rgba(255,106,0,0.35)",
  },
  balanceTop: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 16 },
  balanceChip: {
    alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(255,255,255,0.15)",
  },
  balanceChipText: { fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 1, color: "rgba(255,255,255,0.9)" },
  amount: { fontSize: 30, lineHeight: 34, fontWeight: "900", letterSpacing: -0.75, color: "#ffffff" },
  sparkles: {
    width: 44, height: 44, borderRadius: 24, borderWidth: 1, alignItems: "center", justifyContent: "center",
    borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(255,255,255,0.15)",
  },
  referralBox: {
    flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.1)",
  },
  referralLabel: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.25, color: "rgba(255,255,255,0.7)" },
  referralAmount: { fontSize: 14, lineHeight: 20, fontWeight: "800", color: "#ffffff" },
  balanceNote: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: "rgba(255,255,255,0.72)", marginBottom: 16 },
  addButton: {
    height: 44, borderRadius: 24, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center",
    backgroundColor: "#ffffff", boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.1)",
  },
  addText: { fontSize: 14, fontWeight: "800", color: ORANGE },

  historyHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 20, marginBottom: 12 },
  historyTitle: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "800", letterSpacing: -0.35, color: tw.gray900 },
  records: { fontSize: 11, fontWeight: "700", color: tw.gray400 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1,
    borderColor: tw.gray200, backgroundColor: "#ffffff",
  },
  chipText: { fontSize: 12, lineHeight: 18, fontWeight: "700", color: tw.gray600 },

  row: {
    flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14, marginBottom: 10,
    borderRadius: 24, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff",
  },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.gray900 },
  rowTag: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  rowTagText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.25, color: "#009966" },
  rowDate: { fontSize: 11, lineHeight: 16, fontWeight: "500", color: tw.gray400, marginTop: 2 },
  rowAmount: { fontSize: 14, lineHeight: 20, fontWeight: "800" },

  empty: {
    alignItems: "center", paddingVertical: 48, paddingHorizontal: 20, borderRadius: 32, borderWidth: 1,
    borderStyle: "dashed", borderColor: tw.gray200, backgroundColor: "rgba(255,255,255,0.5)",
  },
  emptyIcon: {
    width: 56, height: 56, borderRadius: 24, alignItems: "center", justifyContent: "center",
    marginBottom: 16, backgroundColor: tw.orange50,
  },
  emptyTitle: { fontSize: 14, lineHeight: 20, fontWeight: "800", color: tw.gray900, marginBottom: 4 },
  emptyText: { fontSize: 12, lineHeight: 16, color: tw.gray500, textAlign: "center", maxWidth: 280 },
  showAll: { fontSize: 12, fontWeight: "700", color: ORANGE },

  error: { margin: 16, marginTop: 20, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: tw.red50 },
  errorText: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.red600 },
  retry: { fontSize: 14, fontWeight: "700", color: ORANGE },
  skeletonCard: { borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff" },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 24 },
});

export default withScreenRefresh(WalletScreen);
