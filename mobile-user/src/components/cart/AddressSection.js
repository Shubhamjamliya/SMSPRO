// "Deliver to" card with the saved-address picker and recipient details (CartAddressCard.jsx).
import { ChevronRight, MapPin, Phone } from "lucide-react-native";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { displayAddressLabel, formatFullAddress, getAddressId, normalizeLabel, sanitizeRecipientPhone } from "../../screens/cart/cartUtils";
import { Text, inputFont } from "../ui";
import { C, cs } from "./cartStyles";

export default function AddressSection({ delivery, recipient, name, phone, onChangeRecipient, open, onToggle, editing, onToggleEditing, onOpenMap }) {
  const { address, hasAddress, currentAddress, isCurrent, loading, addresses, selectedId, selectAddress } = delivery;
  const line = formatFullAddress(isCurrent ? currentAddress : address);
  const locating = isCurrent && (loading || !currentAddress);
  return (
    <View style={cs.card}>
      <View style={[cs.pad, styles.head]}>
        <View style={styles.pin}>
          <MapPin size={16} color={C.orange} />
        </View>
        <View style={cs.flex}>
          <View style={[cs.between, { alignItems: "flex-start", gap: 8 }]}>
            <View style={cs.flex}>
              <View style={[cs.row, { gap: 6, flexWrap: "wrap" }]}>
                <Text style={[cs.t14, cs.bold, { color: C.ink }]}>
                  {`Deliver to ${isCurrent ? "Current location" : address ? displayAddressLabel(address.label) : "Home"}`}
                </Text>
                {isCurrent ? <Text style={styles.gps}>GPS</Text> : null}
              </View>
              <Text numberOfLines={2} style={[cs.t12, { color: C.g500, marginTop: 2 }]}>
                {locating ? "Finding your address..." : line || "Add a delivery address"}
              </Text>
              {!hasAddress ? (
                <Text style={[cs.t11, cs.orange, { fontWeight: "600", marginTop: 4 }]}>Select a delivery location to continue</Text>
              ) : null}
            </View>
            <Pressable onPress={() => !open && onToggle()} hitSlop={10} style={{ paddingHorizontal: 8, paddingVertical: 4 }}>
              <Text style={[cs.t11, cs.bold, cs.orange, styles.upper]}>Change</Text>
            </Pressable>
          </View>
          {hasAddress ? (
            <View style={[cs.row, styles.contact]}>
              <Phone size={14} color={C.g400} />
              <Text numberOfLines={1} style={[cs.t12, cs.flex, { fontWeight: "500", color: C.g700 }]}>
                <Text style={[cs.t12, { fontWeight: "600", color: C.g900 }]}>{name}</Text>
                {phone ? ` · ${phone}` : ""}
              </Text>
              <Pressable onPress={onToggle} hitSlop={10} style={cs.row}>
                <Text style={[cs.t10, cs.bold, styles.upper, { color: C.g400 }]}>Edit</Text>
                <ChevronRight size={12} color={C.g400} />
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>

      {open ? (
        <View style={[cs.pad, styles.picker]}>
          <View style={[cs.row, { gap: 6, flexWrap: "wrap" }]}>
            {["Home", "Work", "Other"].map((label) => {
              const match = addresses.find((a) => normalizeLabel(a.label) === normalizeLabel(label));
              return (
                <Pressable key={label} disabled={!match} onPress={() => selectAddress(match)} style={[styles.chip, !match && styles.chipOff]}>
                  <Text style={[cs.t11, { fontWeight: "600", color: match ? "#314158" : C.g400 }]}>{label}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={onOpenMap} style={[styles.chip, { backgroundColor: C.tint }]}>
              <Text style={[cs.t11, cs.orange, { fontWeight: "600" }]}>New / Map</Text>
            </Pressable>
          </View>
          {addresses.map((a) => {
            const id = getAddressId(a);
            const selected = id && id === selectedId;
            return (
              <Pressable
                key={id || `${a.label}-${a.street}`}
                onPress={() => {
                  selectAddress(a);
                  onToggle();
                }}
                style={[styles.saved, selected && styles.savedOn]}
              >
                <View style={cs.flex}>
                  <Text style={[cs.t12, cs.bold, { color: C.g900 }]}>{displayAddressLabel(a.label)}</Text>
                  <Text numberOfLines={2} style={[cs.t11, { color: C.g500, marginTop: 2 }]}>{formatFullAddress(a) || "Address details"}</Text>
                </View>
                {selected ? <Text style={styles.selected}>Selected</Text> : null}
              </Pressable>
            );
          })}
          <View style={styles.recipient}>
            <View style={cs.between}>
              <Text style={[cs.t11, cs.bold, styles.upper, { color: C.g400 }]}>Recipient</Text>
              <Pressable onPress={onToggleEditing} hitSlop={10}>
                <Text style={[cs.t11, cs.bold, cs.orange]}>{editing ? "Done" : "Edit"}</Text>
              </Pressable>
            </View>
            {editing ? (
              <>
                <TextInput
                  value={recipient.name}
                  onChangeText={(v) => onChangeRecipient({ name: v })}
                  placeholder="Enter recipient name"
                  placeholderTextColor={C.g400}
                  autoComplete="name"
                  style={[cs.input, inputFont]}
                />
                <TextInput
                  value={recipient.phone}
                  onChangeText={(v) => onChangeRecipient({ phone: sanitizeRecipientPhone(v) })}
                  placeholder="Enter recipient phone"
                  placeholderTextColor={C.g400}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  style={[cs.input, inputFont]}
                />
              </>
            ) : (
              <Text style={[cs.t12, { color: C.g600 }]}>{`${name}, ${phone || "+91-XXXXXXXXXX"}`}</Text>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  upper: { textTransform: "uppercase", letterSpacing: 0.3 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  pin: { width: 32, height: 32, borderRadius: 8, backgroundColor: C.tint, alignItems: "center", justifyContent: "center", marginTop: 2 },
  gps: { fontSize: 9, lineHeight: 13, fontWeight: "700", color: C.orange, borderWidth: 1, borderColor: "rgba(255,106,0,0.3)", backgroundColor: C.tint, borderRadius: 999, paddingHorizontal: 6 },
  contact: { gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderStyle: "dashed", borderColor: C.g100 },
  picker: { gap: 8, borderTopWidth: 1, borderColor: C.g100 },
  chip: { borderRadius: 999, backgroundColor: "#f1f5f9", paddingHorizontal: 12, paddingVertical: 5 },
  chipOff: { backgroundColor: C.g50 },
  saved: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 12, borderWidth: 1, borderColor: "#f1f5f9", padding: 10 },
  savedOn: { borderColor: C.orange, backgroundColor: "rgba(255,243,235,0.6)" },
  selected: { fontSize: 9, lineHeight: 13, fontWeight: "700", color: "#fff", backgroundColor: C.orange, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, textTransform: "uppercase" },
  recipient: { gap: 10, marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderStyle: "dashed", borderColor: C.g200 },
});
