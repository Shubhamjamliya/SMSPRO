// "Replace Cart Items?" question when the cart holds another restaurant's food
// (ReplaceCartConfirmModal.jsx). It can't be dismissed while the cart is being replaced.
import { AlertTriangle, X } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { tw } from "../../theme/tokens";
import { Dialog, Text } from "../ui";

export default function ReplaceCartDialog({ visible, currentName, newName, loading, onConfirm, onCancel }) {
  return (
    <Dialog visible={visible} onClose={onCancel} dismissable={!loading} style={styles.dialog}>
      <View style={styles.body}>
        <View style={styles.icon}>
          <AlertTriangle size={20} color="#e17100" />
        </View>
        <Text heading style={styles.title}>Replace Cart Items?</Text>
        <Text style={styles.text}>
          Your cart currently contains items from <Text style={styles.name}>{currentName || "another restaurant"}</Text>.
        </Text>
        <Text style={[styles.text, { marginTop: -4 }]}>
          Would you like to clear your existing cart and add items from{" "}
          <Text style={styles.name}>{newName || "this restaurant"}</Text> instead?
        </Text>
      </View>
      {!loading ? (
        <Pressable accessibilityLabel="Close" hitSlop={12} onPress={onCancel} style={styles.close}>
          <X size={16} color={tw.gray500} />
        </Pressable>
      ) : null}
      <View style={styles.footer}>
        <Pressable disabled={loading} onPress={onConfirm} style={[styles.button, { backgroundColor: "#FF6A00" }, loading && { opacity: 0.7 }]}>
          {loading ? <ActivityIndicator size="small" color="#ffffff" /> : null}
          <Text style={[styles.buttonText, { color: "#ffffff", fontWeight: "700" }]}>{loading ? "Replacing..." : "Replace Cart"}</Text>
        </Pressable>
        <Pressable disabled={loading} onPress={onCancel} style={[styles.button, styles.outline, loading && { opacity: 0.5 }]}>
          <Text style={styles.buttonText}>Cancel</Text>
        </Pressable>
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  dialog: { padding: 0, maxWidth: 384, borderRadius: 16, overflow: "hidden", backgroundColor: "#ffffff" },
  body: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, gap: 12 },
  icon: { height: 44, width: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: "#fffbeb" },
  title: { fontSize: 18, fontWeight: "700", letterSpacing: -0.4, color: "#030712" },
  text: { fontSize: 14, lineHeight: 22, color: tw.gray600 },
  name: { fontSize: 14, fontWeight: "600", color: tw.gray800 },
  close: { position: "absolute", top: 16, right: 16 },
  footer: { gap: 8, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: tw.gray100, backgroundColor: "rgba(249,250,251,0.8)" },
  button: { height: 44, borderRadius: 12, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  outline: { borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff" },
  buttonText: { fontSize: 14, fontWeight: "600", color: tw.gray900 },
});
