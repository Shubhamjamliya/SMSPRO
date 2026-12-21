// Pocket building blocks: WeekSelector, DetailRow, status styling for wallet transactions,
// WalletTopupSheet (components/WalletTopupPopup.jsx) and DepositCashSheet (components/DepositPopup.jsx).
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { ArrowLeft, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, Copy, CreditCard, Landmark, ShieldCheck, Upload, Wallet, XCircle } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import {
  createDepositOrder,
  createTopupOrder,
  getDepositSettings,
  getProfile,
  getWallet,
  submitManualDeposit,
  verifyDeposit,
  verifyTopup,
} from "../api/delivery";
import useCompanyName from "../hooks/useCompanyName";
import assetUrl from "../lib/assetUrl";
import { appendFile, pickImage } from "../lib/media";
import { openRazorpay } from "../lib/razorpay";
import { colors } from "../theme/tokens";
import { SLATE, Sheet, Text, errorMessage, rupees, toast } from "./kit";

export const POCKET_BG = "#f6e9dc";

// ---------- Weeks ----------

const startOfWeek = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
};
export const weekRangeOf = (date = new Date()) => {
  const start = startOfWeek(date);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};
const fmtDay = (d) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

/** This week / Last week pills, prev/next week arrows and the date range (web WeekSelector). */
export function WeekSelector({ range, onChange }) {
  const thisWeek = weekRangeOf(new Date());
  const isThis = range.start.toDateString() === thisWeek.start.toDateString();
  const shift = (days) => {
    const d = new Date(range.start);
    d.setDate(d.getDate() + days);
    if (d > new Date()) return;
    onChange(weekRangeOf(d));
  };
  const lastWeek = () => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    onChange(weekRangeOf(d));
  };
  return (
    <View style={{ marginBottom: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
        <Pressable onPress={() => onChange(thisWeek)} style={[styles.pill, isThis && styles.pillOn]}>
          <Text style={[styles.pillText, isThis && { color: "#7C2D12" }]}>This week</Text>
        </Pressable>
        <Pressable onPress={lastWeek} style={styles.pill}>
          <Text style={styles.pillText}>Last week</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 }}>
        <Pressable onPress={() => shift(-7)} hitSlop={8} style={styles.arrow} accessibilityLabel="Previous week">
          <ChevronLeft size={18} color={SLATE[600]} />
        </Pressable>
        <View style={{ flex: 1, height: 1, backgroundColor: SLATE[300] }} />
        <Text style={{ fontSize: 17, fontWeight: "600", color: SLATE[500] }}>{`${fmtDay(range.start)} - ${fmtDay(range.end)}`}</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: SLATE[300] }} />
        <Pressable onPress={() => shift(7)} hitSlop={8} style={[styles.arrow, isThis && { opacity: 0.3 }]} disabled={isThis} accessibilityLabel="Next week">
          <ChevronRight size={18} color={SLATE[600]} />
        </Pressable>
      </View>
    </View>
  );
}

export function DetailRow({ label, value, subLabel, last }) {
  return (
    <View style={[{ paddingVertical: 16, flexDirection: "row", alignItems: "flex-start" }, !last && { borderBottomWidth: 1, borderBottomColor: SLATE[100] }]}>
      <View style={{ flex: 1, paddingRight: 16 }}>
        <Text style={{ fontSize: 14, fontWeight: "600", color: SLATE[800] }}>{label}</Text>
        {subLabel ? <Text style={{ fontSize: 10, color: SLATE[400], marginTop: 2, lineHeight: 14 }}>{subLabel}</Text> : null}
      </View>
      <Text style={{ fontSize: 14, fontWeight: "700" }}>{value}</Text>
    </View>
  );
}

