// Port of components/user/VegModePopups.jsx: choose a veg mode, and confirm switching it off.
import { CircleAlert, Leaf, RefreshCw } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Dialog, Text } from "../ui";

function Popup({ visible, onClose, border, ring, circle, icon, title, text, children }) {
  return (
    <Dialog visible={visible} onClose={onClose} style={[styles.card, { borderColor: border }]}>
      <View style={[styles.ring, { backgroundColor: ring }]}>
        <View style={[styles.circle, { backgroundColor: circle }]}>{icon}</View>
      </View>
      <Text heading style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {children}
    </Dialog>
  );
}

/** onSelect("pure-veg" | "all") turns veg mode on; onClose leaves it off. */
export function VegModePopup({ visible, onSelect, onClose }) {
  return (
    <Popup
      visible={visible}
      onClose={onClose}
      border="#dcfce7"
      ring="#f0fdf4"
      circle="#dcfce7"
      icon={<Leaf size={40} color="#00a63e" />}
      title="Pure Veg Mode"
      text="Choose how you'd like to filter your food."
    >
      <View style={{ gap: 16 }}>
        <Pressable onPress={() => onSelect("pure-veg")} style={[styles.btn, { backgroundColor: "#00a63e", boxShadow: "0px 10px 15px -3px rgba(0,201,80,0.25)" }]}>
          <Text style={[styles.btnText, { color: "#fff" }]}>Veg from pure veg restaurants only</Text>
        </Pressable>
        <Pressable onPress={() => onSelect("all")} style={[styles.btn, { borderWidth: 2, borderColor: "#00a63e" }]}>
          <Text style={[styles.btnText, { color: "#00a63e" }]}>Veg from all restaurants</Text>
        </Pressable>
      </View>
    </Popup>
  );
}

export function SwitchOffVegPopup({ visible, onSwitchOff, onKeep }) {
  return (
    <Popup
      visible={visible}
      onClose={onKeep}
      border="#ffe2e2"
      ring="rgba(254,242,242,0.5)"
      circle="#fef2f2"
      icon={<CircleAlert size={40} color="#e7000b" />}
      title="Switching Off?"
      text="This will re-enable non-vegetarian options in your feed. Are you sure you want to continue?"
    >
      <View style={{ gap: 12 }}>
        <Pressable onPress={onSwitchOff} style={[styles.btn, { flexDirection: "row", gap: 8, backgroundColor: "#e7000b" }]}>
          <RefreshCw size={16} color="#fff" />
          <Text style={[styles.btnText, { fontSize: 16, color: "#fff" }]}>Yes, Switch Off</Text>
        </Pressable>
        <Pressable onPress={onKeep} style={[styles.btn, { backgroundColor: "#f3f4f6" }]}>
          <Text style={[styles.btnText, { fontSize: 16, color: "#364153" }]}>Keep it On</Text>
        </Pressable>
      </View>
    </Popup>
  );
}

const styles = StyleSheet.create({
  card: { maxWidth: 384, padding: 24, borderRadius: 24, borderWidth: 1 },
  ring: { alignSelf: "center", padding: 8, borderRadius: 999, marginBottom: 16 },
  circle: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700", textAlign: "center", color: "#101828", marginBottom: 12 },
  text: { fontSize: 14, lineHeight: 23, textAlign: "center", color: "#4a5565", marginBottom: 32 },
  btn: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingVertical: 16 },
  btnText: { fontSize: 14, lineHeight: 18, fontWeight: "700", textAlign: "center" },
});
