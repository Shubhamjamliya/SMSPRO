// Finding a place for a taxi ride: PlaceInput (web PlaceAutocompleteInput, used for pickup and drop
// on the home card) and PlaceSearch (web LocationSearchFullScreen with its "set on map" step).
import { ArrowLeft, Check, Clock, LocateFixed, MapPin, Plus, TrendingUp, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { autocompletePlaces, reverseGeocode } from "../../api/places";
import usePlacePredictions from "../../hooks/usePlacePredictions";
import { locateMe } from "../../lib/locate";
import { useBackOverride } from "../../navigation/back";
import { EM, N, ORANGE, placeIcon, placesFor } from "../../screens/taxi/lib";
import { store } from "../../storage";
import { Text, toast, useScopedFont } from "../ui";
import { LocateButton, PickupMap } from "./TaxiMaps";

const RECENT_KEY = "taxi_recent_locations";

export function PlaceInput({ value, onChangeText, onPick, onClear, onFocus, onBlur, placeholder, dot, bias, disabled }) {
  const font = useScopedFont("500");
  const [focused, setFocused] = useState(false);
  const [resolving, setResolving] = useState(false);
  const { rows, searching, resolve } = usePlacePredictions(value, focused && !disabled, bias);
  const inputRef = useRef(null);

  const choose = async (row) => {
    setResolving(true);
    try {
      const place = await resolve(row);
      inputRef.current?.blur();
      setFocused(false);
      onPick(place);
    } catch {
      toast.error("Could not load that place. Try another.");
    } finally {
      setResolving(false);
    }
  };
  const open = focused && !disabled && (searching || resolving || rows.length > 0);

  return (
    <View>
      <View style={[styles.inputBox, focused && styles.inputFocus, disabled && { opacity: 0.6 }]}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <TextInput
          ref={inputRef}
          value={value}
          editable={!disabled}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          placeholder={placeholder}
          placeholderTextColor={N[400]}
          accessibilityLabel={placeholder}
          autoCorrect={false}
          // Android scrolls a long value to its end; show the start of the address instead.
          selection={focused ? undefined : { start: 0 }}
          style={[styles.input, font]}
        />
        {value && !disabled ? (
          <Pressable
            accessibilityLabel="Clear"
            hitSlop={8}
            onPress={() => {
              onChangeText("");
              onClear?.();
              inputRef.current?.focus();
            }}
            style={styles.clear}
          >
            <X size={14} color={N[400]} />
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <View style={styles.drop}>
          {searching || resolving ? (
            <View style={styles.searching}>
              <ActivityIndicator size="small" color={ORANGE} />
              <Text style={{ fontSize: 12, color: N[500] }}>{resolving ? "Setting location…" : "Searching…"}</Text>
            </View>
          ) : (
            rows.slice(0, 5).map((row, i) => (
              <Pressable key={row.placeId} onPress={() => choose(row)} style={[styles.option, i > 0 && styles.line]}>
                <MapPin size={14} color={ORANGE} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.optionTitle}>{row.mainText || row.description}</Text>
                  {row.secondaryText ? <Text numberOfLines={1} style={styles.optionSub}>{row.secondaryText}</Text> : null}
                </View>
              </Pressable>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

function DropOnMap({ initial, onBack, onConfirm }) {
  const insets = useSafeAreaInsets();
  const mapRef = useRef(null);
  const seqRef = useRef(0);
  const [pin, setPin] = useState(initial);
  const [address, setAddress] = useState("");
  const [geocoding, setGeocoding] = useState(false);
  const [locating, setLocating] = useState(false);
  useBackOverride(() => {
    onBack();
    return true;
  });

  const move = async (point, known) => {
    const id = ++seqRef.current;
    setPin(point);
    if (known) {
      setAddress(known);
      return;
    }
    setGeocoding(true);
    const place = await reverseGeocode(point.lat, point.lng).catch(() => null);
    if (id !== seqRef.current) return;
    setAddress(place?.address || "Pinned location");
    setGeocoding(false);
  };

  const locate = async () => {
    setLocating(true);
    try {
      const here = await locateMe();
      mapRef.current?.moveTo(here);
      move({ lat: here.lat, lng: here.lng }, here.address);
    } catch (err) {
      toast.error(err.message || "Could not get your location.");
    } finally {
      setLocating(false);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#E8ECF0" }]}>
      <View style={{ flex: 1 }}>
        <PickupMap ref={mapRef} initial={initial} onMove={(p) => move(p)} />
        <Pressable accessibilityLabel="Back to search" onPress={onBack} style={[styles.mapBack, { top: insets.top + 10 }]}>
          <ArrowLeft size={20} color={N[900]} />
        </Pressable>
        <LocateButton onPress={locate} busy={locating} style={{ bottom: 16 }} />
      </View>
      <View style={[styles.mapFoot, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.caps}>{geocoding ? "Updating address…" : "Pinned drop"}</Text>
        <Text numberOfLines={1} style={styles.pinned}>{address || "Drag the map to set drop"}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={!pin || !address || geocoding}
          onPress={() => onConfirm({ name: address.split(",")[0].trim(), address, ...pin })}
          style={[styles.confirm, (!address || geocoding) && { opacity: 0.55 }]}
        >
          <Check size={20} color="#fff" />
          <Text style={{ fontSize: 15, fontWeight: "600", color: "#fff" }}>Confirm drop pin</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** onConfirm({drop: {address, lat, lng}, name, pickup?}) once a destination is chosen. */
export function PlaceSearch({ pickupText, pickupPoint, dropText, city, onClose, onConfirm }) {
  const insets = useSafeAreaInsets();
  const font = useScopedFont("500");
  const [pickup, setPickup] = useState(pickupText || "Current location");
  const [newPickup, setNewPickup] = useState(null);
  const [drop, setDrop] = useState(dropText || "");
  const [field, setField] = useState("drop");
  const [typedPickup, setTypedPickup] = useState(false);
  const [recent, setRecent] = useState([]);
  const [busy, setBusy] = useState(false);
  const [onMap, setOnMap] = useState(false);
  const dropRef = useRef(null);
  const { rows, searching, resolve } = usePlacePredictions(field === "pickup" ? pickup : drop, field === "drop" || typedPickup, pickupPoint);
  useBackOverride(() => {
    onClose();
    return true;
  });

  useEffect(() => {
    store.get(RECENT_KEY, []).then((list) => setRecent(Array.isArray(list) ? list : []));
    const t = setTimeout(() => dropRef.current?.focus(), 280);
    return () => clearTimeout(t);
  }, []);

  const remember = (name, address) => {
    const next = [{ name, address: address || name }, ...recent.filter((r) => r.name !== name)].slice(0, 10);
    setRecent(next);
    store.set(RECENT_KEY, next);
  };

  const finish = (name, place) => {
    remember(name, place.address);
    onConfirm({ name, drop: { address: place.address, lat: place.lat, lng: place.lng }, pickup: newPickup });
  };

  const choose = async (item) => {
    setBusy(true);
    try {
      let row = item.row;
      if (!row) {
        // Recent and popular names have no position yet: take the best match near the rider.
        const text = item.kind === "recent" ? `${item.name}, ${item.address}` : `${item.name}, ${city || "India"}`;
        [row] = await autocompletePlaces(text, { ...pickupPoint });
        if (!row) throw new Error("not found");
      }
      const place = await resolve(row);
      if (field === "pickup") {
        setPickup(item.name);
        setTypedPickup(false);
        setNewPickup(place);
        remember(item.name, place.address);
        setField("drop");
        dropRef.current?.focus();
      } else {
        finish(item.name, place);
      }
    } catch {
      toast.error("Could not find that place. Try another search.");
    } finally {
      setBusy(false);
    }
  };

  const useCurrent = async () => {
    const before = pickup;
    setPickup("Locating...");
    setTypedPickup(false);
    setBusy(true);
    try {
      const here = await locateMe();
      setPickup(here.address);
      setNewPickup(here);
      setField("drop");
      dropRef.current?.focus();
    } catch (err) {
      setPickup(before || "Current location");
      toast.error(err.message || "Could not get your location.");
    } finally {
      setBusy(false);
    }
  };

  const loading = searching || busy;
  const list = rows.length
    ? rows.map((row) => ({ kind: "prediction", name: row.mainText || row.description, address: row.secondaryText, row }))
    : recent.length
      ? recent.map((r) => ({ ...r, kind: "recent" }))
      : placesFor(city).map((p) => ({ kind: "popular", name: p.name, address: p.type, type: p.type }));
  const heading = rows.length ? "Suggestions" : recent.length ? "Recent" : "Popular near you";

  return (
    <KeyboardAvoidingView behavior="padding" style={[StyleSheet.absoluteFill, { backgroundColor: "#F7F7F8" }]}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headRow}>
          <Pressable accessibilityLabel="Go back" onPress={onClose} style={styles.headBack}>
            <ArrowLeft size={20} color={N[900]} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text heading style={styles.headTitle}>Where to?</Text>
            <Text style={{ fontSize: 11, color: N[500] }}>Search or pick a suggested place</Text>
          </View>
        </View>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <View style={styles.fields}>
            <View style={styles.rail}>
              <View style={[styles.railDot, { backgroundColor: EM[500], boxShadow: "0px 0px 0px 4px rgba(16,185,129,0.15)" }]} />
              <View style={styles.railLine} />
              <View style={[styles.railDot, { backgroundColor: ORANGE, boxShadow: "0px 0px 0px 4px rgba(255,106,0,0.15)" }]} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={[styles.field, styles.fieldLine]}>
                <TextInput
                  value={pickup}
                  onChangeText={(t) => {
                    setPickup(t);
                    setTypedPickup(true);
                  }}
                  onFocus={() => setField("pickup")}
                  selection={field === "pickup" ? undefined : { start: 0 }}
                  placeholder="Pickup location"
                  placeholderTextColor={N[400]}
                  style={[styles.fieldInput, font, { fontSize: 13 }]}
                />
                <Pressable accessibilityLabel="Use current location for pickup" onPress={useCurrent} style={styles.fieldBtn}>
                  <LocateFixed size={16} color={N[400]} />
                </Pressable>
              </View>
              <View style={[styles.field, { paddingTop: 4 }]}>
                <TextInput
                  ref={dropRef}
                  value={drop}
                  onChangeText={setDrop}
                  onFocus={() => setField("drop")}
                  placeholder="Destination"
                  placeholderTextColor={N[400]}
                  autoCorrect={false}
                  style={[styles.fieldInput, font]}
                />
                {drop ? (
                  <Pressable accessibilityLabel="Clear destination" onPress={() => setDrop("")} style={styles.fieldBtn}>
                    <X size={16} color={N[400]} />
                  </Pressable>
                ) : (
                  <View style={styles.fieldBtn}>
                    <Plus size={16} color={N[300]} />
                  </View>
                )}
              </View>
            </View>
          </View>
          <Pressable accessibilityRole="button" onPress={() => setOnMap(true)} style={styles.onMap}>
            <MapPin size={16} color={ORANGE} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: ORANGE }}>Set destination on map</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 20 }}>
        <View style={styles.listHead}>
          <Text heading style={styles.listTitle}>{heading}</Text>
          {heading === "Popular near you" ? <TrendingUp size={14} color={N[400]} /> : null}
        </View>
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator size="small" color={ORANGE} />
            <Text style={{ color: N[500] }}>Searching places…</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {list.map((item, i) => {
              const Icon = item.kind === "recent" ? Clock : item.kind === "popular" ? placeIcon(item.type) : MapPin;
              return (
                <Pressable key={`${item.kind}-${item.row?.placeId || item.name}`} onPress={() => choose(item)} style={[styles.item, i > 0 && styles.line]}>
                  <View style={styles.itemIcon}>
                    <Icon size={16} color={N[600]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontWeight: "600", color: N[950] }}>{item.name}</Text>
                    {item.address ? <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, color: N[500] }}>{item.address}</Text> : null}
                  </View>
                  <MapPin size={14} color={N[300]} />
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
      {onMap ? <DropOnMap initial={newPickup || pickupPoint} onBack={() => setOnMap(false)} onConfirm={(p) => finish(p.name, p)} /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  inputBox: { height: 48, flexDirection: "row", alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: "rgba(229,229,229,0.8)", backgroundColor: N[50], paddingLeft: 14, paddingRight: 6 },
  inputFocus: { backgroundColor: "#fff", borderColor: "rgba(255,106,0,0.45)" },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  input: { flex: 1, height: 46, paddingVertical: 0, paddingHorizontal: 4, fontSize: 13, color: N[900] },
  clear: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  drop: { marginTop: 6, borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", overflow: "hidden", boxShadow: "0px 16px 48px rgba(15,23,42,0.2)" },
  searching: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  option: { minHeight: 46, flexDirection: "row", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: N[100] },
  optionTitle: { fontSize: 13, fontWeight: "600", color: N[900] },
  optionSub: { marginTop: 2, fontSize: 11, color: N[500] },
  head: { backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: N[200] },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  headBack: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headTitle: { fontSize: 17, lineHeight: 25, fontWeight: "700", letterSpacing: -0.34, color: N[950] },
  fields: { flexDirection: "row", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: N[50], paddingHorizontal: 14, paddingVertical: 10 },
  rail: { width: 16, alignItems: "center", paddingVertical: 14 },
  railDot: { width: 10, height: 10, borderRadius: 5 },
  railLine: { width: 1, flex: 1, marginVertical: 4, backgroundColor: N[300] },
  field: { flexDirection: "row", alignItems: "center", gap: 4 },
  fieldLine: { borderBottomWidth: 1, borderBottomColor: N[200], paddingBottom: 4 },
  fieldInput: { flex: 1, height: 36, padding: 0, fontSize: 14, color: N[950] },
  fieldBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  onMap: { marginTop: 10, height: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff" },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, paddingHorizontal: 2 },
  listTitle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.88, textTransform: "uppercase", color: N[500] },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", padding: 16 },
  list: { borderRadius: 24, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", overflow: "hidden" },
  item: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  itemIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: N[100] },
  mapBack: { position: "absolute", left: 12, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 8px 24px rgba(15,23,42,0.16)" },
  mapFoot: { borderTopWidth: 1, borderTopColor: N[200], backgroundColor: "#fff", paddingHorizontal: 16, paddingTop: 12 },
  caps: { fontSize: 11, fontWeight: "600", letterSpacing: 0.88, textTransform: "uppercase", color: N[500] },
  pinned: { marginTop: 4, fontWeight: "600", color: N[950] },
  confirm: { marginTop: 12, height: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, backgroundColor: ORANGE, boxShadow: "0px 10px 24px rgba(255,106,0,0.28)" },
});
