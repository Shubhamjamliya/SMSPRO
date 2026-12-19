// Port of Frontend/src/modules/DeliveryV2/pages/PocketV2.jsx: bank banner, module filter, pocket
// balance + deposit, earnings guarantee, cash limit + deposit cash, and the pocket shortcuts.
import { router } from "expo-router";
import { ChevronRight, FileText, Gift, IndianRupee, LayoutGrid, Receipt, ShieldCheck, Wallet } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { getActiveEarningAddons, getEarnings, getProfile, getWallet } from "../../api/delivery";
import { SLATE, Text, rupees, useLoad } from "../../components/kit";
import { DepositCashSheet, POCKET_BG, WalletTopupSheet } from "../../components/pocket";
import { useAuth } from "../../context/AuthContext";
import { getAuthorizedServicesFromUser, getModuleShortLabel } from "../../lib/driverModules";
import { colors } from "../../theme/tokens";

function Ring({ progress, color, children }) {
  const r = 45;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: 112, height: 112 }}>
      <Svg width={112} height={112} viewBox="0 0 100 100" style={{ transform: [{ rotate: "-90deg" }] }}>
        <Circle cx="50" cy="50" r={r} fill="none" stroke="#f3f4f6" strokeWidth={8} />
        <Circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - progress)} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }]}>{children}</View>
    </View>
  );
}

const Tile = ({ onPress, style, children }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [styles.tile, pressed && { backgroundColor: SLATE[50] }, style]}>
    {children}
  </Pressable>
);

