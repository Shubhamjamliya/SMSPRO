// Web construction/user/components/MaterialsSection.jsx (/construction/materials): materials with
// their list price, a basket, and the bar that hands it to checkout.
import { useIsFocused, router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowRight, Layers, Minus, Plus, ShoppingBasket, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import constructionApi, { fullMoney } from "../../api/construction";
import { Bones, PAD, plural, S, SHADOW } from "../../components/construction/ui";
import { useLoad } from "../../components/kit";
import { useFloatingBottom } from "../../components/shell/floating";
import { AppImage, Text, toast, useScopedFont } from "../../components/ui";
import useKeyboardOpen from "../../hooks/useKeyboardOpen";
import { SectionPage } from "./ConstructionHomeScreen";
import { cleanQty, getMaterialCart, qtyProblem, setMaterialCart, stepFor } from "./materialCart";

const toBasket = () => Object.fromEntries(getMaterialCart().map((l) => [l.materialId, String(l.quantity)]));

function MaterialCard({ material, raw, onQty, onStep, onRemove }) {
  const font = useScopedFont("900");
  const inStock = material.inStock !== false;
  const inBasket = raw !== undefined;
  const problem = inBasket ? qtyProblem(material, Number(raw)) : null;
  const specs = (material.specifications || []).slice(0, 3);
  return (
    <View key={inBasket} style={[styles.card, inBasket && { borderColor: "#51a2ff", boxShadow: "0px 0px 0px 2px rgba(81,162,255,0.2)" }]}>
      {material.image ? (
        <AppImage src={material.image} width={400} placeholderType="none" style={{ width: "100%", height: 144, opacity: inStock ? 1 : 0.6 }} />
      ) : (
        <LinearGradient colors={["#eff6ff", "#ffffff"]} style={{ height: 96, alignItems: "center", justifyContent: "center" }}>
          <Layers size={32} color="#51a2ff" />
        </LinearGradient>
      )}
      <View style={{ padding: 16, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
            {material.brandLogo ? <AppImage placeholderType="none" src={material.brandLogo} width={48} contentFit="contain" style={{ width: 16, height: 16, borderRadius: 4 }} /> : null}
            <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 10.5, lineHeight: 15.75, fontWeight: "800", letterSpacing: 0.5, color: "#1447e6", textTransform: "uppercase" }}>{[material.brand, material.category].filter(Boolean).join(" · ")}</Text>
          </View>
          {inStock ? null : <Text style={styles.out}>OUT OF STOCK</Text>}
        </View>
        <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: S[900] }}>{material.name}</Text>
        {material.description ? <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: S[500] }}>{material.description}</Text> : null}
        {specs.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{specs.map((s) => <Text key={s} style={styles.spec}>{s}</Text>)}</View> : null}
        <View style={{ borderTopWidth: 1, borderTopColor: S[100], paddingTop: 12, gap: 12 }}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
              <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: "900", color: S[900] }}>{fullMoney(material.price)}</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: S[500] }}>{material.unit}</Text>
            </View>
            {material.minOrderQty > 1 ? <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] }}>Minimum {material.minOrderQty}</Text> : null}
          </View>
          {!inStock ? (
            <View style={[styles.add, { backgroundColor: S[100] }]}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: S[400] }}>Unavailable</Text></View>
          ) : !inBasket ? (
            <Pressable accessibilityRole="button" onPress={() => onQty(String(Math.max(material.minOrderQty || 1, 1)))} style={({ pressed }) => [styles.add, pressed && { opacity: 0.85 }]}>
              <Plus size={16} color="#fff" />
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: "#fff" }}>Add to request</Text>
            </Pressable>
          ) : (
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable accessibilityLabel="Decrease quantity" onPress={() => onStep(-1)} style={styles.step}><Minus size={16} color={S[700]} /></Pressable>
                <TextInput value={raw} onChangeText={(v) => onQty(cleanQty(v))} keyboardType="decimal-pad" selectTextOnFocus accessibilityLabel={`Quantity of ${material.name}`} style={[styles.qty, font, problem && { borderColor: "#ffa2a2" }]} />
                <Pressable accessibilityLabel="Increase quantity" onPress={() => onStep(1)} style={styles.step}><Plus size={16} color={S[700]} /></Pressable>
                <Pressable accessibilityLabel="Remove from request" onPress={onRemove} style={[styles.step, { borderWidth: 0 }]}><X size={16} color={S[400]} /></Pressable>
              </View>
              <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: problem ? "#e7000b" : S[500] }}>{problem || `≈ ${fullMoney(material.price * Number(raw))}`}</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const Dashed = ({ children }) => <View style={styles.dashed}>{children}</View>;

