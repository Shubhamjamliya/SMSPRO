// Sticky bottom bar: payment method and the checkout button.
import { LinearGradient } from "expo-linear-gradient";
import { Banknote, ChevronRight, Wallet, Zap } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../ui";
import { C, cs, money } from "./cartStyles";

const METHODS = {
  wallet: { Icon: Wallet, label: "Wallet" },
  razorpay: { Icon: Zap, label: "Online Payment" },
  cash: { Icon: Banknote, label: "Cash on Delivery" },
};

export default function PaymentBar({ method, wallet, totals, busy, disabled, label, onChangeMethod, onSubmit }) {
  const insets = useSafeAreaInsets();
  const { Icon, label: methodLabel } = METHODS[method];
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + 10 }]}>
      <Pressable onPress={onChangeMethod} style={[cs.between, styles.method]}>
        <View style={[cs.row, { gap: 10 }]}>
          <View style={styles.icon}>
            <Icon size={16} color={C.orange} />
          </View>
          <View>
            <Text style={[cs.eyebrow, { fontSize: 9, lineHeight: 12, letterSpacing: 1.3 }]}>Paying with</Text>
            <View style={[cs.row, { gap: 6 }]}>
              <Text style={[cs.t14, cs.black, { color: C.ink }]}>{methodLabel}</Text>
              {method === "wallet" ? <Text style={styles.balance}>{money(wallet)}</Text> : null}
            </View>
          </View>
        </View>
        <View style={[cs.row, styles.change]}>
          <Text style={[cs.t10, cs.black, cs.orange, { letterSpacing: 1 }]}>CHANGE</Text>
          <ChevronRight size={14} color={C.orange} />
        </View>
      </Pressable>
      <Pressable onPress={onSubmit} disabled={disabled} style={({ pressed }) => [styles.shadow, pressed && { transform: [{ scale: 0.985 }] }, disabled && { opacity: 0.5 }]}>
        <LinearGradient colors={["#FF6A00", "#f97316"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.submit}>
          <View style={styles.amount}>
            <Text style={[cs.t14, cs.black, { color: "#fff" }]}>{money(totals.total)}</Text>
            <Text style={styles.sub}>{totals.savings > 0 ? `SAVED ${money(totals.savings)}` : "TO PAY"}</Text>
          </View>
          <View style={[cs.row, { gap: 4, flex: 1, justifyContent: "center" }]}>
            <Text style={{ fontSize: 14, fontWeight: "900", color: "#fff", letterSpacing: 0.35 }}>{busy ? "Processing..." : label}</Text>
            <ChevronRight size={16} color="#fff" />
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 1, borderColor: "rgba(0,0,0,0.05)", backgroundColor: "#fff", boxShadow: "0px -10px 30px rgba(15,23,42,0.12)", paddingHorizontal: 12, paddingTop: 10, gap: 8 },
  method: { borderRadius: 12, borderWidth: 1, borderColor: C.g100, backgroundColor: C.g50, paddingHorizontal: 10, paddingVertical: 8 },
  icon: { width: 36, height: 36, borderRadius: 8, backgroundColor: C.tint, alignItems: "center", justifyContent: "center" },
  balance: { fontSize: 10, lineHeight: 14, fontWeight: "700", color: C.green, backgroundColor: "#f0fdf4", borderRadius: 4, paddingHorizontal: 4 },
  change: { gap: 2, borderRadius: 8, backgroundColor: C.tint, paddingHorizontal: 8, paddingVertical: 4 },
  shadow: { borderRadius: 12, boxShadow: "0px 10px 15px -3px rgba(255,105,0,0.25)" },
  submit: { height: 48, borderRadius: 12, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  amount: { borderRightWidth: 1, borderColor: "rgba(255,255,255,0.25)", paddingRight: 12 },
  sub: { fontSize: 9, lineHeight: 12, fontWeight: "800", color: "rgba(255,255,255,0.8)", letterSpacing: 0.4 },
});
