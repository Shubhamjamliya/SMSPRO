// Web service-provider Wallet, WithdrawalRequest, SettlementRequest and CreditPurchase. Money is
// shown in ₹; Credits (used to accept jobs) are their own balance, bought with Razorpay.
// Settling dues: the provider pays the platform outside the app, then submits the UTR + screenshot.
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Coins, Landmark, Wallet } from "lucide-react-native";
import {
  Card, Chips, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Stat, StatusPill, Text, formatDate, rupees, titleCase, toast, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { openRazorpay } from "../../lib/razorpay";
import sp from "../../api/serviceProvider";
import { PhotoField, idOf } from "./spShared";

const DEBIT = ["debit", "withdrawal", "commission", "settlement", "tds_deduction", "platform_fee", "penalty", "booking_acceptance"];

function txnAmount(t) {
  const n = Math.abs(Number(t.amount) || 0);
  return String(t.type || "").startsWith("credit_") ? `${n.toLocaleString("en-IN")} credits` : rupees(n);
}

export function SPWalletScreen() {
  const [tab, setTab] = useState("txns");
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [wallet, txns, withdrawals] = await Promise.all([
      sp.getWallet(),
      sp.listTransactions({ limit: 50 }).catch(() => []),
      sp.listWithdrawals().catch(() => []),
    ]);
    return { wallet, txns, withdrawals };
  });
  const w = data?.wallet || {};
  const rows = tab === "txns" ? data?.txns || [] : data?.withdrawals || [];

  return (
    <Page title="Wallet" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? <Loader /> : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label="Withdrawable earnings" value={rupees(w.totalEarnings)} />
            <Stat label="Dues to platform" value={rupees(w.dues)} />
            <Stat label="Wallet balance" value={rupees(w.availableBalance)} />
            <Stat label="Credits" value={`${Number(w.credits || 0).toLocaleString("en-IN")}`} />
          </View>
          <Card style={{ marginTop: 12 }}>
            <KeyValue label="Cash collected" value={rupees(w.totalCashCollected)} />
            <KeyValue label="Withdrawn" value={rupees(w.totalWithdrawn)} />
            <KeyValue label="Settled" value={rupees(w.totalSettled)} />
            {w.cashLimit ? <KeyValue label="Cash limit" value={rupees(w.cashLimit)} /> : null}
          </Card>
          <View style={{ gap: 10, marginTop: 12 }}>
            <ListRow icon={Landmark} title="Withdraw earnings" subtitle="To your bank account" onPress={() => router.push("/service-provider/withdraw")} />
            <ListRow icon={Wallet} title="Settle dues" subtitle={w.dues > 0 ? `${rupees(w.dues)} pending` : "Nothing due"} onPress={() => router.push("/service-provider/settlement")} />
            <ListRow icon={Coins} title="Buy credits" subtitle={w.creditRate ? `1 credit = ${rupees(w.creditRate)}` : "Needed to accept jobs"} onPress={() => router.push("/service-provider/credits")} />
          </View>
          <Chips style={{ marginTop: 16 }} value={tab} onChange={setTab} options={[{ value: "txns", label: "Transactions" }, { value: "withdrawals", label: "Withdrawals" }]} />
          <View style={{ gap: 10, marginTop: 12 }}>
            {rows.length === 0 ? <EmptyState title="Nothing here yet" /> : rows.map((t, i) => (
              <Card key={idOf(t) || i}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                  <Text style={{ fontWeight: "700", flex: 1 }} numberOfLines={2}>{tab === "txns" ? t.description || titleCase(t.type) : "Withdrawal"}</Text>
                  <Text style={{ fontWeight: "800", color: tab === "txns" && DEBIT.includes(t.type) ? "#B91C1C" : "#15803D" }}>
                    {tab === "txns" ? `${DEBIT.includes(t.type) ? "−" : "+"}${txnAmount(t)}` : rupees(t.amount)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                  <Text style={{ fontSize: 12, color: SLATE[500] }}>{formatDate(t.createdAt, true)}</Text>
                  {t.status ? <StatusPill status={t.status} /> : null}
                </View>
              </Card>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}

export function SPWithdrawScreen() {
  const [busy, run] = useAction();
  const [f, setF] = useState({ amount: "", accountHolderName: "", accountNumber: "", bankName: "", ifscCode: "", upiId: "" });
  const { data: w } = useLoad(() => sp.getWallet());
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const submit = () => {
    const amount = Number(f.amount);
    if (!(amount >= 1)) return toast.error("Enter a valid amount.");
    if (w && amount > Number(w.totalEarnings || 0)) return toast.error(`You can withdraw up to ${rupees(w.totalEarnings)}.`);
    if (!f.accountHolderName.trim() || !f.accountNumber.trim() || !f.bankName.trim() || !f.ifscCode.trim()) return toast.error("Fill in all bank details.");
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifscCode)) return toast.error("Enter a valid IFSC code.");
    run(async () => {
      await sp.requestWithdrawal({
        amount,
        bankDetails: {
          accountHolderName: f.accountHolderName.trim(),
          accountNumber: f.accountNumber.trim(),
          bankName: f.bankName.trim(),
          ifscCode: f.ifscCode,
          ...(f.upiId.trim() ? { upiId: f.upiId.trim() } : {}),
        },
      });
      router.back();
    }, { success: "Withdrawal requested." });
  };
  return (
    <Page title="Withdraw" subtitle={w ? `Earnings ${rupees(w.totalEarnings)} (minus pending requests)` : undefined} backTo="/service-provider/wallet">
      <Field label="Amount (₹)" value={f.amount} onChangeText={(v) => set("amount")(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
      <Field label="Account holder name" value={f.accountHolderName} onChangeText={set("accountHolderName")} />
      <Field label="Account number" value={f.accountNumber} onChangeText={(v) => set("accountNumber")(v.replace(/\D/g, "").slice(0, 18))} keyboardType="number-pad" />
      <Field label="Bank name" value={f.bankName} onChangeText={set("bankName")} />
      <Field label="IFSC code" value={f.ifscCode} onChangeText={(v) => set("ifscCode")(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))} autoCapitalize="characters" />
      <Field label="UPI ID" value={f.upiId} onChangeText={set("upiId")} autoCapitalize="none" placeholder="Optional" />
      <PrimaryButton title="Request withdrawal" loading={busy} onPress={submit} style={{ marginTop: 8 }} />
    </Page>
  );
}

// Web validatePaymentReference.
function referenceError(ref, method) {
  const r = ref.trim();
  if (r.length < 8 || r.length > 30) return "Reference must be 8 to 30 characters.";
  if (/^(.)\1+$/.test(r)) return "Enter a genuine reference number.";
  if (!/^[a-zA-Z0-9\-_/]+$/.test(r)) return "Use only letters, numbers, hyphens and slashes.";
  if (method === "upi" && /^\d+$/.test(r) && r.length !== 12) return "A numeric UPI UTR is exactly 12 digits.";
  return null;
}

export function SPSettlementScreen() {
  const [busy, run] = useAction();
  const [f, setF] = useState({ method: "upi", reference: "", proof: "", notes: "" });
  const { data, loading, refresh, refreshing } = useLoad(async () => {
    const [wallet, settlements] = await Promise.all([sp.getWallet(), sp.listSettlements().catch(() => [])]);
    return { wallet, settlements };
  });
  const dues = Number(data?.wallet?.dues || 0);
  const rate = Number(data?.wallet?.creditRate) || 10;
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const submit = () => {
    const err = referenceError(f.reference, f.method);
    if (err) return toast.error(err);
    if (!f.proof) return toast.error("Upload the payment screenshot.");
    run(async () => {
      await sp.requestSettlement({
        amount: dues,
        credits: Number((dues / rate).toFixed(2)),
        paymentMethod: f.method,
        paymentReference: f.reference.trim(),
        paymentProof: f.proof,
        notes: f.notes.trim() || undefined,
      });
      setF({ method: "upi", reference: "", proof: "", notes: "" });
      await refresh();
    }, { success: "Settlement submitted for review." });
  };
  return (
    <Page title="Settle dues" backTo="/service-provider/wallet" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? <Loader /> : (
        <>
          <Card>
            <Text style={{ color: SLATE[500] }}>Amount due to the platform</Text>
            <Text style={{ fontSize: 26, fontWeight: "800", marginTop: 4 }}>{rupees(dues)}</Text>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>Commission on jobs paid to you in cash. Pay it, then submit the transaction reference below.</Text>
          </Card>
          {dues > 0 ? (
            <Section title="Payment details">
              <Chips value={f.method} onChange={set("method")} options={[{ value: "upi", label: "UPI" }, { value: "bank_transfer", label: "Bank transfer" }]} />
              <Field style={{ marginTop: 12 }} label={f.method === "upi" ? "UPI reference / UTR" : "Bank transaction / UTR"} value={f.reference} onChangeText={set("reference")} autoCapitalize="characters" />
              <PhotoField label="Payment screenshot" value={f.proof} onChange={set("proof")} />
              <Field label="Notes" value={f.notes} onChangeText={set("notes")} placeholder="Optional" multiline />
              <PrimaryButton title={`Submit ${rupees(dues)} settlement`} loading={busy} onPress={submit} />
            </Section>
          ) : null}
          <Section title="Past settlements">
            {data.settlements.length === 0 ? <EmptyState title="No settlements yet" /> : (
              <View style={{ gap: 10 }}>
                {data.settlements.map((s) => (
                  <ListRow key={idOf(s)} title={rupees(s.amount)} subtitle={[titleCase(s.paymentMethod), s.paymentReference, formatDate(s.createdAt)].filter(Boolean).join(" · ")} badges={<StatusPill status={s.status} />} />
                ))}
              </View>
            )}
          </Section>
        </>
      )}
    </Page>
  );
}

export function SPCreditsScreen() {
  const { user } = useAuth();
  const [buying, setBuying] = useState(null);
  const { data, loading } = useLoad(async () => {
    const [packages, wallet] = await Promise.all([sp.listCreditPackages(), sp.getWallet().catch(() => ({}))]);
    return { packages, wallet };
  });
  const buy = async (pkg) => {
    setBuying(pkg._id);
    try {
      const order = await sp.purchaseCredits(pkg._id);
      const paid = await openRazorpay({
        key: order.key,
        orderId: order.orderId,
        amount: Math.round(Number(order.amount) * 100),
        currency: order.currency || "INR",
        description: `${pkg.creditsAmount} credits`,
        prefill: { name: user?.name, contact: user?.phone, email: user?.email },
      });
      await sp.verifyCredits({ ...paid, packageId: pkg._id });
      toast.success("Credits added.");
      router.back();
    } catch (e) {
      if (!e?.cancelled) toast.error(e?.message || "Payment failed.");
    } finally {
      setBuying(null);
    }
  };
  return (
    <Page title="Buy credits" subtitle={data ? `Balance: ${Number(data.wallet.credits || 0).toLocaleString("en-IN")} credits` : undefined} backTo="/service-provider/wallet">
      {loading && !data ? <Loader /> : data.packages.length === 0 ? <EmptyState icon={Coins} title="No credit packs available" /> : (
        <View style={{ gap: 10 }}>
          {data.packages.map((p) => (
            <Card key={p._id}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "800" }}>{p.name || `${p.creditsAmount} credits`}</Text>
                  <Text style={{ color: SLATE[500], marginTop: 2 }}>{p.creditsAmount} credits</Text>
                </View>
                <PrimaryButton title={rupees(p.price)} loading={buying === p._id} disabled={Boolean(buying)} onPress={() => buy(p)} />
              </View>
            </Card>
          ))}
        </View>
      )}
    </Page>
  );
}
