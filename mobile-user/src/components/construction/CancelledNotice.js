// Web amc/shared/CancelledNotice.jsx: a cancelled booking, as the customer sees it — why, and
// what came back to their wallet. Used by construction site visits and AMC plans.
import { router } from "expo-router";
import { Wallet, XCircle } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { fullMoney } from "../../api/construction";
import { Text } from "../ui";
import { dateTime, S } from "./ui";

export default function CancelledNotice({ cancellation }) {
  if (!cancellation) return null;
  const { reason, refunded, at } = cancellation;
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <XCircle size={16} color="#9f0712" />
        <Text heading={false} style={{ fontSize: 15, lineHeight: 22, fontWeight: "800", color: "#9f0712" }}>Booking cancelled</Text>
      </View>
      {at ? <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 16, fontWeight: "500", color: "rgba(193,0,7,0.7)" }}>{dateTime(at)}</Text> : null}
      {reason ? (
        <Text style={{ marginTop: 8, fontSize: 13, lineHeight: 19, color: "#8b0836" }}>
          <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: "700", color: "#8b0836" }}>Reason:</Text> {reason}
        </Text>
      ) : null}
      {refunded > 0 ? (
        <View style={{ marginTop: 12, borderRadius: 12, backgroundColor: "#fff", padding: 12 }}>
          <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: "700", color: "#007a55" }}>{fullMoney(refunded)} refunded to your wallet</Text>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push("/wallet?from=construction")} style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Wallet size={14} color={S[700]} />
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[700], textDecorationLine: "underline" }}>View wallet</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, borderColor: "#ffccd3", backgroundColor: "#fff1f2", padding: 16 },
});
