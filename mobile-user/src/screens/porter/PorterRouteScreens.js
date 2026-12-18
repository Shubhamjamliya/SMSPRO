// Where from and where to: the search page (web BookDelivery) and the pin page used for pickup and
// drop (web PickupLocation and DropLocation).
import { router, useLocalSearchParams } from "expo-router";
import { ArrowDown, ArrowUp, Check, Heart, Home, MapPin, Maximize2, Search, Store, UserRound, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { reverseGeocode } from "../../api/places";
import { RoundBack, StepBtn } from "../../components/porter/ui";
import { PickupMap } from "../../components/taxi/TaxiMaps";
import { Screen, Text, toast, useScopedFont } from "../../components/ui";
import { usePorter } from "../../context/PorterContext";
import useKeyboardOpen from "../../hooks/useKeyboardOpen";
import usePlacePredictions, { MIN_PLACE_QUERY } from "../../hooks/usePlacePredictions";
import { locateMe } from "../../lib/locate";
import { goTo, useBackOverride } from "../../navigation/back";
import { shadow } from "../../theme/tokens";
import { B, hasPoint, INK, titleOf } from "./lib";

const KIND = {
  pickup: { Icon: ArrowUp, color: "#22C55E", label: "Pickup", person: "Sender" },
  delivery: { Icon: ArrowDown, color: "#EF4444", label: "Drop", person: "Receiver" },
};
const SAVE_AS = [
  ["home", "Home", Home],
  ["shop", "Shop", Store],
  ["other", "Other", Heart],
];

const placeName = (row, place) => row?.mainText || place?.name || titleOf(place?.address);

function Suggestion({ row, onPress, boxed }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.suggestion, boxed && styles.suggestionLine]}>
      <View style={styles.suggestionIcon}>
        <Search size={15} color={B} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontWeight: "600", color: INK }}>{row.mainText || row.description}</Text>
        <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, color: "#6B7280" }}>{row.secondaryText || row.description}</Text>
      </View>
    </Pressable>
  );
}

// ---------- Set route ----------

