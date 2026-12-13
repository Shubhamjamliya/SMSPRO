// Contact + property address block shared by AMC, Construction and Home Services bookings
// (the web repeats the same fields on every booking page). Pre-fills name/phone from the
// profile and the city from the app location.
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../ui";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import SitePicker from "./SitePicker";
import { Field, SLATE } from "./index";

export const EMPTY_SITE = {
  name: "",
  phone: "",
  city: "",
  area: "",
  address: "",
  lat: null,
  lng: null,
  state: "",
  pincode: "",
  landmark: "",
};

/** Returns an error message, or "" when the form can be sent. */
export function validateSite(info) {
  if (!info.name.trim() || !info.phone.trim()) return "Please enter your name and contact phone number.";
  if (String(info.phone).replace(/\D/g, "").length < 10) return "Please enter a valid 10-digit mobile number.";
  const hasPin = Number.isFinite(info.lat) && Number.isFinite(info.lng);
  if (!hasPin && !info.address.trim()) return "Search your address and pin the exact spot on the map.";
  if (!info.city.trim()) return "Please enter the city.";
  return "";
}

/** The request body fields every booking endpoint takes. */
export function siteBody(info) {
  const hasPin = Number.isFinite(info.lat) && Number.isFinite(info.lng);
  return {
    contact: { name: info.name.trim(), phone: info.phone.trim() },
    address: info.address.trim(),
    landmark: info.landmark.trim(),
    area: info.area.trim(),
    city: info.city.trim(),
    state: info.state.trim(),
    pincode: info.pincode.trim(),
    location: hasPin ? { lat: info.lat, lng: info.lng } : null,
  };
}

export default function SiteForm({ value: info, onChange: setInfo, disabled, locationLabel = "Where should we visit?" }) {
  const { user } = useAuth();
  const { location } = useAppLocation();

  useEffect(() => {
    setInfo((c) => ({
      ...c,
      name: c.name || user?.name || "",
      phone: c.phone || String(user?.phone || "").replace(/\D/g, "").slice(-10),
      city: c.city || (location?.city && location.city !== "Current Location" ? location.city : ""),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- prefill once
  }, [user?.name, user?.phone, location?.city]);

  const set = (key) => (v) => setInfo((c) => ({ ...c, [key]: v }));

  return (
    <View>
      <View style={styles.row}>
        <Field label="Full name *" value={info.name} onChangeText={set("name")} style={styles.half} editable={!disabled} />
        <Field
          label="Mobile number *"
          value={info.phone}
          onChangeText={(v) => set("phone")(v.replace(/\D/g, "").slice(0, 10))}
          keyboardType="phone-pad"
          style={styles.half}
          editable={!disabled}
        />
      </View>

      <Text style={styles.label}>{locationLabel} *</Text>
      <SitePicker
        value={{ address: info.address, lat: info.lat, lng: info.lng }}
        disabled={disabled}
        onPick={(place) =>
          setInfo((c) => ({
            ...c,
            address: place.address || c.address,
            lat: place.lat,
            lng: place.lng,
            city: place.city || c.city,
            area: place.area || c.area,
            state: place.state || c.state,
            pincode: place.pincode || c.pincode,
          }))
        }
      />

      <Field
        label="Flat / house number or landmark"
        placeholder="Optional, e.g. Flat 302, near the temple"
        value={info.landmark}
        onChangeText={set("landmark")}
        editable={!disabled}
      />
      <View style={styles.row}>
        <Field label="City *" placeholder="e.g. Indore" value={info.city} onChangeText={set("city")} style={styles.half} editable={!disabled} />
        <Field label="Area / locality" placeholder="e.g. Vijay Nagar" value={info.area} onChangeText={set("area")} style={styles.half} editable={!disabled} />
      </View>
      <View style={styles.row}>
        <Field
          label="Pincode"
          placeholder="6 digits"
          value={info.pincode}
          onChangeText={(v) => set("pincode")(v.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          style={styles.half}
          editable={!disabled}
        />
        <Field label="State" value={info.state} onChangeText={set("state")} style={styles.half} editable={!disabled} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginTop: 14, marginBottom: 6 },
});
