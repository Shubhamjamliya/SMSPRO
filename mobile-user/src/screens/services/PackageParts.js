// Package card and the sheet that changes the options inside a package (web PremiumCategoryPage).
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { buildCartItem } from "../../api/homeservice";
import { H, HsButton, idOf, SheetHead } from "../../components/services/ui";
import { BottomSheet, Text, toast } from "../../components/ui";
import { defaultPicks, packageLine, packageOf } from "./catalog";

export const Radio = ({ on, color = H.brand, size = 16 }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: on ? color : "#d1d5dc", alignItems: "center", justifyContent: "center" }}>
    {on ? <View style={{ width: size / 2, height: size / 2, borderRadius: size / 4, backgroundColor: color }} /> : null}
  </View>
);

function PackageCard({ pack, count, busy, onAdd, onStep, onEdit }) {
  const off = pack.discountPercentage ? `${pack.discountPercentage}% off *` : "Special Combo *";
  return (
    <View style={styles.card}>
      <Text style={{ fontSize: 10.5, fontWeight: "700", color: "#009966" }}>🏷️ {off}</Text>
      <View style={{ flexDirection: "row", gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "800", color: H.text }}>{pack.title}</Text>
          {pack.rating || pack.reviewCount ? (
            <Text style={{ marginTop: 2, fontSize: 11, color: H.muted }}>
              {pack.rating ? <Text style={{ fontSize: 11, fontWeight: "800", color: H.text }}><Text style={{ fontSize: 11, color: "#f0b100" }}>★</Text> {pack.rating} </Text> : null}
              {pack.reviewCount ? `(${pack.reviewCount} reviews)` : ""}
            </Text>
          ) : null}
          <Text style={{ marginTop: 4, fontWeight: "800", color: H.text }}>
            ₹{pack.price}{"  "}
            {Number(pack.originalPrice) > Number(pack.price) ? <Text style={{ fontSize: 10.5, textDecorationLine: "line-through", color: H.muted }}>₹{pack.originalPrice}</Text> : null}
          </Text>
        </View>
        {count > 0 ? (
          <View style={[styles.stepper, busy && { opacity: 0.6 }]}>
            <Pressable accessibilityLabel="Remove one" hitSlop={8} disabled={busy} onPress={() => onStep(-1)} style={styles.step}><Text style={styles.stepText}>-</Text></Pressable>
            <Text style={{ fontSize: 12, fontWeight: "800", color: "#fff" }}>{count}</Text>
            <Pressable accessibilityLabel="Add one more" hitSlop={8} disabled={busy} onPress={() => onStep(1)} style={styles.step}><Text style={styles.stepText}>+</Text></Pressable>
          </View>
        ) : (
          <HsButton title="Add" outline busy={busy} onPress={onAdd} style={{ height: 28, paddingHorizontal: 14, borderWidth: 2 }} textStyle={{ fontSize: 11, fontWeight: "800" }} />
        )}
      </View>
      {pack.includedItems?.length ? (
        <View style={{ borderTopWidth: 1, borderTopColor: H.border, paddingTop: 10, gap: 2 }}>
          {pack.includedItems.map((item, i) => (
            <Text key={i} style={{ fontSize: 9.5, lineHeight: 13, color: H.sub }}>
              <Text style={{ fontSize: 9.5, fontWeight: "500", color: H.text }}>{item.selectedItemTitle}: </Text>
              {item.selectedItemDescription || item.selectedItemTitle}
            </Text>
          ))}
        </View>
      ) : null}
      {pack.allowUserEdit !== false && pack.includedItems?.length ? (
        <Pressable hitSlop={8} onPress={onEdit} style={{ alignSelf: "flex-start" }}><Text style={{ fontSize: 11, fontWeight: "800", color: H.brand }}>Edit your package</Text></Pressable>
      ) : null}
    </View>
  );
}