export function PorterBookScreen() {
  const insets = useSafeAreaInsets();
  const font = useScopedFont("600");
  const { pickup, delivery, update } = usePorter();
  // What is typed in a box; null means "show the chosen place".
  const [typed, setTyped] = useState({ pickup: null, delivery: null });
  const [field, setField] = useState("delivery");
  const [resolving, setResolving] = useState(false);
  const inputs = { pickup: useRef(null), delivery: useRef(null) };
  const places = { pickup, delivery };
  const value = (key) => typed[key] ?? (places[key]?.title || places[key]?.address || "");
  const ready = (key) => typed[key] === null && hasPoint(places[key]);
  const { rows, searching, resolve } = usePlacePredictions(value(field), typed[field] !== null, pickup);

  const choose = async (row) => {
    setResolving(true);
    try {
      const place = await resolve(row);
      update({ [field]: { ...places[field], title: placeName(row, place), address: place.address, lat: place.lat, lng: place.lng } });
      setTyped((s) => ({ ...s, [field]: null }));
      inputs[field].current?.blur();
    } catch {
      toast.error("Could not open that location");
    } finally {
      setResolving(false);
    }
  };

  const missing = !ready("pickup") ? "pickup" : !ready("delivery") ? "delivery" : null;
  const next = () => {
    if (!missing) router.push("/porter/vehicle");
    else if (missing === "pickup") router.push("/porter/pickup?returnTo=/porter/book");
    else router.push("/porter/drop");
  };

  const box = (key) => {
    const { Icon, color, label } = KIND[key];
    return (
      <View style={styles.box}>
        {field === key ? <View pointerEvents="none" style={styles.boxOn} /> : null}
        <View style={[styles.boxIcon, { backgroundColor: color }]}>
          <Icon size={16} color="#fff" strokeWidth={2.6} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", color: "#64748B" }}>{label}</Text>
          <TextInput
            ref={inputs[key]}
            value={value(key)}
            onChangeText={(text) => setTyped((s) => ({ ...s, [key]: text }))}
            onFocus={() => setField(key)}
            placeholder={`Search ${label.toLowerCase()} location`}
            placeholderTextColor="#94A3B8"
            autoCorrect={false}
            selection={field === key ? undefined : { start: 0 }}
            accessibilityLabel={`Search ${label.toLowerCase()} location`}
            style={[styles.boxInput, font]}
          />
        </View>
        {value(key) ? (
          <Pressable
            accessibilityLabel={`Clear ${label.toLowerCase()}`}
            onPress={() => {
              setTyped((s) => ({ ...s, [key]: "" }));
              inputs[key].current?.focus();
            }}
            style={styles.clear}
          >
            <X size={16} color="#94A3B8" />
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <Screen edges={["top"]} background="#F7F8FA" statusBarStyle="dark">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12 }}>
        <View style={styles.head}>
          <RoundBack onPress={() => goTo("/porter")} style={shadow.sm} />
          <View>
            <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", letterSpacing: 1.76, color: B }}>PORTER</Text>
            <Text heading style={{ fontSize: 20, lineHeight: 30, fontWeight: "700", letterSpacing: -0.5, color: INK }}>Set route</Text>
          </View>
        </View>
        <View style={[styles.panel, { padding: 12 }]}>
          {box("pickup")}
          <View style={{ height: 1, marginHorizontal: 24, marginBottom: 4, backgroundColor: "#F1F5F9" }} />
          {box("delivery")}
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push("/porter/drop?returnTo=/porter/book")} style={[styles.panel, styles.onMap]}>
          <MapPin size={16} color={B} strokeWidth={2.3} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: B }}>Select drop on map</Text>
        </Pressable>
        <Text style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 11, lineHeight: 17.9, color: "#94A3B8" }}>
          Search both locations here, or pin the drop point on the map.
        </Text>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, marginTop: 12 }}>
          {searching || resolving ? (
            <View style={[styles.panel, styles.searching]}>
              <ActivityIndicator size="small" color={B} />
              <Text style={{ fontSize: 13, color: "#64748B" }}>{resolving ? "Setting location…" : "Searching places…"}</Text>
            </View>
          ) : rows.length ? (
            <View style={[styles.panel, { overflow: "hidden" }]}>
              {rows.map((row) => <Suggestion key={row.placeId} row={row} boxed onPress={() => choose(row)} />)}
            </View>
          ) : null}
        </ScrollView>
        <StepBtn title={missing ? `Add ${KIND[missing].label.toLowerCase()} location` : "Continue to vehicles"} onPress={next} style={{ marginTop: 16, marginBottom: insets.bottom + 20, boxShadow: "none" }} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

// ---------- Pickup / drop pin ----------

