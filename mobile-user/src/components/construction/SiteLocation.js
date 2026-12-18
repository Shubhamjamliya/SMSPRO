// Where the site is (web construction/shared/SiteLocationPicker.jsx): search suggestions, the map
// with a pin to tap or drag, and the pinned address.
// Searching and the current location work without the map; so the address never has to be typed blind.
import * as Location from "expo-location";
import { MapPin } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, View } from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { getPlaceDetails, reverseGeocode } from "../../api/places";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import usePlacePredictions from "../../hooks/usePlacePredictions";
import { NoMap } from "../taxi/TaxiMaps";
import { Text, toast, useScopedFont } from "../ui";
import { G, SHADOW } from "./ui";
import { hasPin as isPinned } from "./useCustomerAutofill";

const INDORE = { lat: 22.7196, lng: 75.8577 };
const region = (p, delta) => ({ latitude: Number(p.lat), longitude: Number(p.lng), latitudeDelta: delta, longitudeDelta: delta });

export default function SiteLocation({ value, onPick, disabled }) {
  const font = useScopedFont("400");
  const map = useRef(null);
  // null = show the pinned address; text = being typed
  const [query, setQuery] = useState(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const pinned = isPinned(value);
  const { rows } = usePlacePredictions(query || "", query != null, pinned ? { lat: Number(value.lat), lng: Number(value.lng) } : undefined);

  useEffect(() => {
    if (pinned) map.current?.animateToRegion(region(value, 0.005), 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the pin only
  }, [pinned, value?.lat, value?.lng]);

  const placeAt = async (lat, lng) => {
    setBusy(true);
    const place = await reverseGeocode(lat, lng).catch(() => null);
    setBusy(false);
    setQuery(null);
    onPick({ address: "", city: "", area: "", state: "", pincode: "", ...place, lat, lng });
  };

  const choose = async (row) => {
    Keyboard.dismiss();
    setBusy(true);
    try {
      const place = await getPlaceDetails(row.placeId);
      if (place?.lat == null) throw new Error("No position");
      const address = place.address || row.description;
      setQuery(null);
      onPick({ ...place, address: row.mainText && !address.startsWith(row.mainText) ? `${row.mainText}, ${address}` : address });
    } catch {
      toast.error("Could not load that address. Try another.");
    } finally {
      setBusy(false);
    }
  };

  const locate = async () => {
    setBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        toast.error("Location access is blocked. Allow it in the phone's settings, or search for the address.");
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await placeAt(coords.latitude, coords.longitude);
      if (coords.latitude < 6 || coords.latitude > 38 || coords.longitude < 68 || coords.longitude > 98) {
        toast.warning("That location looks outside India. Drag the pin to the right place.");
      } else if (coords.accuracy > 500) {
        toast.warning(`Your device gave only an approximate location (about ${Math.round(coords.accuracy)} m off). Drag the pin to the exact spot.`);
      }
    } catch {
      toast.error("We could not find your location. Search for the address instead.");
    } finally {
      setBusy(false);
    }
  };

  const search = (
    <>
      <TextInput
        value={query ?? value?.address ?? ""}
        onChangeText={setQuery}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selection={focused ? undefined : { start: 0, end: 0 }} // a long address shows its beginning
        editable={!disabled}
        autoCorrect={false}
        selectTextOnFocus
        placeholder="Search the site address, area or landmark"
        placeholderTextColor={G[400]}
        accessibilityLabel="Search the address"
        style={[styles.input, font]}
      />
      {rows.length ? (
        <View style={styles.rows}>
          {rows.slice(0, 5).map((r) => (
            <Pressable key={r.placeId} onPress={() => choose(r)} style={styles.row}>
              <MapPin size={14} color={G[400]} style={{ marginTop: 2 }} />
              <Text numberOfLines={2} style={{ flex: 1, fontSize: 13, lineHeight: 18, color: G[500] }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: G[900] }}>{r.mainText || r.description}</Text>
                {r.secondaryText ? `  ${r.secondaryText}` : ""}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </>
  );

  const mapBox = (
    <View pointerEvents={disabled ? "none" : "auto"} style={styles.map}>
      {GOOGLE_MAPS_API_KEY ? (
        <MapView
          ref={map}
          provider={PROVIDER_GOOGLE}
          style={StyleSheet.absoluteFill}
          initialRegion={region(pinned ? value : INDORE, pinned ? 0.005 : 0.06)}
          toolbarEnabled={false}
          onPress={(e) => placeAt(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
        >
          {pinned ? (
            <Marker
              draggable
              coordinate={{ latitude: Number(value.lat), longitude: Number(value.lng) }}
              onDragEnd={(e) => placeAt(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
            />
          ) : null}
        </MapView>
      ) : (
        <NoMap hint="You can still search for the place." />
      )}
      {busy ? (
        <View pointerEvents="none" style={styles.busy}>
          <Text style={{ fontSize: 12, fontWeight: "500", color: G[700] }}>Finding the address…</Text>
        </View>
      ) : null}
      <Pressable onPress={locate} disabled={disabled || busy} style={[styles.locate, busy && { opacity: 0.5 }]}>
        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#1e2939" }}>Use my current location</Text>
      </Pressable>
    </View>
  );

  return (
    <View style={{ gap: 10 }}>
      <View>
        {search}
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: G[500] }}>Choose a suggestion, then tap the map or drag the pin onto the exact plot.</Text>
      </View>
      {mapBox}
      <View key={String(pinned)} style={[styles.picked, pinned && { borderColor: "#a4f4cf", backgroundColor: "#ecfdf5" }]}>
        {pinned ? (
          <>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.3, color: "#007a55", textTransform: "uppercase" }}>Pinned location</Text>
            <Text style={{ marginTop: 2, fontSize: 14, lineHeight: 20, color: "#004f3b" }}>{value.address || "Address not found — the pin is saved, add details below."}</Text>
          </>
        ) : (
          <Text style={{ fontSize: 14, lineHeight: 20, color: G[500] }}>No location pinned yet.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { height: 38, borderRadius: 8, borderWidth: 1, borderColor: G[300], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 0, fontSize: 14, color: G[900] },
  rows: { marginTop: 4, borderRadius: 8, borderWidth: 1, borderColor: G[200], backgroundColor: "#fff", ...SHADOW.sm },
  row: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  map: { height: 256, borderRadius: 8, borderWidth: 1, borderColor: G[300], backgroundColor: G[100], overflow: "hidden" },
  busy: { position: "absolute", left: 8, top: 8, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.95)", paddingHorizontal: 10, paddingVertical: 4, ...SHADOW.sm },
  locate: { position: "absolute", right: 8, top: 8, borderRadius: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: G[300], paddingHorizontal: 12, paddingVertical: 6, ...SHADOW.sm },
  picked: { borderRadius: 8, borderWidth: 1, borderColor: G[200], backgroundColor: G[50], paddingHorizontal: 12, paddingVertical: 10 },
});
