// Native SiteLocationPicker (web construction/shared/SiteLocationPicker.jsx): search an address,
// or use the current location, then fine-tune by dragging the pin. Calls onPick with
// {address, lat, lng, city, area, state, pincode}.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import * as Location from "expo-location";
import { LocateFixed, MapPin, Search } from "lucide-react-native";
import { Text, toast } from "../ui";
import { autocompletePlaces, getPlaceDetails, newSessionToken, reverseGeocode } from "../../api/places";
import { SLATE, useModuleTheme } from "./index";

const DEFAULT_REGION = { latitude: 22.7196, longitude: 75.8577, latitudeDelta: 0.02, longitudeDelta: 0.02 };

export default function SitePicker({ value, onPick, disabled, label = "Search your address", height = 200 }) {
  const theme = useModuleTheme();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const session = useRef(newSessionToken());
  const mapRef = useRef(null);
  const hasPin = Number.isFinite(value?.lat) && Number.isFinite(value?.lng);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return undefined;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      setSearching(true);
      autocompletePlaces(q, { sessionToken: session.current, lat: value?.lat, lng: value?.lng })
        .then((rows) => !cancelled && setSuggestions(rows))
        .catch(() => !cancelled && setSuggestions([]))
        .finally(() => !cancelled && setSearching(false));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- search only on typing
  }, [query]);

  useEffect(() => {
    if (hasPin) {
      mapRef.current?.animateToRegion?.({ latitude: value.lat, longitude: value.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 300);
    }
  }, [hasPin, value?.lat, value?.lng]);

  const choose = async (s) => {
    setSuggestions([]);
    setQuery("");
    try {
      const place = await getPlaceDetails(s.placeId, { sessionToken: session.current });
      session.current = newSessionToken();
      if (place?.lat != null) onPick(place);
    } catch {
      toast.error("Could not load that address. Try another.");
    }
  };

  const useCurrent = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        toast.error("Allow location access to use your current location.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = pos.coords;
      const place = await reverseGeocode(latitude, longitude).catch(() => null);
      onPick(place || { address: "", lat: latitude, lng: longitude });
    } catch {
      toast.error("Could not get your location.");
    } finally {
      setLocating(false);
    }
  };

  const movePin = async ({ latitude, longitude }) => {
    const place = await reverseGeocode(latitude, longitude).catch(() => null);
    onPick(place || { ...value, lat: latitude, lng: longitude });
  };

  return (
    <View pointerEvents={disabled ? "none" : "auto"} style={disabled && { opacity: 0.6 }}>
      <View style={styles.search}>
        <Search size={16} color={SLATE[400]} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={label}
          placeholderTextColor={SLATE[400]}
          style={[styles.searchInput, { fontFamily: "Inter_400Regular" }]}
        />
        {searching ? <ActivityIndicator size="small" color={SLATE[400]} /> : null}
      </View>
      {suggestions.length ? (
        <View style={styles.suggestions}>
          {suggestions.map((s) => (
            <Pressable key={s.placeId} onPress={() => choose(s)} style={styles.suggestion}>
              <MapPin size={14} color={SLATE[400]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sMain} numberOfLines={1}>
                  {s.mainText || s.description}
                </Text>
                {s.secondaryText ? (
                  <Text style={styles.sSecondary} numberOfLines={1}>
                    {s.secondaryText}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Pressable onPress={useCurrent} style={styles.current} disabled={locating}>
        {locating ? <ActivityIndicator size="small" color={theme.primary} /> : <LocateFixed size={16} color={theme.primary} />}
        <Text style={[styles.currentText, { color: theme.primary }]}>Use my current location</Text>
      </Pressable>

      <View style={[styles.mapWrap, { height }]}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={hasPin ? { latitude: value.lat, longitude: value.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 } : DEFAULT_REGION}
          onLongPress={(e) => movePin(e.nativeEvent.coordinate)}
        >
          {hasPin ? (
            <Marker
              coordinate={{ latitude: value.lat, longitude: value.lng }}
              draggable
              onDragEnd={(e) => movePin(e.nativeEvent.coordinate)}
              pinColor={theme.primary}
            />
          ) : null}
        </MapView>
        {!hasPin ? (
          <View style={styles.mapHint} pointerEvents="none">
            <Text style={styles.mapHintText}>Search or use your location to drop a pin</Text>
          </View>
        ) : null}
      </View>
      {hasPin ? (
        <Text style={styles.picked} numberOfLines={3}>
          {value.address || `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}`}
          {"  "}
          <Text style={{ color: SLATE[400], fontSize: 11 }}>· drag the pin to adjust</Text>
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: SLATE[200],
    borderRadius: 12,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 14, color: SLATE[900] },
  suggestions: { marginTop: 6, borderWidth: 1, borderColor: SLATE[200], borderRadius: 12, backgroundColor: "#fff", overflow: "hidden" },
  suggestion: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  sMain: { fontSize: 13.5, fontWeight: "600", color: SLATE[900] },
  sSecondary: { fontSize: 11.5, color: SLATE[500] },
  current: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10 },
  currentText: { fontSize: 13, fontWeight: "700" },
  mapWrap: { borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: SLATE[200], backgroundColor: SLATE[100] },
  mapHint: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(248,250,252,0.6)" },
  mapHintText: { fontSize: 12, fontWeight: "600", color: SLATE[600] },
  picked: { marginTop: 8, fontSize: 12.5, color: SLATE[700] },
});
