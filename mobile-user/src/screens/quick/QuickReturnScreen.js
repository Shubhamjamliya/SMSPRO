// Web ReturnRequestPage (/quick/orders/:id/return): pick returnable items and quantities, a
// reason and the refund method. The order detail already carries each line's return
// eligibility (lineKey, returnEligible, remainingReturnableQuantity). Not ported: photo upload.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Minus, Plus } from "lucide-react-native";
import { Text } from "../../components/ui";
import { Card, Chips, EmptyState, Field, Loader, Page, PrimaryButton, Section, SLATE, rupees, useAction, useLoad } from "../../components/kit";
import quick from "../../api/quick";

const REASONS = ["Received wrong item", "Item damaged or defective", "Quality not as expected", "Missing items in package", "Changed my mind", "Other"];

export default function QuickReturnScreen() {
  const { id } = useLocalSearchParams();
  const { data: o, loading } = useLoad(async () => (await quick.getOrder(id))?.result, [id]);
  const [qty, setQty] = useState({});
  const [reason, setReason] = useState(REASONS[0]);
  const [other, setOther] = useState("");
  const [method, setMethod] = useState("wallet");
  const [upi, setUpi] = useState("");
  const [bank, setBank] = useState({ accountHolderName: "", accountNumber: "", ifscCode: "" });
  const [busy, run] = useAction();

  const lines = (o?.items || []).filter((it) => it.returnEligible && Number(it.remainingReturnableQuantity) > 0 && it.lineKey);
  const chosen = Object.entries(qty).filter(([, n]) => n > 0);

  const bump = (it, d) =>
    setQty((q) => ({ ...q, [it.lineKey]: Math.max(0, Math.min(Number(it.remainingReturnableQuantity), (q[it.lineKey] || 0) + d)) }));

  const submit = () =>
    run(
      async () => {
        const text = reason === "Other" ? other.trim() : reason;
        if (!chosen.length) throw new Error("Select at least one item to return.");
        if (text.length < 3) throw new Error("Please describe the reason.");
        let payoutDetails = {};
        if (method === "upi") {
          if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upi.trim())) throw new Error("Enter a valid UPI ID.");
          payoutDetails = { upiId: upi.trim() };
        }
        if (method === "bank") {
          const b = { ...bank, ifscCode: bank.ifscCode.trim().toUpperCase() };
          if (!/^[a-zA-Z\s]{2,50}$/.test(b.accountHolderName.trim())) throw new Error("Enter the account holder name (letters only).");
          if (!/^\d{9,18}$/.test(b.accountNumber.trim())) throw new Error("Account number must be 9 to 18 digits.");
          if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(b.ifscCode)) throw new Error("Enter a valid IFSC code.");
          payoutDetails = { accountHolderName: b.accountHolderName.trim(), accountNumber: b.accountNumber.trim(), ifscCode: b.ifscCode };
        }
        await quick.createReturn(id, {
          reason: text,
          refundMethod: method,
          payoutDetails,
          items: chosen.map(([itemId, quantity]) => ({ itemId, quantity })),
        });
        router.replace(`/quick/orders/${id}`);
      },
      { success: "Return request submitted." },
    );

  return (
    <Page title="Return items" backTo={`/quick/orders/${id}`} footer={lines.length ? <PrimaryButton title="Submit return" loading={busy} onPress={submit} /> : null}>
      {loading && !o ? (
        <Loader />
      ) : lines.length === 0 ? (
        <EmptyState title="Nothing to return" detail="No items on this order can be returned right now." />
      ) : (
        <>
          <Section title="Items" style={{ marginTop: 0 }}>
            <View style={{ gap: 10 }}>
              {lines.map((it) => (
                <Card key={it.lineKey} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: SLATE[900] }}>{it.name}{it.variantName ? ` (${it.variantName})` : ""}</Text>
                    <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>
                      {rupees(it.price)} · up to {it.remainingReturnableQuantity}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Pressable hitSlop={6} onPress={() => bump(it, -1)}><Minus size={18} color={SLATE[700]} /></Pressable>
                    <Text style={{ fontWeight: "800", minWidth: 16, textAlign: "center" }}>{qty[it.lineKey] || 0}</Text>
                    <Pressable hitSlop={6} onPress={() => bump(it, 1)}><Plus size={18} color={SLATE[700]} /></Pressable>
                  </View>
                </Card>
              ))}
            </View>
          </Section>
          <Section title="Reason">
            <View style={{ gap: 8 }}>
              {REASONS.map((r) => (
                <Card key={r} onPress={() => setReason(r)} style={r === reason ? { borderColor: "#0C831F", borderWidth: 2 } : null}>
                  <Text style={{ color: SLATE[900] }}>{r}</Text>
                </Card>
              ))}
            </View>
            {reason === "Other" ? <Field placeholder="Tell us what went wrong" value={other} onChangeText={setOther} multiline style={{ marginTop: 10 }} /> : null}
          </Section>
          <Section title="Refund to">
            <Chips value={method} onChange={setMethod} options={[{ value: "wallet", label: "Wallet" }, { value: "upi", label: "UPI" }, { value: "bank", label: "Bank account" }]} />
            {method === "upi" ? <Field label="UPI ID" value={upi} onChangeText={setUpi} autoCapitalize="none" style={{ marginTop: 10 }} /> : null}
            {method === "bank" ? (
              <View style={{ marginTop: 10 }}>
                <Field label="Account holder name" value={bank.accountHolderName} onChangeText={(v) => setBank((b) => ({ ...b, accountHolderName: v }))} />
                <Field label="Account number" value={bank.accountNumber} keyboardType="number-pad" onChangeText={(v) => setBank((b) => ({ ...b, accountNumber: v.replace(/\D/g, "") }))} />
                <Field label="IFSC code" value={bank.ifscCode} autoCapitalize="characters" onChangeText={(v) => setBank((b) => ({ ...b, ifscCode: v }))} />
              </View>
            ) : null}
          </Section>
        </>
      )}
    </Page>
  );
}