export default function PocketScreen() {
  const { user } = useAuth();
  const modules = getAuthorizedServicesFromUser(user);
  const [filter, setFilter] = useState("all");
  const [topupOpen, setTopupOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);

  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [profile, earnings, walletRes, addons] = await Promise.all([
      getProfile().catch(() => null),
      getEarnings({ period: "all", ...(filter !== "all" ? { module: filter } : {}) }).catch(() => null),
      getWallet(),
      getActiveEarningAddons().catch(() => null),
    ]);
    const summary = earnings?.summary || {};
    const w = walletRes?.wallet || {};
    const offer = addons?.activeOffer || null;
    return {
      totalBalance: Number(w.pocketBalance) || 0,
      cashInHand: Number(w.cashInHand) || 0,
      availableCashLimit: Number(w.availableCashLimit) || 0,
      weeklyEarnings: Number(summary.totalEarnings) || 0,
      payoutAmount: Number(w.lastPayout?.amount || w.totalWithdrawn || 0),
      totalBonus: Number(w.totalBonus) || 0,
      bankDetailsFilled: Boolean(profile?.documents?.bankDetails?.accountNumber),
      minWalletToReceiveOrders: Number(w.minWalletToReceiveOrders) || 0,
      canReceiveOrders: w.canReceiveOrders !== false,
      walletShortfall: Number(w.walletShortfall) || 0,
      offer: offer
        ? {
            targetAmount: Number(offer.targetAmount) || 0,
            targetOrders: Number(offer.targetOrders) || 0,
            currentOrders: Number(offer.currentOrders) || 0,
            currentEarnings: Number(offer.currentEarnings) || 0,
            validTill: offer.validTill || "",
          }
        : null,
    };
  }, [filter]);

  const s = data || {};
  const offer = s.offer;
  const hasOffer = Boolean(offer && (offer.targetAmount > 0 || offer.targetOrders > 0));
  const validTill = (() => {
    if (!offer?.validTill) return "";
    const d = new Date(offer.validTill);
    return Number.isNaN(d.getTime()) ? String(offer.validTill) : d.toLocaleDateString("en-US", { weekday: "long" });
  })();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Wallet size={20} color={colors.primary} />
        </View>
        <View>
          <Text style={{ fontSize: 20, fontWeight: "900", letterSpacing: -0.5 }}>POCKET HISTORY</Text>
          <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginTop: 2 }}>EARNINGS & WALLET HUB</Text>
        </View>
      </View>

      {loading && !data ? (
        <View style={{ flex: 1, backgroundColor: POCKET_BG, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: "600", color: SLATE[500] }}>Loading Pocket...</Text>
        </View>
      ) : (
        <ScrollView style={{ backgroundColor: SLATE[100] }} contentContainerStyle={{ paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}>
          {!s.bankDetailsFilled ? (
            <View style={styles.bankBanner}>
              <View style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
                <FileText size={26} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#000" }}>Submit bank details</Text>
                <Text style={{ fontSize: 12, color: "rgba(0,0,0,0.8)", fontWeight: "500" }}>PAN & bank details required for payouts</Text>
              </View>
              <Pressable onPress={() => router.push("/profile/details")} style={{ backgroundColor: "#FDE047", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}>
                <Text style={{ fontWeight: "700", fontSize: 12, color: "#000" }}>Submit</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={{ padding: 16 }}>
            {modules.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
                {["all", ...modules].map((m) => {
                  const on = filter === m;
                  return (
                    <Pressable key={m} onPress={() => setFilter(m)} style={[styles.filter, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                      <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 1, color: on ? "#fff" : SLATE[500] }}>{m === "all" ? "ALL" : getModuleShortLabel(m).toUpperCase()}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={[styles.card, { alignItems: "center", padding: 24, marginBottom: 20 }]}>
              <Pressable onPress={() => router.push("/pocket/balance")} style={{ alignItems: "center", alignSelf: "stretch" }}>
                <Text style={styles.caption}>AVAILABLE POCKET BALANCE</Text>
                <Text style={{ fontSize: 36, fontWeight: "900", letterSpacing: -1, marginTop: 6 }}>₹{(s.totalBalance || 0).toFixed(2)}</Text>
              </Pressable>
              {!s.canReceiveOrders && s.minWalletToReceiveOrders > 0 ? (
                <Text style={{ marginTop: 12, fontSize: 11, fontWeight: "600", color: "#B45309" }}>Add ₹{(s.walletShortfall || 0).toFixed(0)} more to receive orders</Text>
              ) : null}
              <Pressable onPress={() => setTopupOpen(true)} style={styles.blackBtn}>
                <Text style={{ color: "#fff", fontWeight: "700" }}>Deposit</Text>
              </Pressable>
            </View>

            {hasOffer ? (
              <View style={[styles.card, { overflow: "hidden", padding: 0, marginBottom: 24 }]}>
                <View style={{ backgroundColor: "#000", padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View>
                    <Text style={{ fontSize: 18, fontWeight: "900", color: "#fff" }}>Earnings Guarantee</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1 }}>VALID TILL {validTill.toUpperCase()}</Text>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#22C55E" }} />
                      <Text style={{ fontSize: 10, fontWeight: "700", color: "#22C55E" }}>LIVE</Text>
                    </View>
                  </View>
                  <View style={{ backgroundColor: "rgba(255,255,255,0.1)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, alignItems: "center" }}>
                    <Text style={{ fontSize: 18, fontWeight: "900", color: "#fff" }}>₹{offer.targetAmount}</Text>
                    <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400] }}>{offer.targetOrders} ORDERS</Text>
                  </View>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-around", paddingVertical: 28 }}>
                  <View style={{ alignItems: "center" }}>
                    <Ring progress={offer.targetOrders > 0 ? Math.min(offer.currentOrders / offer.targetOrders, 1) : 0} color="#000">
                      <Text style={{ fontSize: 20, fontWeight: "900" }}>{offer.currentOrders}</Text>
                      <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400] }}>OF {offer.targetOrders}</Text>
                    </Ring>
                    <Text style={[styles.caption, { marginTop: 14 }]}>ORDERS DONE</Text>
                  </View>
                  <View style={{ alignItems: "center" }}>
                    <Ring progress={offer.targetAmount > 0 ? Math.min(offer.currentEarnings / offer.targetAmount, 1) : 0} color={colors.primary}>
                      <Text style={{ fontSize: 16, fontWeight: "900" }} numberOfLines={1}>₹{offer.currentEarnings}</Text>
                    </Ring>
                    <Text style={[styles.caption, { marginTop: 14 }]}>EARNED YET</Text>
                  </View>
                </View>
              </View>
            ) : null}

            <View style={[styles.card, { padding: 0, overflow: "hidden", marginBottom: 24 }]}>
              <Pressable onPress={() => router.push("/pocket/cash-limit")} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 18, borderBottomWidth: 1, borderBottomColor: SLATE[50] }}>
                <View style={styles.iconBox}>
                  <ShieldCheck size={24} color="#000" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[800] }}>Available cash limit</Text>
                  <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400] }}>SPEND CONTROL</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: "900" }}>₹{(s.availableCashLimit || 0).toFixed(2)}</Text>
                <ChevronRight size={16} color={SLATE[300]} />
              </Pressable>
              <View style={{ padding: 18 }}>
                <Pressable onPress={() => setDepositOpen(true)} style={[styles.blackBtn, { marginTop: 0, backgroundColor: colors.primary, paddingVertical: 16 }]}>
                  <Text style={{ color: "#fff", fontWeight: "700" }}>Deposit Cash</Text>
                </Pressable>
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: 14, marginBottom: 14 }}>
              <Tile onPress={() => router.push("/pocket/payout")}>
                <View style={[styles.tileIcon, { backgroundColor: "#EFF6FF", borderColor: "#DBEAFE" }]}>
                  <IndianRupee size={20} color="#2563EB" />
                </View>
                <Text style={styles.caption}>LAST PAYOUT</Text>
                <Text style={{ fontSize: 20, fontWeight: "900", marginTop: 4 }}>₹{s.payoutAmount}</Text>
                <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400] }}>PREV WEEK INFO</Text>
              </Tile>
              <Tile onPress={() => router.push("/pocket/limit-settlement")}>
                <View style={[styles.tileIcon, { backgroundColor: "#FFF7ED", borderColor: "#FFEDD5" }]}>
                  <Receipt size={20} color={colors.primary} />
                </View>
                <Text style={styles.tileTitle}>Limit Settlement</Text>
              </Tile>
            </View>

            <Pressable onPress={() => router.push("/pocket/balance")} style={[styles.card, { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 }]}>
              <View style={[styles.iconBox, { backgroundColor: "#F0FDF4", borderColor: "#DCFCE7" }]}>
                <Gift size={24} color="#16A34A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[800] }}>Referral Bonus</Text>
                <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400] }}>EARNED REWARDS</Text>
              </View>
              <Text style={{ fontSize: 18, fontWeight: "900", color: "#16A34A" }}>+{rupees(s.totalBonus)}</Text>
            </Pressable>

            <View style={{ flexDirection: "row", gap: 14 }}>
              <Tile onPress={() => router.push("/pocket/deductions")}>
                <View style={[styles.tileIcon, { backgroundColor: "#FEF2F2", borderColor: "#FEE2E2" }]}>
                  <FileText size={20} color="#DC2626" />
                </View>
                <Text style={styles.tileTitle}>Deduction List</Text>
              </Tile>
              <Tile onPress={() => router.push("/pocket/details")}>
                <View style={[styles.tileIcon, { backgroundColor: "#FAF5FF", borderColor: "#F3E8FF" }]}>
                  <LayoutGrid size={20} color="#9333EA" />
                </View>
                <Text style={styles.tileTitle}>Pocket statement</Text>
              </Tile>
            </View>
          </View>
        </ScrollView>
      )}

      <WalletTopupSheet
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        onSuccess={reload}
        pocketBalance={s.totalBalance}
        minWalletToReceiveOrders={s.minWalletToReceiveOrders}
        shortfall={s.walletShortfall}
      />
      <DepositCashSheet
        open={depositOpen}
        onClose={() => setDepositOpen(false)}
        cashInHand={s.cashInHand}
        onSuccess={() => {
          setDepositOpen(false);
          reload();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 14, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  headerIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFF7ED", borderWidth: 1, borderColor: "#FFEDD5", alignItems: "center", justifyContent: "center" },
  bankBanner: { backgroundColor: "#FACC15", paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  filter: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff" },
  card: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], padding: 18 },
  caption: { fontSize: 10, fontWeight: "700", color: SLATE[500], letterSpacing: 1.5 },
  blackBtn: { marginTop: 16, alignSelf: "stretch", borderRadius: 12, backgroundColor: "#000", paddingVertical: 12, alignItems: "center" },
  iconBox: { width: 48, height: 48, borderRadius: 12, backgroundColor: SLATE[50], borderWidth: 1, borderColor: SLATE[100], alignItems: "center", justifyContent: "center" },
  tile: { flex: 1, backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], padding: 18, minHeight: 130 },
  tileIcon: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  tileTitle: { fontSize: 14, fontWeight: "700", color: SLATE[800], marginTop: "auto" },
});
