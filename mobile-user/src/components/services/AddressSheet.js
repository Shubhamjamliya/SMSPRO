// "Confirm Location" (web AddressSelectionModal): pin on the map, search, saved addresses and the
// house number. Used by checkout and by the address book.
import { ArrowLeft, Bookmark, Briefcase, House, MapPin, Search, X } from "lucide-react-native";
import { useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { getPlaceDetails, reverseGeocode } from "../../api/places";
import usePlacePredictions from "../../hooks/usePlacePredictions";
import { locateMe } from "../../lib/locate";
import { errorMessage, useAction } from "../kit";
import { LocateButton, PickupMap } from "../taxi/TaxiMaps";
import { BottomSheet, Text, toast, useScopedFont } from "../ui";
import { H, HsButton, idOf } from "./ui";

export const KINDS = { home: House, work: Briefcase, other: Bookmark };

/** A place from the map or search as the address the Home Services server keeps. */
const toAddress = (p) => ({ addressLine1: p.address, city: p.city || "", state: p.state || "", pincode: p.pincode || "", lat: p.lat, lng: p.lng });

const Label = ({ children }) => <Text style={styles.label}>{children}</Text>;

function Picker({ initial, saved, onSave, busy, title }) {
  const font = useScopedFont("500");
  const map = useRef(null);
  const scrollRef = useRef(null);
  const searchTop = useRef(0);
  const [place, setPlace] = useState(initial?.addressLine1 ? initial : null);
  const [query, setQuery] = useState("");
  const [typing, setTyping] = useState(false);
  const [house, setHouse] = useState(initial?.addressLine2 || "");
  const [working, run] = useAction();
  const bias = place?.lat ? { lat: place.lat, lng: place.lng } : undefined;
  const { rows, searching } = usePlacePredictions(query, typing, bias);

  const take = (p) => {
    setPlace((old) => ({ type: old?.type, ...toAddress(p) }));
    setQuery(p.address);
    setTyping(false);
    Keyboard.dismiss();
  };
  // With the keyboard open only the top of the sheet is visible; keep the suggestions there.
  const raiseSearch = () => setTimeout(() => scrollRef.current?.scrollTo({ y: searchTop.current - 12, animated: true }), 250);
  const choose = (row) => run(async () => {
    const p = await getPlaceDetails(row.placeId);
    if (p?.lat == null) throw new Error("Could not load that place. Try another.");
    take({ ...p, address: p.address || row.description });
    map.current?.moveTo(p);
  });
  const drop = (point) => run(async () => {
    const p = await reverseGeocode(point.lat, point.lng);
    if (p?.address) take({ ...p, ...point });
  });
  const locate = async () => {
    try {
      const here = await locateMe();
      map.current?.moveTo(here);
      await drop(here);
    } catch (err) {
      toast.error(errorMessage(err, "Could not get your location."));
    }
  };

  return (
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32 }}>
      <View style={styles.banner}>
        <MapPin size={20} color={H.brand} style={{ marginTop: 2 }} />
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontWeight: "600", color: H.brand }}>Set Delivery Location</Text>
          <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 19.5, color: H.sub }}>Place the pin accurately on the map to help the professional find you easily.</Text>
        </View>
      </View>
      <View>
        <View style={styles.map}>
          <PickupMap ref={map} initial={place?.lat ? { lat: place.lat, lng: place.lng } : undefined} onMove={drop} pin={<View pointerEvents="none" style={styles.pin}><MapPin size={36} color={H.brand} fill="#fff" /></View>} />
          <LocateButton onPress={locate} busy={working} style={{ bottom: 12, right: 12 }} />
        </View>
        {place?.addressLine1 ? <Text style={styles.picked}>📍 <Text style={{ fontSize: 12, fontWeight: "700", color: H.text }}>{place.addressLine1}</Text></Text> : null}
      </View>
      <View onLayout={(e) => { searchTop.current = e.nativeEvent.layout.y; }}>
        <Label>Pinpoint your Address</Label>
        <View style={styles.field}>
          <Search size={16} color={H.muted} />
          <TextInput value={query} onFocus={raiseSearch} onChangeText={(t) => { setQuery(t); setTyping(true); }} placeholder="Search for area, street name..." placeholderTextColor={H.muted} autoCorrect={false} style={[styles.input, font]} />
          {searching || working ? <ActivityIndicator size="small" color={H.brand} /> : query ? <Pressable accessibilityLabel="Clear" hitSlop={10} onPress={() => setQuery("")}><X size={16} color={H.muted} /></Pressable> : null}
        </View>
        {typing && rows.length ? (
          <View style={styles.rows}>
            {rows.slice(0, 5).map((r) => (
              <Pressable key={r.placeId} onPress={() => choose(r)} style={{ flexDirection: "row", gap: 10, padding: 12 }}>
                <MapPin size={14} color={H.brand} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: H.text }}>{r.mainText || r.description}</Text>
                  {r.secondaryText ? <Text numberOfLines={1} style={{ fontSize: 11, color: H.sub }}>{r.secondaryText}</Text> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      {saved?.length ? (
        <View style={{ gap: 10 }}>
          <Label>Choose from Saved Addresses</Label>
          {saved.map((a, i) => {
            const Icon = KINDS[a.type] || House;
            return (
              <Pressable key={idOf(a) || i} disabled={busy} onPress={() => onSave(a, true)} style={({ pressed }) => [styles.saved, pressed && { opacity: 0.8 }]}>
                <View style={styles.savedIcon}><Icon size={16} color={H.brand} /></View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", gap: 8, marginBottom: 2 }}>
                    <Text style={styles.kind}>{a.type || "Home"}</Text>
                    {a.isDefault ? <Text style={[styles.kind, { color: "#008236", backgroundColor: "#f0fdf4" }]}>Default</Text> : null}
                  </View>
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: H.text }}>{a.addressLine2 ? `${a.addressLine2}, ` : ""}{a.addressLine1}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 10, color: H.sub }}>{[a.city, a.state].filter(Boolean).join(", ")}{a.pincode ? ` - ${a.pincode}` : ""}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View>
        <Label>House / Flat / Office No. (Optional)</Label>
        <View style={styles.field}>
          <House size={16} color={H.muted} />
          <TextInput value={house} onChangeText={setHouse} placeholder="e.g. Flat 101, Sunshine Tower" placeholderTextColor={H.muted} style={[styles.input, font]} />
        </View>
      </View>
      <HsButton title={title} busy={busy} disabled={!place?.addressLine1 || working} onPress={() => onSave({ ...place, addressLine2: house.trim() })} style={{ height: 46, marginTop: 8, borderRadius: 14 }} textStyle={{ fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" }} />
    </ScrollView>
  );
}

/** `onSave(address, wasSaved)`. */
export default function AddressSheet({ visible, onClose, title = "Confirm Location", action = "Verify & Save Address", ...props }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ height: "88%", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: H.card }}>
      <View style={styles.head}>
        <Pressable accessibilityLabel="Go back" hitSlop={8} onPress={onClose}><ArrowLeft size={20} color={H.text} /></Pressable>
        <Text heading style={{ flex: 1, fontSize: 20, lineHeight: 28, fontWeight: "700", color: H.text }}>{title}</Text>
        <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose}><X size={20} color={H.text} /></Pressable>
      </View>
      <Picker {...props} title={action} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: H.border },
  banner: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: "#FED9BF", backgroundColor: "#FFF3EA" },
  map: { height: 250, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: H.border, backgroundColor: "#eef1f5" },
  pin: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", paddingBottom: 36 },
  picked: { marginTop: 8, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#f9fafb", fontSize: 12, lineHeight: 17, color: H.sub },
  label: { marginBottom: 6, marginLeft: 4, fontSize: 10, lineHeight: 15, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase", color: H.muted },
  field: { height: 46, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  input: { flex: 1, height: 44, paddingVertical: 0, fontSize: 14, color: H.text },
  rows: { marginTop: 6, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  saved: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  savedIcon: { width: 32, height: 32, marginTop: 2, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF3EA" },
  kind: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: "hidden", backgroundColor: "#FFF3EA", fontSize: 9, lineHeight: 12, fontWeight: "800", textTransform: "uppercase", color: H.brand },
});
