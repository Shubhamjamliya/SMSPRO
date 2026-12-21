// Port of Frontend/src/modules/DeliveryV2/pages/help/ShowIdCardV2.jsx.
import { Image } from "expo-image";
import { X } from "lucide-react-native";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getProfile } from "../../api/delivery";
import { PrimaryButton, SLATE, Text, goBack, useLoad } from "../../components/kit";
import useCompanyName from "../../hooks/useCompanyName";
import assetUrl from "../../lib/assetUrl";

const avatar = (name) => `https://ui-avatars.com/api/?name=${encodeURIComponent(name || "Delivery Partner")}&background=ff8100&color=fff&size=256`;

export default function IdCardScreen() {
  const companyName = useCompanyName();
  const { data: p, loading, refreshing, refresh } = useLoad(getProfile, []);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: SLATE[100], gap: 12 }}>
        <ActivityIndicator color={SLATE[600]} />
        <Text style={{ color: SLATE[600] }}>Loading ID card...</Text>
      </View>
    );
  }
  if (!p) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: SLATE[100], padding: 24 }}>
        <Text style={{ color: SLATE[600], marginBottom: 16 }}>Failed to load ID card data</Text>
        <PrimaryButton title="Go Back" onPress={() => goBack("/profile")} />
      </View>
    );
  }

  const status = String(p.status || (p.isActive ? "active" : "inactive")).toLowerCase();
  const statusColor = ["active", "approved"].includes(status) ? "#22C55E" : status === "pending" ? "#EAB308" : ["suspended", "blocked"].includes(status) ? "#EF4444" : "#6B7280";
  const validTill = (() => {
    const d = p.createdAt ? new Date(p.createdAt) : new Date();
    if (p.createdAt) d.setFullYear(d.getFullYear() + 1);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  })();
  const vehicle = [p.vehicle?.type ? p.vehicle.type[0].toUpperCase() + p.vehicle.type.slice(1) : "", p.vehicle?.number].filter(Boolean).join(" - ");
  const photo = assetUrl(p.profileImage?.url || p.documents?.photo) || avatar(p.name);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }} edges={["top"]}>
      <ScrollView style={{ backgroundColor: "#fff" }} contentContainerStyle={{ flexGrow: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={["#EF4444"]} />}>
        <View style={styles.top}>
          <Pressable onPress={() => goBack("/profile")} style={styles.close} accessibilityLabel="Close">
            <X size={24} color="#000" />
          </Pressable>
          <View style={styles.photoRing}>
            <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" />
          </View>
        </View>
        <View style={{ paddingTop: 88, paddingHorizontal: 24, paddingBottom: 48, alignItems: "center" }}>
          <Text style={{ fontSize: 12, fontWeight: "900", letterSpacing: 3.6, color: "#EF4444", marginBottom: 8 }}>{companyName.toUpperCase()}</Text>
          <Text style={{ fontSize: 36, fontWeight: "900", lineHeight: 40 }}>PARTNER</Text>
          <Text style={{ fontSize: 20, fontWeight: "700", color: SLATE[400], letterSpacing: 2, marginBottom: 24 }}>ID CARD</Text>
          <Text style={[styles.status, { backgroundColor: statusColor }]}>{(status[0]?.toUpperCase() + status.slice(1)).toUpperCase()}</Text>

          <View style={{ alignItems: "center", marginTop: 32 }}>
            <Text style={{ fontSize: 24, fontWeight: "900", textAlign: "center" }}>{String(p.name || "Delivery Partner").toUpperCase()}</Text>
            <Text style={styles.caption}>FULL NAME</Text>
          </View>
          <View style={{ flexDirection: "row", width: "100%", marginTop: 28 }}>
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "900" }}>{p.deliveryId || String(p._id || "").slice(-8).toUpperCase() || "N/A"}</Text>
              <Text style={styles.caption}>PARTNER ID</Text>
            </View>
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "900" }}>{p.phone || "N/A"}</Text>
              <Text style={styles.caption}>MOBILE</Text>
            </View>
          </View>
          {vehicle ? (
            <View style={styles.vehicle}>
              <Text style={{ fontSize: 14, fontWeight: "900" }}>{vehicle.toUpperCase()}</Text>
              <Text style={styles.caption}>REGISTERED VEHICLE</Text>
            </View>
          ) : null}
          <View style={{ borderTopWidth: 1, borderTopColor: SLATE[100], marginTop: 28, paddingTop: 16 }}>
            <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, textAlign: "center", lineHeight: 20 }}>
              THIS ID CARD IS ISSUED FOR ESSENTIAL DELIVERY SERVICES ONLY.{"\n"}VALID ON: {validTill.toUpperCase()}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { height: 160, backgroundColor: "#D1D5DB" },
  close: { position: "absolute", top: 16, right: 16, padding: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.6)", zIndex: 2 },
  photoRing: { position: "absolute", bottom: -78, alignSelf: "center", padding: 6, borderRadius: 999, backgroundColor: "#fff", boxShadow: "0px 12px 30px rgba(0,0,0,0.25)" },
  photo: { width: 144, height: 144, borderRadius: 72, borderWidth: 4, borderColor: SLATE[100] },
  status: { color: "#fff", paddingHorizontal: 32, paddingVertical: 10, borderRadius: 999, overflow: "hidden", fontSize: 12, fontWeight: "900", letterSpacing: 2.4 },
  caption: { fontSize: 9, fontWeight: "700", color: SLATE[400], letterSpacing: 1.5, marginTop: 4 },
  vehicle: { alignItems: "center", backgroundColor: SLATE[50], padding: 16, borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], marginTop: 28, alignSelf: "stretch" },
});
