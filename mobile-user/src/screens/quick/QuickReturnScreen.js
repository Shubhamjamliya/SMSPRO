// Return request (web quickCommerce/user/pages/ReturnRequestPage.jsx).
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, Minus, Package, Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import quick from "../../api/quick";
import { useLoad } from "../../components/kit";
import { ReturnWindowBanner, useNow } from "../../components/quick/OrderExtras";
import { inputFont, Screen, Text, toast } from "../../components/ui";
import { tw } from "../../theme/tokens";
import { countdown, itemStateText, liveEligibility, returnRows } from "./returns";

const REASONS = ["Received wrong item", "Item damaged or defective", "Quality not as expected", "Missing items in package", "Changed my mind", "Other"];
const METHODS = [["wallet", "Wallet", "Instant credit to app wallet"], ["upi", "UPI", "Refund to your UPI ID"], ["bank", "Bank", "Refund to bank account"]];
const until = (iso) => {
  const date = new Date(iso || NaN);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};
const Kicker = ({ children }) => <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 1.2, color: tw.slate500 }}>{children}</Text>;

function ItemRow({ item, count, onToggle, onCount }) {
  const on = count > 0;
  const can = item.returnEligible;
  const max = Math.max(1, item.remainingReturnableQuantity);
  const dim = can ? tw.slate900 : tw.slate400;
  return (
    <View style={[styles.item, !can && { backgroundColor: "rgba(248,250,252,0.7)" }, on && { borderColor: "#ffb900", backgroundColor: "rgba(255,251,235,0.5)" }]}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !can }} disabled={!can} onPress={onToggle} style={{ flexDirection: "row", gap: 12, padding: 12 }}>
        <View style={[styles.check, !can && { borderColor: tw.slate200, backgroundColor: tw.slate100 }, on && { borderColor: "#fe9a00", backgroundColor: "#fe9a00" }]}>{on ? <Check size={12} color="#ffffff" /> : null}</View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: dim }}>{item.name}<Text style={{ fontSize: 14, fontWeight: "600", color: tw.slate400 }}> x{item.quantity || 1}</Text></Text>
          {item.variantName ? <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: tw.slate500 }}>{item.variantName}</Text> : null}
          {item.headerName ? <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "600", letterSpacing: 0.3, color: tw.slate400 }}>{item.headerName.toUpperCase()}</Text> : null}
          {can ? (
            <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#009966" }}>
              Returnable until {until(item.returnEligibleUntil)}<Text style={{ fontSize: 12, color: tw.slate400 }}> · {countdown(item.remainingSeconds)} left</Text>
            </Text>
          ) : <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "600", color: tw.slate400 }}>{itemStateText(item)}</Text>}
          {item.returnedQuantity > 0 ? <Text style={{ marginTop: 2, fontSize: 11, color: tw.slate400 }}>{item.returnedQuantity} already returned</Text> : null}
        </View>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: dim }}>₹{item.price * (item.quantity || 1)}</Text>
      </Pressable>
      {on && max > 1 ? (
        <View style={styles.quantity}>
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tw.slate600 }}>Quantity to return</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Return one less" hitSlop={8} disabled={count <= 1} onPress={() => onCount(count - 1)} style={[styles.round, count <= 1 && { opacity: 0.4 }]}><Minus size={12} color={tw.slate900} /></Pressable>
          <Text style={{ width: 24, textAlign: "center", fontSize: 14, fontWeight: "700", color: tw.slate900 }}>{count}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Return one more" hitSlop={8} disabled={count >= max} onPress={() => onCount(count + 1)} style={[styles.round, count >= max && { opacity: 0.4 }]}><Plus size={12} color={tw.slate900} /></Pressable>
        </View>
      ) : null}
    </View>
  );
}

function problemWith({ method, upi, bank }) {
  if (method === "upi") {
    if (!upi) return "UPI ID is required for UPI refund";
    if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upi)) return "Invalid UPI ID format";
  }
  if (method === "bank") {
    const name = bank.accountHolderName.trim();
    if (!name || !bank.accountNumber || !bank.ifscCode) return "Complete bank details are required";
    if (name.length < 2) return "Account holder name must contain only letters and spaces";
    if (!/^\d{9,18}$/.test(bank.accountNumber)) return "Account number must be 9 to 18 digits";
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bank.ifscCode)) return "Invalid IFSC code format";
  }
  return null;
}

