// Port of Frontend/src/modules/DeliveryV2/pages/pocket/PocketBalanceV2.jsx: withdrawable amount,
// withdraw (with min-wallet warning), deposit, and the pocket detail rows.
import { router } from "expo-router";
import { AlertTriangle } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import { createWithdrawal, getEarnings, getProfile, getWallet } from "../../api/delivery";
import { Page, SLATE, Text, errorMessage, goBack, rupees, toast, useLoad } from "../../components/kit";
import { DetailRow, POCKET_BG, WalletTopupSheet } from "../../components/pocket";
import { colors } from "../../theme/tokens";

export default function PocketBalanceScreen() {
  const [amountOpen, setAmountOpen] = useState(false);
  const [warnOpen, setWarnOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [earnings, walletRes] = await Promise.all([getEarnings({ period: "all" }).catch(() => null), getWallet()]);
    const w = walletRes?.wallet || {};
    const pocketBalance = Number(w.pocketBalance) || 0;
    const withdrawalLimit = Number(w.deliveryWithdrawalLimit) || 100;
    return {
      pocketBalance,
      weeklyEarnings: Number(earnings?.summary?.totalEarnings) || 0,
      totalBonus: Number(w.totalBonus) || 0,
      totalWithdrawn: Number(w.totalWithdrawn) || 0,
      cashCollected: Number(w.cashInHand) || 0,
      deductions: Number(w.deductions) || 0,
      withdrawalLimit,
      withdrawable: pocketBalance,
      canWithdraw: pocketBalance >= withdrawalLimit,
      minWalletToReceiveOrders: Number(w.minWalletToReceiveOrders) || 0,
      walletShortfall: Number(w.walletShortfall) || 0,
    };
  }, []);
  const s = data || {};

  const remaining = Math.max(0, Number(s.withdrawable || 0) - Number(amount || 0));
  const dropsBelowMin = s.minWalletToReceiveOrders > 0 && remaining < s.minWalletToReceiveOrders;

  const validate = () => {
    const value = Number(amount);
    if (!value || value < s.withdrawalLimit) return toast.error(`Minimum withdrawal is ₹${s.withdrawalLimit}`) || false;
    if (value > s.withdrawable) return toast.error("Amount exceeds withdrawable balance") || false;
    return true;
  };

  const submit = async () => {
    if (!validate()) return;
    const profile = await getProfile().catch(() => null);
    if (!profile?.documents?.bankDetails?.accountNumber) {
      toast.error("Please add bank details first");
      setAmountOpen(false);
      router.push("/profile/details");
      return;
    }
    setSubmitting(true);
    try {
      await createWithdrawal({ amount: Number(amount), paymentMethod: "bank_transfer" });
      toast.success("Withdrawal request submitted");
      setAmountOpen(false);
      setWarnOpen(false);
      goBack("/pocket");
    } catch (err) {
      toast.error(errorMessage(err, "Withdrawal failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const confirm = async () => {
    if (!validate()) return;
    if (dropsBelowMin && !warnOpen) {
      setAmountOpen(false);
      setWarnOpen(true);
      return;
    }
    await submit();
  };

  return (
    <Page title="Pocket balance" backTo="/pocket" refreshing={refreshing} onRefresh={refresh} contentStyle={{ padding: 0, backgroundColor: POCKET_BG, flexGrow: 1 }}>
      {loading && !data ? (
        <View style={{ alignItems: "center", paddingVertical: 80, gap: 10 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>LOADING BALANCE...</Text>
        </View>
      ) : (
        <>
          {!s.canWithdraw ? (
            <View style={{ backgroundColor: "#FACC15", padding: 16, flexDirection: "row", gap: 12 }}>
              <AlertTriangle size={20} color="#000" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#000" }}>Withdraw currently disabled</Text>
                <Text style={{ fontSize: 10, fontWeight: "500", color: "rgba(0,0,0,0.8)", marginTop: 4 }}>
                  {s.withdrawable <= 0 ? "Withdrawable amount is ₹0" : `Minimum withdrawal requirement is ₹${s.withdrawalLimit}`}
                </Text>
              </View>
            </View>
          ) : null}
          <View style={{ backgroundColor: "#fff", padding: 28, alignItems: "center", marginBottom: 16 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>WITHDRAWABLE AMOUNT</Text>
            <Text style={{ fontSize: 48, fontWeight: "900", letterSpacing: -1.5, marginVertical: 16 }}>₹{(s.withdrawable || 0).toFixed(0)}</Text>
            <Pressable
              onPress={() => {
                setAmount(String(s.withdrawable || 0));
                setAmountOpen(true);
              }}
              disabled={!s.canWithdraw || submitting}
              style={[styles.btn, { backgroundColor: s.canWithdraw ? "#000" : SLATE[100] }]}
            >
              <Text style={{ fontWeight: "700", color: s.canWithdraw ? "#fff" : SLATE[400] }}>{submitting ? "Processing..." : "Withdraw"}</Text>
            </Pressable>
            <Pressable onPress={() => setTopupOpen(true)} style={[styles.btn, { marginTop: 12, borderWidth: 1, borderColor: "#000" }]}>
              <Text style={{ fontWeight: "700" }}>Deposit</Text>
            </Pressable>
          </View>
          <View style={{ backgroundColor: "rgba(241,245,249,0.5)", paddingVertical: 8 }}>
            <Text style={{ fontSize: 10, fontWeight: "900", color: SLATE[400], letterSpacing: 1.5, textAlign: "center" }}>POCKET DETAILS</Text>
          </View>
          <View style={{ backgroundColor: "#fff", paddingHorizontal: 16 }}>
            <DetailRow label="Earnings" value={rupees(s.weeklyEarnings)} />
            <DetailRow label="Bonus" value={rupees(s.totalBonus)} />
            <DetailRow label="Amount withdrawn" value={rupees(s.totalWithdrawn)} />
            <DetailRow label="Cash collected" value={rupees(s.cashCollected)} />
            <DetailRow label="Deductions" value={rupees(s.deductions)} />
            <DetailRow label="Pocket balance" value={rupees(s.pocketBalance)} />
            <DetailRow label="Min. wallet to receive orders" value={rupees(s.minWalletToReceiveOrders)} subLabel="If your pocket balance goes below this, new orders will not be offered." />
            <DetailRow label="Min. withdrawal amount" value={rupees(s.withdrawalLimit)} subLabel="Withdrawal allowed only when withdrawable amount reaches this limit." />
            <DetailRow label="Withdrawable amount" value={rupees(s.withdrawable)} last />
          </View>
        </>
      )}

      <WalletTopupSheet
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        onSuccess={reload}
        pocketBalance={s.pocketBalance}
        minWalletToReceiveOrders={s.minWalletToReceiveOrders}
        shortfall={s.walletShortfall}
      />

      <Modal visible={amountOpen} transparent animationType="fade" onRequestClose={() => setAmountOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 6 }}>Enter Amount</Text>
            <Text style={{ fontSize: 14, color: SLATE[500], marginBottom: 16 }}>Minimum withdrawal: ₹{s.withdrawalLimit}</Text>
            <View style={styles.amountBox}>
              <Text style={{ fontWeight: "700", color: SLATE[500] }}>₹</Text>
              <TextInput value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" autoFocus style={{ flex: 1, height: 48, fontWeight: "700", fontSize: 16, color: SLATE[900] }} placeholder="0.00" />
            </View>
            <View style={{ flexDirection: "row", gap: 12, marginTop: 20 }}>
              <Pressable onPress={() => setAmountOpen(false)} style={[styles.dlgBtn, { backgroundColor: SLATE[100] }]}>
                <Text style={{ fontWeight: "700", color: SLATE[600] }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={confirm} disabled={submitting} style={[styles.dlgBtn, { backgroundColor: "#000" }]}>
                {submitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontWeight: "700", color: "#fff" }}>Confirm</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={warnOpen} transparent animationType="fade" onRequestClose={() => setWarnOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
              <AlertTriangle size={24} color="#B45309" />
            </View>
            <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 8 }}>You may stop receiving orders</Text>
            <Text style={{ fontSize: 14, color: SLATE[600], lineHeight: 21, marginBottom: 20 }}>
              If you withdraw this amount, your wallet will go below the required ₹{s.minWalletToReceiveOrders}. You will not receive new food, taxi, or porter orders until you deposit again. You can still withdraw if you want.
            </Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable onPress={() => setWarnOpen(false)} style={[styles.dlgBtn, { backgroundColor: SLATE[100] }]}>
                <Text style={{ fontWeight: "700", color: SLATE[600] }}>Keep balance</Text>
              </Pressable>
              <Pressable onPress={submit} disabled={submitting} style={[styles.dlgBtn, { backgroundColor: "#000" }]}>
                {submitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontWeight: "700", color: "#fff" }}>Withdraw anyway</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  btn: { alignSelf: "stretch", paddingVertical: 15, borderRadius: 12, alignItems: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 16 },
  dialog: { width: "100%", maxWidth: 384, backgroundColor: "#fff", borderRadius: 16, padding: 24 },
  amountBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: SLATE[200], borderRadius: 12, paddingHorizontal: 14 },
  dlgBtn: { flex: 1, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