export default function MaterialsScreen() {
  const { data, loading, error, reload, refresh, refreshing } = useLoad(() => constructionApi.getMaterials(), []);
  const [category, setCategory] = useState("All");
  const [basket, setBasket] = useState(toBasket); // { id: typed quantity }
  const bottom = useFloatingBottom(96);
  const keyboard = useKeyboardOpen();
  const focused = useIsFocused();
  // Checkout may have changed the cart; pick it up when this page shows again.
  const [wasFocused, setWasFocused] = useState(true);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused) setBasket(toBasket());
  }

  const materials = data || [];
  const categories = ["All", ...new Set(materials.map((m) => m.category).filter(Boolean))];
  const lines = materials.filter((m) => basket[m._id] !== undefined).map((material) => ({ material, qty: Number(basket[material._id]) }));
  const total = lines.reduce((sum, { material, qty }) => sum + (qty > 0 ? material.price * qty : 0), 0);

  useEffect(() => {
    if (focused) setMaterialCart(basket);
  }, [basket, focused]);

  const setQty = (m, raw) => setBasket((b) => ({ ...b, [m._id]: raw }));
  const remove = (m) => setBasket((b) => {
    const rest = { ...b };
    delete rest[m._id];
    return rest;
  });
  const step = (m, dir) => {
    const next = (Number(basket[m._id]) || 0) + dir * stepFor(m);
    if (next <= 0) remove(m);
    else setQty(m, String(next));
  };
  const checkout = () => {
    const bad = lines.map(({ material, qty }) => ({ material, problem: qtyProblem(material, qty) })).find((l) => l.problem);
    if (bad) toast.error(`${bad.material.name}: ${bad.problem}`);
    else router.push("/construction/materials/checkout");
  };

  const bar = lines.length && !keyboard ? (
    <Pressable accessibilityRole="button" onPress={checkout} style={[styles.bar, { bottom }]}>
      <ShoppingBasket size={20} color="#8ec5ff" />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: "#fff" }}>{plural(lines.length, "material")} selected</Text>
        <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[300] }}>≈ {fullMoney(total)} at list price</Text>
      </View>
      <Text style={{ fontSize: 12, fontWeight: "900", color: "#fff" }}>Review & send</Text>
      <ArrowRight size={16} color="#fff" />
    </Pressable>
  ) : null;

  return (
    <SectionPage section="materials" overlay={bar} contentStyle={lines.length ? { paddingBottom: bottom + 84 } : null} onRefresh={refresh} refreshing={refreshing}>
      {(query) => {
        if (loading) return <Bones height={288} radius={32} gap={16} />;
        if (error && !data) {
          return (
            <Dashed>
              <Text style={{ fontSize: 14, fontWeight: "700", color: S[800] }}>{"We couldn't load the materials"}</Text>
              <Pressable onPress={reload} style={{ marginTop: 16, borderRadius: 24, backgroundColor: S[900], paddingHorizontal: 20, paddingVertical: 10 }}>
                <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "900", color: "#fff" }}>Try again</Text>
              </Pressable>
            </Dashed>
          );
        }
        const visible = materials.filter((m) => (category === "All" || m.category === category) && (!query || [m.name, m.brand, m.category, m.description].some((v) => v?.toLowerCase().includes(query))));
        return (
          <View style={{ gap: 20 }}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Layers size={20} color="#155dfc" />
                <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "900", color: S[900] }}>Material Services</Text>
              </View>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] }}>{"Add what you need and send a quote request — we'll confirm the final price and delivery."}</Text>
            </View>
            {!materials.length ? (
              <Dashed>
                <Layers size={40} color={S[300]} />
                <Text heading style={{ marginTop: 12, fontSize: 18, lineHeight: 28, fontWeight: "900", color: S[900] }}>No materials listed yet</Text>
                <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 19.5, color: S[500], textAlign: "center" }}>We are adding cement, steel, tiles and more. Please check back soon.</Text>
              </Dashed>
            ) : (
              <>
                {categories.length > 2 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: 8, paddingHorizontal: PAD, paddingBottom: 4 }}>
                    {categories.map((c) => {
                      const on = c === category;
                      return (
                        <Pressable key={`${c}-${on}`} onPress={() => setCategory(c)} style={[styles.chip, on && { borderColor: "#155dfc", backgroundColor: "#155dfc" }]}>
                          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: on ? "#fff" : S[700] }}>{c}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
                {visible.length ? (
                  <View style={{ gap: 16 }}>
                    {visible.map((m) => <MaterialCard key={m._id} material={m} raw={basket[m._id]} onQty={(v) => setQty(m, v)} onStep={(d) => step(m, d)} onRemove={() => remove(m)} />)}
                  </View>
                ) : (
                  <Dashed>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: S[800] }}>No materials match</Text>
                    <Text style={{ marginTop: 4, fontSize: 12, color: S[500] }}>Try another category or clear the search.</Text>
                  </Dashed>
                )}
              </>
            )}
          </View>
        );
      }}
    </SectionPage>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 32, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", overflow: "hidden", ...SHADOW.sm },
  out: { borderRadius: 999, backgroundColor: "#fef2f2", paddingHorizontal: 8, paddingVertical: 2, fontSize: 10, lineHeight: 15, fontWeight: "800", color: "#c10007" },
  spec: { borderRadius: 8, backgroundColor: S[100], paddingHorizontal: 8, paddingVertical: 2, fontSize: 10.5, lineHeight: 15.75, fontWeight: "700", color: S[600] },
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14, backgroundColor: "#155dfc", paddingVertical: 10 },
  step: { width: 36, height: 36, borderRadius: 14, borderWidth: 1, borderColor: S[300], alignItems: "center", justifyContent: "center" },
  qty: { flex: 1, height: 36, borderRadius: 14, borderWidth: 1, borderColor: S[300], paddingVertical: 0, paddingHorizontal: 8, textAlign: "center", fontSize: 14, color: S[900] },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 6 },
  dashed: { alignItems: "center", borderRadius: 32, borderWidth: 1, borderStyle: "dashed", borderColor: S[300], backgroundColor: "#fff", padding: 32 },
  bar: { position: "absolute", left: PAD, right: PAD, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 24, backgroundColor: S[900], paddingHorizontal: 16, paddingVertical: 14, boxShadow: "0px 20px 25px -5px rgba(15,23,43,0.25), 0px 8px 10px -6px rgba(15,23,43,0.25)" },
});