export const txStatus = (status) => {
  switch (String(status || "").toLowerCase()) {
    case "completed":
    case "approved":
      return { icon: CheckCircle2, fg: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0" };
    case "pending":
      return { icon: Clock, fg: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" };
    case "denied":
    case "rejected":
      return { icon: XCircle, fg: "#DC2626", bg: "#FEF2F2", border: "#FECACA" };
    default:
      return { icon: Clock, fg: SLATE[600], bg: SLATE[50], border: SLATE[200] };
  }
};

export const txDate = (value, opts = { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString("en-IN", opts);
};

/** Wallet transactions of one type (GET /wallet?type=...). */
export const getTransactions = async (type, limit = 100) => (await getWallet({ type, limit }))?.wallet?.transactions || [];

const prefill = async () => {
  try {
    const p = (await getProfile()) || {};
    return { name: p.name || "", email: p.email || "", contact: String(p.phone || "").replace(/\D/g, "").slice(-10) };
  } catch {
    return {};
  }
};

// ---------- Wallet top-up ----------

const PRESETS = [200, 500, 1000, 2000];

export function WalletTopupSheet({ open, onClose, onSuccess, pocketBalance = 0, minWalletToReceiveOrders = 0, shortfall = 0 }) {
  const companyName = useCompanyName();
  const suggested = Number(shortfall) > 0 ? Math.ceil(shortfall) : Number(minWalletToReceiveOrders) > 0 ? Math.ceil(minWalletToReceiveOrders) : 500;
  const [amount, setAmount] = useState(String(suggested));
  const [stage, setStage] = useState("");

  useEffect(() => {
    if (open) setAmount(String(suggested));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = Number(amount);
  const canSubmit = Number.isFinite(value) && value >= 1 && !stage;

  const pay = async () => {
    if (!canSubmit) return toast.error("Enter an amount of at least ₹1");
    try {
      setStage("creating");
      const order = await createTopupOrder(value);
      const rp = order?.razorpay;
      if (!rp?.orderId || !rp?.key) throw new Error("Payment gateway not ready. Please try again.");
      setStage("processing");
      const res = await openRazorpay({
        key: rp.key,
        orderId: rp.orderId,
        amount: rp.amount,
        currency: rp.currency || "INR",
        name: companyName,
        description: `Wallet deposit - ₹${value.toFixed(2)}`,
        prefill: await prefill(),
      });
      const verified = await verifyTopup({
        razorpay_order_id: res.razorpay_order_id,
        razorpay_payment_id: res.razorpay_payment_id,
        razorpay_signature: res.razorpay_signature,
        amount: value,
      });
      toast.success(`₹${value.toFixed(2)} added to your wallet`);
      onSuccess?.(verified?.wallet);
      onClose?.();
    } catch (err) {
      if (!err?.cancelled) toast.error(errorMessage(err, "Failed to create payment"));
    } finally {
      setStage("");
    }
    return undefined;
  };

  const presets = [suggested, ...PRESETS.filter((v) => v !== suggested)].slice(0, 4);

  return (
    <Sheet visible={open} onClose={onClose} title="Deposit to wallet">
      <Text style={{ fontSize: 11, fontWeight: "600", color: SLATE[400], letterSpacing: 1.5, marginBottom: 16 }}>
        CURRENT BALANCE {rupees(pocketBalance)}
      </Text>
      {Number(minWalletToReceiveOrders) > 0 ? (
        <View style={{ borderRadius: 16, backgroundColor: "#F0F9FF", padding: 14, marginBottom: 16 }}>
          <Text style={{ fontSize: 14, color: "#0C4A6E", lineHeight: 20 }}>
            Keep at least <Text style={{ fontWeight: "800", color: "#0C4A6E" }}>₹{Number(minWalletToReceiveOrders).toFixed(0)}</Text> in your wallet to receive orders.
            {Number(shortfall) > 0 ? <Text style={{ color: "#0C4A6E" }}> Add <Text style={{ fontWeight: "800", color: "#0C4A6E" }}>₹{Number(shortfall).toFixed(0)}</Text> more to start taking jobs.</Text> : null}
          </Text>
        </View>
      ) : null}
      <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginBottom: 8 }}>AMOUNT</Text>
      <View style={styles.amountBox}>
        <Text style={{ fontWeight: "700", color: SLATE[500], fontSize: 18 }}>₹</Text>
        <TextInput value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="0" style={styles.amountInput} cursorColor={colors.primary} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        {presets.map((p) => (
          <Pressable key={p} onPress={() => setAmount(String(p))} style={[styles.preset, Number(amount) === p && { backgroundColor: "#000" }]}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: Number(amount) === p ? "#fff" : SLATE[700] }}>₹{p}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={pay} disabled={!canSubmit} style={[styles.payBtn, !canSubmit && { opacity: 0.5 }]}>
        {stage ? <ActivityIndicator size="small" color="#fff" /> : null}
        <Wallet size={16} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "700" }}>{stage === "processing" ? "Processing…" : stage === "creating" ? "Creating payment…" : "Deposit now"}</Text>
      </Pressable>
    </Sheet>
  );
}

// ---------- Cash deposit (settle cash in hand) ----------

const METHOD_NAMES = { admin_bank: "Bank Transfer", admin_upi: "UPI Payment", admin_qr: "QR Code Scan" };

function CopyRow({ label, value, mono }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <View style={styles.copyRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400] }}>{label.toUpperCase()}</Text>
        <Text style={{ fontSize: 13, fontWeight: "800", fontFamily: mono ? "monospace" : undefined }}>{value}</Text>
      </View>
      <Pressable
        onPress={async () => {
          await Clipboard.setStringAsync(String(value));
          setCopied(true);
          toast.success(`${label} copied to clipboard!`);
          setTimeout(() => setCopied(false), 2000);
        }}
        style={styles.copyBtn}
        accessibilityLabel={`Copy ${label}`}
      >
        {copied ? <Check size={14} color="#16A34A" /> : <Copy size={14} color={SLATE[500]} />}
      </Pressable>
    </View>
  );
}

