// Port of DeliveryV2 components/modals/renderers/OrderSummaryRenderers.jsx: full-screen
// "Well Done!" with the earnings added, coloured by module.
import { ArrowRight, CheckCircle, Package, Star, Wallet } from "lucide-react-native";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getFeedEarnings } from "../../lib/delivery/feedRequestFormatters";
import { isPorterActiveOrder } from "../../lib/delivery/porterTripFlow";
import { SLATE, Text } from "../kit";

export default function OrderSummary({ order, onDone }) {
  const earnings = getFeedEarnings(order);
  const isPorter = isPorterActiveOrder(order);
  const type = String(order?.module || order?.orderType || order?.serviceType || order?.type || order?.jobType || "").toLowerCase();
  let color = "#22C55E";
  let prefix = "FOD";
  if (type === "taxi" || type === "ride") {
    color = "#FF6A00";
    prefix = "TXI";
  } else if (isPorter || type === "parcel" || type === "porter") {
    color = "#2F6BFF";
    prefix = "PAR";
  } else if (type === "quick" || type === "quick_commerce" || type === "quick-commerce") {
    color = "#2563EB";
    prefix = "QCM";
  }
  const ref = order?.tripNumber || order?.rideNumber || order?.orderId || order?.displayOrderId || `${prefix}-—`;
  const overtime = Number(order?.fare?.waiting || 0);
  const billableMin = Number(order?.billableLoadingMin || order?.fare?.billableLoadingMin || 0);
  const fareTotal = Number(order?.fare?.total ?? order?.total ?? 0);
  const method = String(order?.payment?.method || order?.paymentMethod || "").toLowerCase();
  const isCash = method === "cash" || method === "cod";

  return (
    <Modal visible animationType="fade" onRequestClose={onDone} statusBarTranslucent>
      <SafeAreaView style={{ flex: 1, backgroundColor: color }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <View style={{ width: "100%", maxWidth: 384, alignItems: "center" }}>
            <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginBottom: 32 }}>
              <CheckCircle size={64} color={color} />
            </View>
            <Text style={{ fontSize: 46, fontWeight: "700", color: "#fff" }}>Well Done!</Text>
            <Text style={{ fontSize: 18, color: "rgba(255,255,255,0.9)", marginBottom: 36, marginTop: 6 }}>
              {isPorter ? "Parcel delivered successfully." : "Trip completed successfully."}
            </Text>
            <View style={{ alignSelf: "stretch", backgroundColor: "#fff", borderRadius: 24, padding: 28, marginBottom: 28 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 6 }}>
                <Star size={16} color="#F87171" fill="#F87171" />
                <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5 }}>EARNINGS ADDED</Text>
                <Star size={16} color="#F87171" fill="#F87171" />
              </View>
              <Text style={{ fontSize: 56, fontWeight: "700", textAlign: "center", letterSpacing: -2, marginBottom: 14 }}>₹{Number(earnings || 0).toFixed(0)}</Text>
              {isPorter && (overtime > 0 || billableMin > 0) ? (
                <View style={{ backgroundColor: "#F8FAFC", borderRadius: 16, padding: 14, marginBottom: 14, gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 }}>
                    <Package size={14} color="#94A3B8" />
                    <Text style={{ fontSize: 11, fontWeight: "700", color: "#94A3B8" }}>FARE BREAKDOWN</Text>
                  </View>
                  {[
                    ["Trip fare", Number(order?.fareEstimateTotal || 0)],
                    [`Loading overtime (${billableMin} min)`, overtime],
                  ].map(([k, v]) => (
                    <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: "#475569" }}>{k}</Text>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: "#475569" }}>₹{v.toFixed(0)}</Text>
                    </View>
                  ))}
                  <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingTop: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700" }}>{isCash ? "Collected" : "Total"}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "700" }}>₹{fareTotal.toFixed(0)}</Text>
                  </View>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], backgroundColor: SLATE[50], paddingVertical: 12 }}>
                <Wallet size={20} color={SLATE[700]} />
                <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[700] }}>Transferred to Wallet</Text>
              </View>
            </View>
            <Pressable onPress={onDone} style={({ pressed }) => [{ alignSelf: "stretch", height: 64, borderRadius: 16, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }, pressed && { transform: [{ scale: 0.97 }] }]}>
              <Text style={{ fontSize: 20, fontWeight: "700", color }}>Go Back Home</Text>
              <ArrowRight size={24} color={color} />
            </Pressable>
            <Text style={{ marginTop: 36, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, color: "rgba(255,255,255,0.5)" }}>
              {`${isPorter ? "TRIP" : "ORDER"} REFERENCE: ${ref}`}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
