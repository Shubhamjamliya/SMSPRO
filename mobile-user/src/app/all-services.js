// Every enabled service in one grid ("View All" on the hub and the hub's Services tab).
// Mirrors the web /all-services route.
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import ServiceCard, { useHubServices } from "../components/hub/ServiceCard";
import { NAV_CLEARANCE } from "../components/shell/floating";
import { Text } from "../components/ui";
import { Skeleton } from "../components/ui/primitives";
import { HUB } from "../lib/modules";

export default function AllServices() {
  const router = useRouter();
  const { services, loading } = useHubServices();

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable
          hitSlop={8}
          style={styles.back}
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        >
          <ArrowLeft size={22} color={HUB.text} />
        </Pressable>
        <Text heading={false} style={styles.title}>All Services</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>Everything SMSPRO does for you, in one place.</Text>
        <View style={styles.grid}>
          {loading && services.length === 0
            ? [0, 1, 2, 3].map((i) => <Skeleton key={i} style={styles.skeleton} />)
            : services.map((m, i) => <ServiceCard key={m.id} item={m} index={i} onPress={() => router.push(m.path)} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: HUB.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", borderWidth: 1, borderColor: HUB.line, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: HUB.text, letterSpacing: -0.4 },
  content: { paddingHorizontal: 16, paddingBottom: NAV_CLEARANCE },
  subtitle: { fontSize: 13, color: HUB.muted, marginTop: 4, marginBottom: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 },
  skeleton: { width: "48.3%", aspectRatio: 0.93, borderRadius: 20, backgroundColor: "#EEE7DC" },
});