function SearchOverlay({ label, near, onClose, onPick }) {
  const insets = useSafeAreaInsets();
  const font = useScopedFont("500");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const { rows, searching, resolve } = usePlacePredictions(query, true, near);
  useBackOverride(() => {
    onClose();
    return true;
  });
  const choose = async (row) => {
    setBusy(true);
    try {
      onPick(row, await resolve(row));
    } catch {
      toast.error("Could not open that location");
      setBusy(false);
    }
  };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#fff" }]}>
      <View style={[styles.searchHead, { paddingTop: insets.top + 12 }]}>
        <Pressable accessibilityLabel="Close search" onPress={onClose} style={styles.searchClose}>
          <X size={20} color="#314158" />
        </Pressable>
        <View style={styles.searchBox}>
          <Search size={16} color="#90a1b9" />
          <TextInput autoFocus value={query} onChangeText={setQuery} autoCorrect={false} placeholder={`Search ${label} location`} placeholderTextColor="#90a1b9" style={[{ flex: 1, height: 44, padding: 0, fontSize: 14, color: INK }, font]} />
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, paddingBottom: insets.bottom + 16 }}>
        {searching || busy ? (
          <ActivityIndicator color={B} style={{ paddingVertical: 40 }} />
        ) : rows.length ? (
          rows.map((row) => <Suggestion key={row.placeId} row={row} onPress={() => choose(row)} />)
        ) : (
          <Text style={{ paddingVertical: 32, textAlign: "center", fontSize: 13, color: "#62748e" }}>
            {query.trim().length < MIN_PLACE_QUERY ? `Type at least ${MIN_PLACE_QUERY} characters to search` : "No matching places"}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

function Pin({ kind }) {
  const { Icon, color } = KIND[kind];
  return (
    <View pointerEvents="none" style={styles.pinWrap}>
      <View style={styles.tip}>
        <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "600", color: "#fff" }}>Your goods will be {kind === "pickup" ? "picked from" : "dropped"} here</Text>
      </View>
      <View style={[styles.pin, { backgroundColor: color, boxShadow: `0px 8px 20px ${color}73` }]}>
        <Icon size={20} color="#fff" strokeWidth={2.8} />
      </View>
      <View style={styles.tipArrow} />
    </View>
  );
}

const cleanPhone = (v) => v.replace(/[^\d+]/g, "").slice(0, 13);

