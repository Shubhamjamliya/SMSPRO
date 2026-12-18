// Web ManageAddresses (/services/manage-addresses): the Home Services address book.
import { EllipsisVertical, MapPin, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { useAction, useLoad } from "../../components/kit";
import AddressSheet from "../../components/services/AddressSheet";
import { H, HsHeader, idOf, LoadError } from "../../components/services/ui";
import { Screen, Text, toast } from "../../components/ui";

const PURPLE = "#9810fa";

const problem = (a) => {
  if (!a.addressLine1 || a.addressLine1.length < 5) return "Address location is too short";
  if (!a.city || a.city.length < 2) return "City name is required";
  if (!a.state || a.state.length < 2) return "State is required";
  if (!/^\d{6}$/.test(a.pincode || "")) return "Invalid Pincode format";
  return null;
};

const Chip = ({ children, green }) => (
  <View style={[styles.chip, green && { backgroundColor: "#E4F8EA" }]}><Text style={{ fontSize: 11, lineHeight: 15, fontWeight: "700", textTransform: "uppercase", color: green ? "#008236" : H.sub }}>{children}</Text></View>
);

const MenuRow = ({ Icon, label, color, ink = color, strong, onPress }) => (
  <Pressable accessibilityRole="menuitem" onPress={onPress} style={({ pressed }) => [styles.menuRow, strong && { borderTopWidth: 1, borderTopColor: H.border }, pressed && { backgroundColor: "#eef0f3" }]}>
    <Icon size={15} color={color} />
    <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: strong ? "600" : "400", color: ink }}>{label}</Text>
  </Pressable>
);

export default function ServicesAddressesScreen() {
  const { data, setData, loading, refreshing, refresh, error } = useLoad(async () => (await hs.getProfile())?.user?.addresses || []);
  const [menu, setMenu] = useState(null);
  const [sheet, setSheet] = useState(null); // {address?} while open
  const [busy, run] = useAction();
  const list = data || [];

  // The server replaces the whole list, so every change sends all of it.
  const save = (addresses, success, errorFallback) => run(async () => {
    const res = await hs.updateProfile({ addresses });
    setData(res?.user?.addresses || addresses);
    setSheet(null);
  }, { success, errorFallback });

  const onSave = (place) => {
    const wrong = problem(place);
    if (wrong) return toast.error(wrong);
    const old = sheet?.address;
    const next = { ...place, type: old?.type || "home", isDefault: old ? Boolean(old.isDefault) : list.length === 0 };
    return old
      ? save(list.map((a) => (idOf(a) === idOf(old) ? { ...a, ...next } : a)), "Address updated!", "Failed to save address")
      : save([...list, next], "Address added!", "Failed to save address");
  };
  const pick = (fn) => () => {
    setMenu(null);
    fn();
  };

  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="Manage Addresses" box={0} size={19} />
      {error && !data ? <LoadError text="Failed to load addresses" onRetry={refresh} /> : (
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 15, paddingBottom: 160 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}>
          {menu ? <Pressable accessibilityLabel="Close menu" onPress={() => setMenu(null)} style={StyleSheet.absoluteFill} /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 11 }}>
            <Text heading style={{ fontSize: 13, lineHeight: 19, fontWeight: "600", textTransform: "uppercase", color: H.sub }}>Saved Addresses</Text>
            <Pressable accessibilityRole="button" hitSlop={8} disabled={busy || !data} onPress={() => setSheet({})} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Plus size={15} color={PURPLE} />
              <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: "700", color: PURPLE }}>Add Address</Text>
            </Pressable>
          </View>
          {loading && !data ? (
            <View style={{ alignItems: "center", gap: 11, paddingVertical: 37 }}>
              <ActivityIndicator size="large" color={PURPLE} />
              <Text style={{ fontSize: 13, color: H.sub }}>Loading your addresses...</Text>
            </View>
          ) : list.length === 0 ? (
            <View style={styles.empty}>
              <MapPin size={45} color={H.sub} />
              <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: "500", color: H.sub }}>No saved addresses yet</Text>
            </View>
          ) : null}
          <View style={{ gap: 15, opacity: busy ? 0.6 : 1 }}>
            {list.map((a, i) => {
              const id = idOf(a) || String(i);
              const open = menu === id;
              return (
                <View key={id} style={[styles.card, open && { zIndex: 10 }]}>
                  <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
                    <Chip>{a.type || "HOME"}</Chip>
                    {a.isDefault ? <Chip green>Default</Chip> : null}
                  </View>
                  <Text style={{ marginBottom: 8, fontSize: 13, lineHeight: 21, fontWeight: "500", color: H.text }}>{[a.addressLine2, a.addressLine1].filter(Boolean).join(", ")}</Text>
                  <Text style={{ fontSize: 11, lineHeight: 15, color: H.sub }}>{a.city}, {a.state} - {a.pincode}</Text>
                  <Pressable accessibilityLabel="Address options" hitSlop={6} disabled={busy} onPress={() => setMenu(open ? null : id)} style={styles.dots}><EllipsisVertical size={19} color={H.sub} /></Pressable>
                  {open ? (
                    <View style={styles.menu}>
                      <MenuRow Icon={Pencil} label="Edit" color={H.sub} ink={H.text} onPress={pick(() => setSheet({ address: a }))} />
                      <MenuRow Icon={Trash2} label="Delete" color="#e7000b" onPress={pick(() => save(list.filter((x) => x !== a), "Address deleted successfully!", "Failed to delete address"))} />
                      {a.isDefault ? null : <MenuRow Icon={MapPin} label="Set Default" color="#009689" strong onPress={pick(() => save(list.map((x) => ({ ...x, isDefault: x === a })), "Default address updated!", "Failed to update default address"))} />}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
      <AddressSheet visible={Boolean(sheet)} onClose={() => setSheet(null)} initial={sheet?.address} busy={busy} onSave={onSave} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: "center", gap: 8, paddingVertical: 37, borderRadius: 8, borderWidth: 2, borderStyle: "dashed", borderColor: H.border, backgroundColor: H.card },
  card: { padding: 15, paddingRight: 60, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: "#EAECEF" },
  dots: { position: "absolute", top: 15, right: 15, width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  menu: { position: "absolute", top: 45, right: 15, minWidth: 125, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, boxShadow: "0px 10px 15px rgba(0,0,0,0.1)", zIndex: 10 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 15, paddingVertical: 9 },
});
