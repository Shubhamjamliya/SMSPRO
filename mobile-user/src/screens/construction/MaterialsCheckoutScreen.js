// Web construction/user/pages/MaterialsCheckout.jsx: review the basket, add the delivery details
// and send the request. Nothing is charged here; the office quotes the final price.
import { router } from "expo-router";
import { Minus, Plus, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import constructionApi from "../../api/construction";
import SiteFields, { siteProblem } from "../../components/construction/SiteFields";
import { ConPage, FormButton, G, Input, Row } from "../../components/construction/ui";
import { EMPTY_SITE, useCustomerAutofill } from "../../components/construction/useCustomerAutofill";
import { rupees, useAction, useLoad } from "../../components/kit";
import { Text, toast, useScopedFont } from "../../components/ui";
import { goTo } from "../../navigation/back";
import { cleanQty, clearMaterialCart, getMaterialCart, setMaterialCart, stepFor } from "./materialCart";

const BACK = "/construction/materials";
const body = { paddingTop: 20 };
const H1 = ({ children }) => <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "600", color: G[900] }}>{children}</Text>;

function Line({ material, raw, onQty, onStep, onRemove }) {
  const font = useScopedFont("400");
  const problem = material.inStock === false ? "Out of stock — remove to continue" : Number(raw) < (material.minOrderQty || 0) ? `Minimum ${material.minOrderQty}` : "";
  return (
    <View style={styles.line}>
      <View>
        <Text style={{ lineHeight: 20, fontWeight: "500", color: G[900] }}>{material.name}</Text>
        <Text style={{ fontSize: 12, lineHeight: 16, color: G[500] }}>{[material.brand, material.category].filter(Boolean).join(" · ")} · {rupees(material.price)} {material.unit}</Text>
        {problem ? <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#e7000b" }}>{problem}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
        <Pressable hitSlop={4} accessibilityLabel="Decrease quantity" onPress={() => onStep(-1)} style={styles.step}><Minus size={14} color={G[600]} /></Pressable>
        <TextInput value={String(raw)} onChangeText={(v) => onQty(cleanQty(v))} keyboardType="decimal-pad" selectTextOnFocus accessibilityLabel={`Quantity of ${material.name}`} style={[styles.qty, font]} />
        <Pressable hitSlop={4} accessibilityLabel="Increase quantity" onPress={() => onStep(1)} style={styles.step}><Plus size={14} color={G[600]} /></Pressable>
        <Pressable hitSlop={4} accessibilityLabel={`Remove ${material.name}`} onPress={onRemove} style={[styles.step, { borderWidth: 0 }]}><X size={14} color={G[400]} /></Pressable>
      </View>
    </View>
  );
}

export default function MaterialsCheckoutScreen() {
  const { data, loading, error, reload } = useLoad(() => constructionApi.getMaterials(), []);
  const [cart, setCart] = useState(() => Object.fromEntries(getMaterialCart().map((l) => [l.materialId, l.quantity])));
  const [info, setInfo] = useState(EMPTY_SITE);
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState(null);
  const [busy, run] = useAction();
  const scroll = useRef(null);
  const fieldsTop = useRef(0);
  useCustomerAutofill(setInfo);

  // An emptied quantity box keeps its line here so it can be retyped.
  const lines = (data || []).filter((m) => cart[m._id] !== undefined).map((material) => ({ material, qty: Number(cart[material._id]) }));
  const total = lines.reduce((sum, { material, qty }) => sum + material.price * (qty || 0), 0);

  useEffect(() => {
    if (data && !sent) setMaterialCart(cart);
  }, [cart, data, sent]);

  const setQty = (m, v) => setCart((c) => ({ ...c, [m._id]: v }));
  const remove = (m) => setCart((c) => {
    const rest = { ...c };
    delete rest[m._id];
    return rest;
  });
  const step = (m, dir) => {
    const next = (Number(cart[m._id]) || 0) + dir * stepFor(m);
    if (next <= 0) remove(m);
    else setQty(m, next);
  };

  const submit = () => {
    const bad = lines.find(({ material, qty }) => material.inStock === false || !(qty > 0) || qty < (material.minOrderQty || 0));
    if (bad) {
      toast.error(bad.material.inStock === false ? `"${bad.material.name}" is out of stock right now` : `"${bad.material.name}": minimum ${bad.material.minOrderQty || 1}`);
      return;
    }
    const problem = !info.name.trim() || !info.phone.trim()
      ? "Please enter your name and contact phone number."
      : !info.city.trim() ? "Please enter the delivery city." : siteProblem(info, "delivery");
    if (problem) {
      toast.error(problem);
      scroll.current?.scrollTo({ y: Math.max(0, fieldsTop.current - 12), animated: true });
      return;
    }
    run(async () => {
      try {
        const request = await constructionApi.createMaterialRequest({
          contact: { name: info.name.trim(), phone: info.phone.trim() },
          delivery: { city: info.city.trim(), address: info.address.trim(), landmark: info.landmark.trim(), state: info.state.trim(), pincode: info.pincode.trim() },
          notes: notes.trim(),
          items: lines.map(({ material, qty }) => ({ materialId: material._id, quantity: qty })),
        });
        clearMaterialCart();
        setSent(request);
      } catch (err) {
        reload(); // an item may have been removed or gone out of stock
        throw err;
      }
    }, { errorFallback: "Could not send your request. Please try again." });
  };

  if (sent) {
    return (
      <ConPage key="sent" nav={false} title="Request sent" backTo={BACK} contentStyle={body}>
        <H1>Request {`#${String(sent._id).slice(-6).toUpperCase()}`} received</H1>
        <Text style={{ marginTop: 8, lineHeight: 20, color: G[600] }}>Our team will review it and send you a quotation with the transport and any other charges.</Text>
        <View style={styles.summary}>
          <Row label="Materials" value={String(sent.items?.length || 0)} />
          <Row strong label="Estimated total (list price)" value={rupees(sent.estimatedTotal)} style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: G[200] }} />
        </View>
        <Text style={[styles.note, { marginTop: 8 }]}>This is an estimate at list price. The final price includes delivery and is confirmed in the quotation.</Text>
        <FormButton title="Track this request" onPress={() => router.replace(`/construction/material-requests/${sent._id}`)} style={{ marginTop: 20 }} />
        <FormButton outline title="Back to materials" onPress={() => goTo(BACK)} style={{ marginTop: 12 }} />
      </ConPage>
    );
  }
  const failed = Boolean(error) && !data;
  if (loading || failed || !lines.length) {
    return (
      <ConPage nav={false} title="Review & send" backTo={BACK} contentStyle={body}>
        {loading ? <Text style={{ color: G[500] }}>Loading…</Text> : (
          <>
            <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: G[900] }}>{failed ? "Could not load materials" : "Your request is empty"}</Text>
            <Text style={{ marginTop: 4, lineHeight: 20, color: G[500] }}>{failed ? "Please go back and try again." : "Add materials to your request from the Materials section first."}</Text>
            <FormButton title="Browse materials" onPress={() => goTo(BACK)} style={{ marginTop: 16, alignSelf: "flex-start" }} />
          </>
        )}
      </ConPage>
    );
  }

  return (
    <ConPage key="form" nav={false} title="Review & send" backTo={BACK} scrollRef={scroll} contentStyle={{ ...body, gap: 20 }}>
      <View>
        <H1>Your request</H1>
        <Text style={{ marginTop: 4, lineHeight: 20, color: G[500] }}>Check the materials and quantities, then add your delivery details.</Text>
      </View>
      <View style={{ borderRadius: 8, borderWidth: 1, borderColor: G[200], overflow: "hidden" }}>
        {lines.map(({ material }) => (
          <Line key={material._id} material={material} raw={cart[material._id]} onQty={(v) => setQty(material, v)} onStep={(d) => step(material, d)} onRemove={() => remove(material)} />
        ))}
        <View style={styles.sum}>
          <Text style={{ fontWeight: "600", color: G[700] }}>Estimated total (list price)</Text>
          <Text style={{ fontWeight: "700", color: G[900] }}>{rupees(total)}</Text>
        </View>
      </View>
      <Text style={styles.note}>This is an estimate at list price. Transport and any other charges are added by our team in the quotation.</Text>
      <View onLayout={(e) => { fieldsTop.current = e.nativeEvent.layout.y; }} style={{ gap: 16 }}>
        <SiteFields words="delivery" info={info} setInfo={setInfo} disabled={busy} />
      </View>
      <Input label="Notes" multiline placeholder="Anything else we should know (optional)" value={notes} onChangeText={setNotes} />
      <FormButton busy={busy} title={busy ? "Sending…" : "Send request"} onPress={submit} />
    </ConPage>
  );
}

const styles = StyleSheet.create({
  line: { gap: 10, padding: 12, borderBottomWidth: 1, borderBottomColor: G[200] },
  step: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: G[300], alignItems: "center", justifyContent: "center" },
  qty: { width: 64, height: 32, borderRadius: 8, borderWidth: 1, borderColor: G[300], backgroundColor: "#fff", paddingVertical: 0, paddingHorizontal: 4, textAlign: "center", fontSize: 14, color: G[900] },
  sum: { flexDirection: "row", justifyContent: "space-between", backgroundColor: G[50], padding: 12 },
  note: { fontSize: 12, lineHeight: 16, color: G[500] },
  summary: { marginTop: 16, borderRadius: 8, borderWidth: 1, borderColor: G[200], backgroundColor: G[50], padding: 16 },
});