function PlaceScreen({ kind, defaultReturn, backTo }) {
  const { Icon, color, label, person } = KIND[kind];
  const insets = useSafeAreaInsets();
  const font = useScopedFont("500");
  const { returnTo } = useLocalSearchParams();
  const { pickup, [kind]: saved, update } = usePorter();
  const keyboard = useKeyboardOpen();
  const mapRef = useRef(null);
  const seqRef = useRef(0);
  const started = hasPoint(saved);
  const [place, setPlace] = useState(started ? saved : null);
  const [busy, setBusy] = useState(started ? null : "locating"); // "locating" | "geocoding"
  const [form, setForm] = useState({ addressDetails: saved?.addressDetails || "", personName: saved?.personName || "", personPhone: saved?.personPhone || "", saveAs: saved?.saveAs || "home" });
  const [same, setSame] = useState(false);
  const [searching, setSearching] = useState(false);
  const set = (key) => (text) => setForm((f) => ({ ...f, [key]: text }));
  const leave = () => goTo(returnTo || backTo);
  useBackOverride(() => {
    leave();
    return true;
  });

  const show = (next) => {
    seqRef.current += 1;
    setBusy(null);
    setPlace(next);
    mapRef.current?.moveTo(next);
  };

  const moved = async (point) => {
    const id = ++seqRef.current;
    setBusy("geocoding");
    const found = await reverseGeocode(point.lat, point.lng).catch(() => null);
    if (id !== seqRef.current) return;
    const address = found?.address || `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
    setPlace({ ...point, address, title: found ? titleOf(address) : "Pinned location" });
    setBusy(null);
  };

  const locate = async (silent) => {
    const id = ++seqRef.current;
    setBusy("locating");
    try {
      const here = await locateMe();
      if (id === seqRef.current) show({ ...here, title: titleOf(here.address) });
    } catch (err) {
      if (id !== seqRef.current) return;
      setBusy(null);
      if (!silent) toast.error(err.message || "Unable to get current location");
    }
  };

  // Start at the customer's own position when nothing is chosen yet.
  useEffect(() => {
    if (started) return;
    (async () => locate(true))();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSame = () => {
    if (!same) {
      if (!pickup?.personName && !pickup?.personPhone) {
        toast.error("Add sender details on pickup first");
        return;
      }
      setForm((f) => ({ ...f, personName: pickup.personName, personPhone: pickup.personPhone }));
    }
    setSame(!same);
  };

  const confirm = () => {
    update({
      [kind]: {
        title: place.title || titleOf(place.address), address: place.address, lat: place.lat, lng: place.lng,
        addressDetails: form.addressDetails.trim(), personName: form.personName.trim(), personPhone: form.personPhone.trim(), saveAs: form.saveAs,
      },
    });
    toast.success(`${label} location saved`);
    goTo(returnTo || defaultReturn);
  };

  const input = (key, placeholder, extra) => (
    <TextInput value={form[key]} onChangeText={set(key)} editable={!same || key === "addressDetails"} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor="#9AA3B2" style={[styles.input, font, same && key !== "addressDetails" && { opacity: 0.6 }]} {...extra} />
  );

  return (
    <Screen edges={[]} background="#F4F7FC" statusBarStyle="dark">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {/* The map gives its room to the form while typing. */}
        <View style={keyboard ? { height: insets.top + 68, overflow: "hidden" } : { height: "42%", minHeight: 240 }}>
          <PickupMap ref={mapRef} initial={place} onMove={moved} noMapStyle={{ backgroundColor: "#E8EEF7", justifyContent: "flex-end", paddingBottom: 32 }} pin={<Pin kind={kind} />} />
          <RoundBack onPress={leave} style={{ position: "absolute", left: 12, top: insets.top + 12 }} />
          {keyboard ? null : (
            <Pressable accessibilityLabel="Use current location" disabled={busy === "locating"} onPress={() => locate(false)} style={styles.recenter}>
              {busy === "locating" ? <ActivityIndicator size="small" color="#45556c" /> : <Maximize2 size={16} color="#314158" strokeWidth={2.2} />}
            </Pressable>
          )}
        </View>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 12, gap: 12 }}>
            <View style={[styles.chosen, shadow.sm]}>
              <View style={[styles.boxIcon, { width: 40, height: 40, backgroundColor: color }]}>
                <Icon size={20} color="#fff" strokeWidth={2.6} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontWeight: "700", color: INK }}>
                  {busy === "geocoding" ? "Updating location…" : place?.title || (busy ? "Finding your location…" : `Choose the ${label.toLowerCase()} point`)}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, color: "#6B7280" }}>{place?.address || "Move the map or tap Change to search"}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setSearching(true)} style={styles.change}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: B }}>Change</Text>
              </Pressable>
            </View>
            {input("addressDetails", "House / Apartment / Shop (optional)", { style: [styles.input, { marginTop: 4 }, font] })}
            {kind === "delivery" ? (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: same }} onPress={toggleSame} style={styles.same}>
                <View style={[styles.check, same && { backgroundColor: B, borderColor: B }]}>{same ? <Check size={11} color="#fff" strokeWidth={3.5} /> : null}</View>
                <Text style={{ fontSize: 13, fontWeight: "600", color: INK }}>Same as sender details</Text>
              </Pressable>
            ) : null}
            <View>
              <Text style={styles.label}>{person}’s Name</Text>
              {input("personName", `Enter ${person.toLowerCase()} name`, { autoComplete: "name", maxLength: 80 })}
              <UserRound size={18} color={B} style={{ position: "absolute", right: 14, bottom: 15 }} />
            </View>
            <View>
              <Text style={styles.label}>{person}’s Mobile number</Text>
              {input("personPhone", "Enter mobile number", { keyboardType: "phone-pad", onChangeText: (v) => set("personPhone")(cleanPhone(v)) })}
            </View>
            <View>
              <Text style={[styles.label, { marginBottom: 8 }]}>Save as (optional):</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {SAVE_AS.map(([id, text, Glyph]) => {
                  const active = form.saveAs === id;
                  const tone = active ? B : "#6B7280";
                  return (
                    <Pressable key={`${id}${active}`} accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={() => set("saveAs")(id)} style={[styles.chip, active && { borderColor: "rgba(47,107,255,0.3)", backgroundColor: "#EEF3FF" }]}>
                      <Glyph size={14} color={tone} strokeWidth={2.2} />
                      <Text style={{ fontSize: 12, fontWeight: "600", color: tone }}>{text}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
          <View style={[styles.foot, { paddingBottom: (keyboard ? 0 : insets.bottom) + 16 }]}>
            <StepBtn title="Confirm and Proceed" disabled={!place || Boolean(busy)} onPress={confirm} />
          </View>
        </View>
      </KeyboardAvoidingView>
      {searching ? (
        <SearchOverlay
          label={label === "Pickup" ? "pickup" : "delivery"}
          near={place}
          onClose={() => setSearching(false)}
          onPick={(row, found) => {
            show({ lat: found.lat, lng: found.lng, address: found.address, title: placeName(row, found) });
            setSearching(false);
          }}
        />
      ) : null}
    </Screen>
  );
}

// Wait for the saved draft: the form starts from it.
const WhenReady = (props) => (usePorter().ready ? <PlaceScreen {...props} /> : null);
export const PorterPickupScreen = () => <WhenReady kind="pickup" defaultReturn="/porter" backTo="/porter" />;
export const PorterDropScreen = () => <WhenReady kind="delivery" defaultReturn="/porter/vehicle" backTo="/porter/book" />;

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 },
  panel: { borderRadius: 24, borderWidth: 1, borderColor: "rgba(0,0,0,0.04)", backgroundColor: "#fff", ...shadow.sm },
  boxOn: { ...StyleSheet.absoluteFill, borderRadius: 14, backgroundColor: "#F4F7FC" },
  box: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, padding: 8 },
  boxIcon: { width: 36, height: 36, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  boxInput: { height: 24, marginTop: 2, padding: 0, fontSize: 15, color: INK },
  clear: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  onMap: { marginTop: 12, borderRadius: 14, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  searching: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 32 },
  suggestion: { flexDirection: "row", gap: 12, paddingHorizontal: 13, paddingVertical: 12 },
  suggestionLine: { borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  suggestionIcon: { width: 36, height: 36, marginTop: 2, borderRadius: 18, backgroundColor: "#EEF3FF", alignItems: "center", justifyContent: "center" },
  searchHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "#E8EEF7" },
  searchClose: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#F3F5F8", alignItems: "center", justifyContent: "center" },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, height: 44, borderRadius: 14, backgroundColor: "#F3F5F8", paddingHorizontal: 12 },
  pinWrap: { position: "absolute", left: 0, right: 0, top: "50%", marginTop: -76, alignItems: "center" },
  tip: { marginBottom: 8, borderRadius: 10, backgroundColor: INK, paddingHorizontal: 12, paddingVertical: 8 },
  tipArrow: { width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 7, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: INK, marginTop: -4 },
  pin: { width: 52, height: 52, borderRadius: 26, borderWidth: 4, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  recenter: { position: "absolute", right: 12, bottom: 32, width: 40, height: 40, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 18px rgba(15,23,42,0.12)" },
  sheet: { flex: 1, marginTop: -16, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#fff", boxShadow: "0px -10px 40px rgba(15,23,42,0.08)" },
  chosen: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: "#E8EEF7", backgroundColor: "#fff", padding: 12 },
  change: { borderRadius: 14, borderWidth: 1, borderColor: B, paddingHorizontal: 12, paddingVertical: 6 },
  input: { height: 48, borderRadius: 14, backgroundColor: "#F3F5F8", paddingHorizontal: 14, paddingVertical: 0, fontSize: 14, color: INK },
  label: { marginBottom: 6, fontSize: 12, lineHeight: 18, fontWeight: "600", color: "#6B7280" },
  same: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, backgroundColor: "#F3F5F8", paddingHorizontal: 14, paddingVertical: 12 },
  check: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: "#767676", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 8 },
  foot: { borderTopWidth: 1, borderTopColor: "#F1F5F9", paddingHorizontal: 16, paddingTop: 12 },
});