export function DepositCashSheet({ open, onClose, onSuccess, cashInHand = 0 }) {
  const companyName = useCompanyName();
  const [step, setStep] = useState(1);
  const [tab, setTab] = useState("bank");
  const [proof, setProof] = useState(null);
  const [busy, setBusy] = useState("");
  const [wallet, setWallet] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const amount = Number(cashInHand) || 0;

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setStep(1);
    setProof(null);
    setLoading(true);
    Promise.all([getWallet().catch(() => null), getDepositSettings().catch(() => null)])
      .then(([w, s]) => {
        if (!active) return;
        setWallet(w?.wallet || null);
        setSettings(s || null);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [open]);

  const tabs = useMemo(() => {
    const s = settings || {};
    return [
      s.bankAccountNumber ? ["bank", "Bank"] : null,
      s.upiId ? ["upi", "UPI"] : null,
      s.qrCodeUrl ? ["qr", "QR"] : null,
    ].filter(Boolean);
  }, [settings]);

  useEffect(() => {
    if (tabs.length && !tabs.some(([k]) => k === tab)) setTab(tabs[0][0]);
  }, [tabs]); // eslint-disable-line react-hooks/exhaustive-deps

  const payOnline = async () => {
    try {
      setBusy("online");
      const order = await createDepositOrder(amount);
      const rp = order?.razorpay;
      if (!rp?.orderId || !rp?.key) throw new Error("Payment gateway not ready. Please try again.");
      const res = await openRazorpay({
        key: rp.key,
        orderId: rp.orderId,
        amount: rp.amount,
        currency: rp.currency || "INR",
        name: companyName,
        description: `Cash limit deposit - ₹${amount.toFixed(2)}`,
        prefill: await prefill(),
      });
      await verifyDeposit({ razorpay_order_id: res.razorpay_order_id, razorpay_payment_id: res.razorpay_payment_id, razorpay_signature: res.razorpay_signature, amount });
      toast.success(`Deposit of ₹${amount.toFixed(2)} successful. Available limit updated.`);
      onSuccess?.();
    } catch (err) {
      if (!err?.cancelled) toast.error(errorMessage(err, "Failed to create payment"));
    } finally {
      setBusy("");
    }
  };

  const pickProof = async () => {
    try {
      const file = await pickImage("gallery", { key: "paymentProof" });
      if (file) {
        setProof(file);
        toast.success("Receipt image selected successfully");
      }
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const submitManual = async () => {
    if (!proof) return toast.error("Please upload payment receipt image as proof");
    try {
      setBusy("manual");
      const form = new FormData();
      form.append("amount", amount.toString());
      form.append("depositType", tab === "bank" ? "admin_bank" : tab === "upi" ? "admin_upi" : "admin_qr");
      appendFile(form, "paymentProof", proof);
      await submitManualDeposit(form);
      toast.success("Deposit proof submitted successfully! Awaiting Admin approval.");
      onSuccess?.();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to submit deposit request"));
    } finally {
      setBusy("");
    }
    return undefined;
  };

  const pending = wallet?.pendingManualDeposit;

  return (
    <Sheet visible={open} onClose={onClose} title="Deposit Cash Limit" maxHeight="94%">
      <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginBottom: 16 }}>CHOOSE SETTLEMENT METHOD</Text>
      {loading ? (
        <View style={{ alignItems: "center", padding: 40 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 10 }}>Loading wallet balance...</Text>
        </View>
      ) : pending ? (
        <View>
          <View style={[styles.box, { backgroundColor: "rgba(255,251,235,0.75)", borderColor: "rgba(253,230,138,0.6)", alignItems: "center" }]}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
              <Clock size={24} color="#D97706" />
            </View>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>Request Under Audit</Text>
            <Text style={{ fontSize: 10, color: SLATE[500], fontWeight: "700", letterSpacing: 1, marginTop: 4 }}>STATUS: PENDING APPROVAL</Text>
            <View style={{ alignSelf: "stretch", borderTopWidth: 1, borderStyle: "dashed", borderTopColor: SLATE[200], marginVertical: 16 }} />
            <View style={{ alignSelf: "stretch", gap: 8 }}>
              {[
                ["Deposited Amount:", rupees(pending.amount)],
                ["Payment Mode:", METHOD_NAMES[pending.depositType] || pending.depositType],
                ["Date Submitted:", txDate(pending.createdAt)],
              ].map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ fontSize: 12, color: SLATE[600], fontWeight: "600" }}>{k}</Text>
                  <Text style={{ fontSize: 12, fontWeight: "800" }}>{v}</Text>
                </View>
              ))}
            </View>
          </View>
          <Text style={[styles.box, { fontSize: 12, color: SLATE[500], lineHeight: 18 }]}>
            You already have a pending deposit request. Please wait while the admin verifies your proof and approves the settlement. You can make new deposits after this request is processed.
          </Text>
        </View>
      ) : amount <= 0 ? (
        <View style={{ alignItems: "center", padding: 24, gap: 10 }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#FFEDD5", alignItems: "center", justifyContent: "center" }}>
            <ShieldCheck size={24} color={colors.primary} />
          </View>
          <Text style={{ fontWeight: "700", fontSize: 16 }}>No Outstanding Balance</Text>
          <Text style={{ fontSize: 12, color: SLATE[500], textAlign: "center", maxWidth: 240 }}>Your Cash in Hand is ₹0.00. No deposits are required at this moment.</Text>
        </View>
      ) : step === 1 ? (
        <View style={{ gap: 16 }}>
          <View style={[styles.box, { backgroundColor: SLATE[50], alignItems: "center" }]}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,106,0,0.1)", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
              <Wallet size={20} color={colors.primary} />
            </View>
            <Text style={{ fontSize: 11, color: SLATE[500], letterSpacing: 1.5 }}>AMOUNT TO DEPOSIT</Text>
            <Text style={{ fontSize: 30, fontWeight: "700", marginTop: 4 }}>₹{amount.toFixed(2)}</Text>
          </View>
          <Text style={{ fontSize: 10, color: SLATE[400], lineHeight: 15 }}>* The deposit amount matches exactly your total Cash in Hand and cannot be changed.</Text>
          <Pressable onPress={() => setStep(2)} style={styles.payBtn}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>Proceed to Pay</Text>
          </Pressable>
        </View>
      ) : step === 2 ? (
        <View style={{ gap: 12 }}>
          <Pressable onPress={() => setStep(1)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ArrowLeft size={16} color={SLATE[600]} />
            <Text style={{ fontWeight: "600", fontSize: 16 }}>Select Settlement Mode</Text>
          </Pressable>
          <Pressable onPress={payOnline} disabled={Boolean(busy)} style={styles.mode}>
            <View style={[styles.modeIcon, { backgroundColor: "#FFF7ED" }]}>
              {busy === "online" ? <ActivityIndicator size="small" color={colors.primary} /> : <CreditCard size={20} color={colors.primary} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "600" }}>Online Payment</Text>
              <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2 }}>Settle instantly using UPI, Credit/Debit cards, or Netbanking.</Text>
            </View>
          </Pressable>
          {tabs.length ? (
            <Pressable onPress={() => setStep(3)} disabled={Boolean(busy)} style={styles.mode}>
              <View style={[styles.modeIcon, { backgroundColor: "#EFF6FF" }]}>
                <Landmark size={20} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "600" }}>Admin Details</Text>
                <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2 }}>Bank Transfer, UPI ID or scan QR code and upload deposit proof.</Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <Pressable onPress={() => setStep(2)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ArrowLeft size={16} color={SLATE[600]} />
            <Text style={{ fontWeight: "700", fontSize: 16 }}>Pay ₹{amount.toFixed(2)} to admin</Text>
          </Pressable>
          <View style={{ flexDirection: "row", backgroundColor: SLATE[100], borderRadius: 12, padding: 4 }}>
            {tabs.map(([key, label]) => (
              <Pressable key={key} onPress={() => setTab(key)} style={[{ flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: "center" }, tab === key && { backgroundColor: "#fff" }]}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tab === key ? SLATE[900] : SLATE[500] }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {tab === "bank" ? (
            <View style={styles.box}>
              <CopyRow label="Bank Name" value={settings?.bankName} />
              <CopyRow label="Account Holder" value={settings?.bankAccountHolder} />
              <CopyRow label="Account Number" value={settings?.bankAccountNumber} mono />
              <CopyRow label="IFSC Code" value={settings?.bankIfscCode} mono />
            </View>
          ) : tab === "upi" ? (
            <View style={styles.box}>
              <CopyRow label="Admin UPI ID" value={settings?.upiId} mono />
            </View>
          ) : (
            <View style={[styles.box, { alignItems: "center" }]}>
              <Image source={{ uri: assetUrl(settings?.qrCodeUrl) }} style={{ width: 200, height: 200 }} contentFit="contain" />
              <Text style={{ fontSize: 10, color: SLATE[500], fontWeight: "700", marginTop: 8, textAlign: "center" }}>Scan with any UPI app and pay the exact amount</Text>
            </View>
          )}
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[500], letterSpacing: 1 }}>UPLOAD PAYMENT PROOF</Text>
          <Pressable onPress={pickProof} style={styles.upload}>
            {proof ? <Image source={{ uri: proof.uri }} style={{ width: 56, height: 56, borderRadius: 8 }} /> : <Upload size={20} color={SLATE[500]} />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: "700" }}>{proof ? "Replace receipt image" : "Upload transaction screenshot"}</Text>
              <Text style={{ fontSize: 10, color: SLATE[400] }}>JPG, PNG up to 5MB</Text>
            </View>
          </Pressable>
          <Pressable onPress={submitManual} disabled={Boolean(busy) || !proof} style={[styles.payBtn, (!proof || busy) && { opacity: 0.5 }]}>
            {busy === "manual" ? <ActivityIndicator size="small" color="#fff" /> : null}
            <Text style={{ color: "#fff", fontWeight: "700" }}>Submit for approval</Text>
          </Pressable>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pill: { height: 40, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  pillOn: { backgroundColor: "#FFF7ED", borderColor: "#FED7AA" },
  pillText: { fontSize: 12, fontWeight: "500", color: SLATE[700] },
  arrow: { padding: 4, borderRadius: 999, backgroundColor: "#fff" },
  amountBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: SLATE[200], borderRadius: 12, paddingHorizontal: 14 },
  amountInput: { flex: 1, height: 50, fontSize: 18, fontWeight: "900", color: SLATE[900] },
  preset: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: SLATE[100] },
  payBtn: { marginTop: 18, height: 48, borderRadius: 12, backgroundColor: colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: "0px 8px 16px -8px rgba(249,115,22,0.5)" },
  box: { borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], padding: 16, marginBottom: 12 },
  mode: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], padding: 14 },
  modeIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  copyRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  copyBtn: { padding: 8, borderRadius: 8, backgroundColor: SLATE[50] },
  upload: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: SLATE[300], padding: 14 },
});
