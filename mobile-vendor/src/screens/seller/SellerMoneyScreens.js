// Web seller Earnings, Withdrawals and Transactions (/seller/earnings, /seller/withdrawals,
// /seller/transactions): one screen with the earnings breakdown, a withdrawal request (to the
// bank or UPI saved in the profile) and the ledger.
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Stat, StatusPill, Text, rupees, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import seller from "../../api/seller";

export function SellerEarningsScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState("summary");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState(user?.bankInfo?.upiId && !user?.bankInfo?.accountNumber ? "upi" : "bank_transfer");
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(() => seller.getEarnings());

  const b = data?.balances || {};
  const limits = data?.withdrawalLimits || {};
  const ledger = Array.isArray(data?.ledger) ? data.ledger : [];
  const available = Math.max(0, Number(b.settledBalance ?? 0));
  const min = Math.max(0, Number(limits.minWithdrawalAmount ?? limits.minAmount ?? 100) || 0);
  const max = Math.max(0, Number(limits.maxWithdrawalAmount ?? limits.maxAmount ?? 0) || 0);
  const bank = user?.bankInfo || {};
  const hasBank = Boolean(bank.bankName && bank.accountHolderName && bank.accountNumber && bank.ifscCode);
  const hasUpi = Boolean(bank.upiId);

  const withdraw = () =>
    run(async () => {
      const n = Number(amount);
      if (!(n > 0)) throw new Error("Enter an amount.");
      if (n < min) throw new Error(`Minimum withdrawal is ${rupees(min)}.`);
      if (max > 0 && n > max) throw new Error(`Maximum withdrawal is ${rupees(max)}.`);
      if (n > available) throw new Error(`You can withdraw up to ${rupees(available)}.`);
      if (method === "upi" ? !hasUpi : !hasBank) throw new Error("Add your payout details in Profile first.");
      await seller.requestWithdrawal({ amount: n, paymentMethod: method });
      setAmount("");
      await reload();
    }, { success: "Withdrawal requested." });

  return (
    <Page title="Earnings" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      <Chips value={tab} onChange={setTab} options={[{ value: "summary", label: "Summary" }, { value: "withdraw", label: "Withdraw" }, { value: "ledger", label: "Transactions" }]} />
      {loading && !data ? (
        <Loader />
      ) : tab === "summary" ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <Stat label="Net earnings" value={rupees(b.totalNetEarnings)} />
            <Stat label="Available" value={rupees(available)} />
            <Stat label="Withdrawn" value={rupees(b.totalWithdrawn)} />
            <Stat label="Pending payout" value={rupees(Math.abs(Number(b.pendingPayouts || 0)))} />
          </View>
          <Section title="Breakdown">
            <Card>
              <KeyValue label="Items sold" value={rupees(b.itemsSubtotal)} />
              <KeyValue label="Packing collected" value={rupees(b.totalPacking)} />
              <KeyValue label="Gross sales" value={rupees(b.grossSales)} />
              <KeyValue label="Commission" value={`- ${rupees(b.totalCommission)}`} />
              {Number(b.sellerCouponDiscount) ? <KeyValue label="Your coupons" value={`- ${rupees(b.sellerCouponDiscount)}`} /> : null}
              {Number(b.returnRefundDeducted) ? <KeyValue label="Return refunds" value={`- ${rupees(b.returnRefundDeducted)}`} /> : null}
              <Divider />
              <KeyValue label="Net earnings" value={rupees(b.totalNetEarnings)} strong />
            </Card>
          </Section>
        </>
      ) : tab === "withdraw" ? (
        <Section title={`Available ${rupees(available)}`}>
          <Card>
            <Field
              label={`Amount (min ${rupees(min)}${max > 0 ? `, max ${rupees(max)}` : ""})`}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ""))}
              keyboardType="decimal-pad"
            />
            <Chips
              value={method}
              onChange={setMethod}
              options={[
                { value: "bank_transfer", label: hasBank ? `Bank ••${String(bank.accountNumber).slice(-4)}` : "Bank (not added)" },
                { value: "upi", label: hasUpi ? `UPI ${bank.upiId}` : "UPI (not added)" },
              ]}
            />
            <PrimaryButton title="Request withdrawal" loading={busy} onPress={withdraw} style={{ marginTop: 14 }} />
            {!hasBank && !hasUpi ? (
              <Text style={{ color: SLATE[500], fontSize: 12, marginTop: 10 }} onPress={() => router.push("/seller/profile")}>
                Add bank or UPI details in Profile to withdraw.
              </Text>
            ) : null}
          </Card>
        </Section>
      ) : ledger.length === 0 ? (
        <EmptyState title="No transactions yet" />
      ) : (
        <View style={{ gap: 10, marginTop: 14 }}>
          {ledger.map((t, i) => (
            <ListRow
              key={`${t.id}-${i}`}
              title={t.type}
              subtitle={`${t.orderId ? `#${t.orderId} · ` : ""}${t.date} ${t.time}`}
              badges={<StatusPill status={t.status} />}
              right={<Text style={{ fontWeight: "800", color: t.direction === "debit" ? "#B91C1C" : "#15803D" }}>{t.direction === "debit" ? "-" : "+"}{rupees(Math.abs(Number(t.amount)))}</Text>}
            />
          ))}
        </View>
      )}
    </Page>
  );
}
