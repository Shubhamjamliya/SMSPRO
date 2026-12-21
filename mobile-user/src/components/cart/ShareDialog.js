// The cart Share dialog (Cart.jsx).
import { Copy, Mail, MessageCircle, Send, Share2, X } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Dialog, Text } from "../ui";
import { radius, tw } from "../../theme/tokens";
import { useCartPalette } from "./palette";

export default function ShareDialog({ visible, onClose, onSystemShare, onTarget, onCopy }) {
  const p = useCartPalette();
  const items = [
    { key: "system", label: "Share via system apps", Icon: Share2, onPress: onSystemShare },
    { key: "whatsapp", label: "WhatsApp", Icon: MessageCircle, onPress: () => onTarget("whatsapp") },
    { key: "telegram", label: "Telegram", Icon: Send, onPress: () => onTarget("telegram") },
    { key: "email", label: "Email", Icon: Mail, onPress: () => onTarget("email") },
    { key: "copy", label: "Copy link", Icon: Copy, onPress: onCopy },
  ];
  return (
    <Dialog visible={visible} onClose={onClose} style={[styles.shareDialog, { backgroundColor: p.card }]}>
      <View style={[styles.shareHeader, { borderColor: p.isDark ? tw.gray800 : tw.gray200 }]}>
        <Text numberOfLines={1} style={[styles.shareTitle, { color: p.white900 }]}>
          Share
        </Text>
        <Pressable accessibilityLabel="Close share modal" onPress={onClose} style={styles.shareClose}>
          <X size={16} color={p.isDark ? tw.gray300 : tw.gray600} />
        </Pressable>
      </View>
      <View style={styles.shareBody}>
        {items.map(({ key, label, Icon, onPress }) => (
          <Pressable
            key={key}
            onPress={onPress}
            style={({ pressed }) => [
              styles.shareItem,
              { borderColor: p.border },
              pressed && { backgroundColor: p.isDark ? tw.gray800 : tw.gray50 },
            ]}
          >
            <Icon size={20} color={p.isDark ? tw.gray300 : tw.gray700} />
            <Text style={[styles.shareLabel, { color: p.white900 }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  shareDialog: { padding: 0, width: "92%", maxWidth: 448, borderRadius: radius["2xl"], borderWidth: 0 },
  shareHeader: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  shareTitle: { fontSize: 18, fontWeight: "600" },
  shareClose: { padding: 4, borderRadius: 6 },
  shareBody: { paddingHorizontal: 20, paddingVertical: 16, gap: 8 },
  shareItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  shareLabel: { fontSize: 14, fontWeight: "500" },
});
