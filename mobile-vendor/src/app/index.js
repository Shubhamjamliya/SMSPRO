import { Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import Screen from "../components/ui/Screen";
import { colors, radius } from "../theme/tokens";

// Mirrors the web's /all/vendorapps picker (VendorAppsScreen.jsx). Each card opens that
// partner app's login; a signed-in partner goes straight to their own app.
const VENDOR_APPS = [
  { id: "restaurant", title: "Login to Restaurant", tagline: "Manage menu & orders", href: "/restaurant/login" },
  { id: "seller", title: "Login to Seller App", tagline: "Sell your products", href: "/seller/login" },
  { id: "service_provider", title: "Login to Vendor App", tagline: "Home service provider", href: "/service-provider/login" },
  { id: "contractor", title: "Login to Contractor", tagline: "Construction projects", href: "/contractor/login" },
];

const HOME = { seller: "/seller", contractor: "/contractor", restaurant: "/restaurant", service_provider: "/service-provider" };

export default function RolePicker() {
  const router = useRouter();
  const { ready, role } = useAuth();
  if (ready && role && HOME[role]) return <Redirect href={HOME[role]} />;
  return (
    <Screen>
      <Text style={styles.brand}>
        SMS<Text style={{ color: colors.primary }}>PRO</Text>
      </Text>
      <Text style={styles.sub}>PARTNER APPS</Text>
      <Text style={styles.heading}>Choose your app</Text>
      <View style={{ gap: 12 }}>
        {VENDOR_APPS.map((app) => (
          <Pressable key={app.id} style={styles.card} onPress={() => router.push(app.href)}>
            <Text style={styles.title}>{app.title}</Text>
            <Text style={styles.tagline}>{app.tagline}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { fontSize: 26, fontWeight: "800", color: colors.text },
  sub: { fontSize: 9, letterSpacing: 2, color: colors.muted, marginTop: 4 },
  heading: { fontSize: 22, fontWeight: "700", color: colors.text, marginTop: 24, marginBottom: 12 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  tagline: { fontSize: 13, color: colors.muted, marginTop: 4 },
});