function Options({ service, pack, initial, busy, onSave }) {
  const [picks, setPicks] = useState(initial);
  return (
    <>
      <ScrollView contentContainerStyle={{ gap: 24, padding: 24, paddingTop: 16 }}>
        {(service.serviceGroups || []).map((group) => {
          const key = idOf(group);
          const choose = (value) => setPicks((p) => ({ ...p, [key]: value }));
          const skip = picks[key] === "skip" || !picks[key];
          return (
            <View key={key} style={{ gap: 8 }}>
              <Text heading style={{ marginBottom: 4, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: H.sub }}>{group.title}</Text>
              {(group.items || []).map((item) => {
                const on = picks[key] === idOf(item);
                return (
                  <Pressable key={idOf(item)} onPress={() => choose(idOf(item))} style={[styles.option, on && { borderColor: H.brand, backgroundColor: "#FFFBF7" }]}>
                    <Radio on={on} />
                    <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: H.text }}>{item.title}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: H.text }}>₹{item.price}</Text>
                  </Pressable>
                );
              })}
              <Pressable onPress={() => choose("skip")} style={[styles.option, { borderStyle: "dashed", backgroundColor: skip ? "#FEF5F5" : "transparent" }, skip && { borderColor: H.red }]}>
                <Radio on={skip} color={H.red} />
                <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: H.red }}>{`I don't need ${group.title?.toLowerCase() || "this service"}`}</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <HsButton title="Done Customize" busy={busy} onPress={() => onSave(service, pack, picks)} style={{ height: 46, borderRadius: 8 }} textStyle={{ fontSize: 12 }} />
      </View>
    </>
  );
}

/** `edit`: { service, pack, picks? } or null. */
function PackageSheet({ edit, busy, onClose, onSave }) {
  const [shown, setShown] = useState(edit);
  if (edit && edit !== shown) setShown(edit);
  return (
    <BottomSheet visible={Boolean(edit)} onClose={onClose} style={{ borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: "#fff" }}>
      {shown ? (
        <>
          <SheetHead title="Combos Packages" subtitle="Customize individual options inside this combo package" size={16} onClose={onClose} />
          <Options key={`${idOf(shown.service)}-${shown.pack.title}`} service={shown.service} pack={shown.pack} initial={shown.picks || defaultPicks(shown.pack)} busy={busy} onSave={onSave} />
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  stepper: { width: 80, height: 30, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, borderRadius: 10, backgroundColor: H.brand },
  step: { width: 20, alignItems: "center" },
  stepText: { fontSize: 14, lineHeight: 18, fontWeight: "700", color: "#fff" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
});

/** Package cards wired to the cart; a package replaces loose options of the same service. */
export function PackageList({ entries, category, cart, requireLogin }) {
  const [edit, setEdit] = useState(null);
  const lineOf = ({ pack, service }) => cart.linesFor(service.id).find((l) => packageOf(l) === pack.title);
  const put = async ({ service, pack }, picks) => {
    const others = cart.linesFor(service.id).some((l) => packageOf(l) !== pack.title);
    if (others && !(await cart.removeService(service.id))) return false;
    return cart.addLine(pack.title, packageLine(buildCartItem(service, category), service, pack, picks));
  };
  const add = async (entry) => {
    if (requireLogin()) return;
    if (await put(entry, defaultPicks(entry.pack))) toast.success(`${entry.pack.title} added to cart!`);
  };
  const openEdit = (entry) => {
    if (requireLogin()) return;
    const line = lineOf(entry);
    const picks = line && Object.fromEntries((entry.service.serviceGroups || []).map((g) => {
      const value = line.dynamicFields?.find((f) => f.name === `Group: ${g.title}`)?.value;
      return [idOf(g), idOf(g.items?.find((i) => value?.startsWith(i.title))) || "skip"];
    }));
    setEdit({ ...entry, picks, line });
  };
  const save = async (service, pack, picks) => {
    if (edit.line && !(await cart.setCount(edit.line, 0))) return;
    if (await put({ service, pack }, picks)) toast.success(`${pack.title} customization saved!`);
    setEdit(null);
  };
  return (
    <View style={{ gap: 16, marginTop: 32 }}>
      <Text heading style={{ fontSize: 17, fontWeight: "700", color: H.text }}>Packages</Text>
      {entries.map((entry) => {
        const line = lineOf(entry);
        return (
          <PackageCard
            key={entry.pack.title}
            pack={entry.pack}
            count={line?.serviceCount || (line ? 1 : 0)}
            busy={cart.busyId === entry.pack.title}
            onAdd={() => add(entry)}
            onStep={(by) => cart.setCount(line, (line.serviceCount || 1) + by, entry.pack.title)}
            onEdit={() => openEdit(entry)}
          />
        );
      })}
      <PackageSheet edit={edit} busy={Boolean(cart.busyId)} onClose={() => setEdit(null)} onSave={save} />
    </View>
  );
}