export default function QuickReturnScreen() {
  const { id } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { data: order, loading } = useLoad(async () => (await quick.getOrder(id))?.result || null, [id]);
  const now = useNow(true);
  const [counts, setCounts] = useState({});
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [method, setMethod] = useState("wallet");
  const [upi, setUpi] = useState("");
  const [bank, setBank] = useState({ accountHolderName: "", accountNumber: "", ifscCode: "" });
  const [busy, setBusy] = useState(false);

  const eligibility = useMemo(() => liveEligibility(order?.returnEligibility, now), [order, now]);
  const rows = useMemo(() => returnRows(order?.items, eligibility), [order, eligibility]);
  const can = Boolean(eligibility?.canReturn) && rows.some((r) => r.returnEligible);
  // An item whose window closed while the page was open is no longer part of the request.
  const chosen = rows.filter((r) => r.returnEligible && counts[r.lineKey] > 0);
  const setCount = (key, n) => setCounts((old) => ({ ...old, [key]: n }));
  const backToOrder = () => router.dismissTo(`/quick/orders/${id}`);

  const submit = async () => {
    const why = reason === "Other" ? other.trim() : reason;
    if (!chosen.length) return toast.error("Select at least one item to return");
    if (why.length < 3) return toast.error("Please provide a return reason (min 3 characters)");
    const problem = problemWith({ method, upi, bank });
    if (problem) return toast.error(problem);
    setBusy(true);
    try {
      await quick.createReturn(id, {
        reason: why,
        refundMethod: method,
        payoutDetails: method === "upi" ? { upiId: upi } : method === "bank" ? { ...bank, accountHolderName: bank.accountHolderName.trim() } : {},
        items: chosen.map((r) => ({ itemId: r.lineKey, quantity: counts[r.lineKey] })),
      });
      toast.success("Return request submitted");
      backToOrder();
    } catch (err) {
      toast.error(err?.message || "Failed to submit return request");
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  if (loading && !order) return <Screen background="#ffffff" style={{ alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color={tw.red500} /></Screen>;
  const field = (value, onChangeText, placeholder, props) => (
    <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={tw.slate400} autoCorrect={false} style={[inputFont, styles.input]} {...props} />
  );
  return (
    <Screen background="#ffffff">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 112 + insets.bottom }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={backToOrder} style={{ padding: 8 }}><ArrowLeft size={20} color={tw.slate900} /></Pressable>
            <View>
              <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>Return items</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: tw.slate500 }}>Order #{order?.orderId || id}</Text>
            </View>
          </View>
          <ReturnWindowBanner eligibility={order?.returnEligibility} deliveredAt={order?.returnEligibility?.deliveredAt || order?.deliveryState?.deliveredAt} />
          {can ? null : (
            <View style={styles.none}><Text style={{ fontSize: 14, lineHeight: 20, color: tw.slate600 }}>No items on this order are currently returnable. Return windows are set per product category and may close at different times.</Text></View>
          )}
          <View style={styles.box}>
            <Kicker>SELECT ITEMS</Kicker>
            <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate500 }}>Each item has its own return window based on its category.</Text>
            {rows.length ? rows.map((item) => (
              <ItemRow
                key={item.lineKey}
                item={item}
                count={counts[item.lineKey] || 0}
                onToggle={() => setCount(item.lineKey, counts[item.lineKey] ? 0 : Math.max(1, item.remainingReturnableQuantity))}
                onCount={(n) => setCount(item.lineKey, n)}
              />
            )) : <Text style={{ fontSize: 14, color: tw.slate500 }}>No returnable items found on this order.</Text>}
          </View>
          <View pointerEvents={can ? "auto" : "none"} style={[styles.box, !can && { opacity: 0.6 }]}>
            <Kicker>REASON</Kicker>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {REASONS.map((r) => (
                <Pressable key={r} accessibilityRole="radio" accessibilityState={{ selected: r === reason }} onPress={() => setReason(r)} style={[styles.reason, r === reason && { borderColor: tw.slate900, backgroundColor: tw.slate900 }]}>
                  <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: r === reason ? "#ffffff" : tw.slate600 }}>{r}</Text>
                </Pressable>
              ))}
            </View>
            {reason === "Other" ? field(other, setOther, "Describe the issue...", { multiline: true, style: [inputFont, styles.input, { minHeight: 80, textAlignVertical: "top" }] }) : null}
          </View>
          <View pointerEvents={can ? "auto" : "none"} style={[styles.box, !can && { opacity: 0.6 }]}>
            <Kicker>REFUND METHOD</Kicker>
            {METHODS.map(([key, label, text]) => (
              <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: key === method }} onPress={() => setMethod(key)} style={[styles.method, key === method && { borderColor: "#fe9a00", backgroundColor: "#fffbeb" }]}>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.slate900 }}>{label}</Text>
                <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate500 }}>{text}</Text>
              </Pressable>
            ))}
            {method === "upi" ? field(upi, (v) => setUpi(v.replace(/\s/g, "")), "UPI ID (e.g. name@upi)", { maxLength: 100, autoCapitalize: "none" }) : null}
            {method === "bank" ? (
              <View style={{ gap: 8 }}>
                {field(bank.accountHolderName, (v) => setBank((b) => ({ ...b, accountHolderName: v.replace(/[^a-zA-Z\s]/g, "") })), "Account holder name", { maxLength: 50 })}
                {field(bank.accountNumber, (v) => setBank((b) => ({ ...b, accountNumber: v.replace(/\D/g, "") })), "Account number", { maxLength: 18, keyboardType: "number-pad" })}
                {field(bank.ifscCode, (v) => setBank((b) => ({ ...b, ifscCode: v.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() })), "IFSC code", { maxLength: 11, autoCapitalize: "characters" })}
              </View>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" disabled={busy || !can} onPress={submit} style={[styles.submit, (busy || !can) && { opacity: 0.5 }]}>
            {busy ? <ActivityIndicator size="small" color="#ffffff" /> : <Package size={16} color="#ffffff" />}
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}>{busy ? "Submitting..." : "Submit return request"}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  none: { borderRadius: 24, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, padding: 16 },
  box: { borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", padding: 16, gap: 12 },
  item: { borderRadius: 14, borderWidth: 1, borderColor: tw.slate100 },
  check: { width: 20, height: 20, marginTop: 2, borderRadius: 8, borderWidth: 1, borderColor: tw.slate300, alignItems: "center", justifyContent: "center" },
  quantity: { flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: "rgba(254,230,133,0.6)", paddingHorizontal: 12, paddingVertical: 8 },
  round: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, alignItems: "center", justifyContent: "center" },
  reason: { borderRadius: 999, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 12, paddingVertical: 6 },
  method: { borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 16, paddingVertical: 12 },
  input: { borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: tw.slate900 },
  submit: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, backgroundColor: tw.red600 },
});
