// Name, phone and site address fields, as on every Construction booking page.
import { View } from "react-native";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import SiteLocation from "./SiteLocation";
import { Input, Label } from "./ui";
import { hasPin, mergePlace } from "./useCustomerAutofill";

// Without the map the address can also be typed (web: the map could not load).
export const MAP_READY = Boolean(GOOGLE_MAPS_API_KEY);

/** Why the address can't be sent yet, or "". `noun` is what the address is of ("site", "delivery", …). */
export function siteProblem(info, noun) {
  if (MAP_READY && !hasPin(info)) return `Search ${noun ? `the ${noun}` : "your"} address and pin the exact spot on the map.`;
  if (!MAP_READY && !info.address.trim()) return `Please type the full ${noun ? `${noun} ` : ""}address.`;
  return "";
}

// The wording of each booking page. `area: false` leaves the locality out.
const FLAT = { landmark: "Flat / house number or landmark", landmarkHint: "Optional, e.g. Flat 302, near the temple", addressHint: "House / flat number, street, locality" };
const WORDS = {
  site: { location: "Site location", address: "Full site address", landmark: "Plot / house number or landmark", landmarkHint: "Optional, e.g. Plot 42, next to the water tank" },
  delivery: { location: "Delivery location", address: "Full delivery address", landmark: "Landmark", landmarkHint: "Optional, e.g. next to the water tank", area: false },
  visit: { location: "Where should we visit?", address: "Full address", ...FLAT },
  property: { location: "Property location", address: "Full property address", ...FLAT },
};

export default function SiteFields({ info, setInfo, disabled, words = "site", onLocationLayout }) {
  const w = WORDS[words];
  const set = (key) => (v) => setInfo((c) => ({ ...c, [key]: v }));
  return (
    <>
      <Input label="Full name" required value={info.name} onChangeText={set("name")} autoComplete="name" />
      <Input label="Mobile number" required value={info.phone} onChangeText={set("phone")} keyboardType="phone-pad" />
      <View onLayout={onLocationLayout}>
        <Label required>{w.location}</Label>
        <SiteLocation value={info} onPick={(p) => setInfo(mergePlace(p))} disabled={disabled} />
      </View>
      {MAP_READY ? null : (
        <Input label={w.address} required multiline placeholder={w.addressHint || "House / plot number, street, locality"} value={info.address} onChangeText={set("address")} />
      )}
      <Input label={w.landmark} placeholder={w.landmarkHint} value={info.landmark} onChangeText={set("landmark")} />
      <Input label="City" required placeholder="e.g. Indore" value={info.city} onChangeText={set("city")} />
      {w.area === false ? null : <Input label="Area / locality" placeholder="e.g. Vijay Nagar" value={info.area} onChangeText={set("area")} />}
      <Input label="Pincode" placeholder="6 digits" value={info.pincode} onChangeText={(v) => set("pincode")(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={6} />
      <Input label="State" value={info.state} onChangeText={set("state")} />
    </>
  );
}
