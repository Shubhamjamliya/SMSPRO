// Grocery About, Privacy and Terms (web AboutPage, PrivacyPage, TermsPage).
import { ChevronLeft, Heart, ScrollText, Shield, ShoppingBag, Truck } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Screen, Text } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { shadow, tw } from "../../theme/tokens";
import { goBack } from "./lib";

// The web grocery pages call the app "App"; only the owner's name comes from the settings.
const APP = "App";
const PRIVACY = [
  ["1. Information We Collect", "We collect information you provide directly, such as your name, address, phone number, and payment details. We also collect usage data automatically."],
  ["2. How We Use Information", "We use your data to process orders, improve our services, and communicate with you about promotions and updates."],
  ["3. Data Security", "We implement industry-standard security measures to protect your data. However, no method of transmission is 100% secure."],
  ["4. Sharing of Information", "We do not sell your personal data. We may share data with service providers (e.g., delivery partners) as necessary to fulfill your orders."],
  ["5. Your Rights", "You have the right to access, correct, or delete your personal data. Contact our support team for assistance."],
];
const terms = (owner) => [
  ["1. Acceptance of Terms", "By creating an account or using our services, you agree to comply with these terms. If you do not agree, you may not use our services."],
  ["2. Use of Service", "You must be at least 18 years old to use our services. You agree to provide accurate information during registration and to keep your account secure."],
  ["3. Orders and Payments", "All orders are subject to availability. Prices are subject to change without notice. We reserve the right to cancel orders at our discretion."],
  ["4. Intellectual Property", `All content, trademarks, and data on this app are the property of ${owner} and are protected by law.`],
  ["5. Termination", "We reserve the right to end or suspend your account at any time for violation of these terms."],
];

function Legal({ title, heading, Icon, intro, sections }) {
  return (
    <Screen background={tw.slate50}>
      <View style={styles.legalHead}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={{ padding: 8, marginLeft: -8 }}><ChevronLeft size={24} color={tw.slate600} /></Pressable>
        <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "800", color: tw.slate800 }}>{title}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 112 }}>
        <View style={styles.legal}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 24 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#f0fdf4", alignItems: "center", justifyContent: "center" }}><Icon size={24} color="#0c831f" /></View>
            <View>
              <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.slate800 }}>{heading}</Text>
              <Text style={{ fontSize: 12, fontWeight: "500", color: tw.slate500 }}>Last updated: Oct 2025</Text>
            </View>
          </View>
          <Text style={styles.body}>{intro}</Text>
          {sections.map(([head, text]) => (
            <View key={head} style={{ marginTop: 24, gap: 16 }}>
              <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate800 }}>{head}</Text>
              <Text style={styles.body}>{text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
export const QuickPrivacyScreen = () => (
  <Legal title="Privacy Policy" heading="Privacy Policy" Icon={Shield} sections={PRIVACY} intro={`At ${APP}, we take your privacy seriously. This Privacy Policy explains how we collect, use, and protect your personal information.`} />
);
export function QuickTermsScreen() {
  return (
    <Legal
      title="Terms & Conditions"
      heading="Terms of Use"
      Icon={ScrollText}
      sections={terms(useCompanyName())}
      intro={`Welcome to ${APP}. By accessing or using our mobile application and services, you agree to be bound by these Terms and Conditions.`}
    />
  );
}

const VALUES = [
  ["Customer First:", "Your satisfaction is our top priority."],
  ["Quality Assurance:", "We deliver only the freshest and best products."],
  ["Speed with Safety:", "Fast delivery without compromising on safety standards."],
];
export function QuickAboutScreen() {
  const head = (Icon, title) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
      <View style={styles.icon}><Icon size={18} color={tw.slate700} /></View>
      <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.slate800 }}>{title}</Text>
    </View>
  );
  return (
    <Screen background={tw.slate50}>
      <View style={styles.aboutHead}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={{ width: 40, height: 40, marginLeft: -4, alignItems: "center", justifyContent: "center" }}><ChevronLeft size={22} color={tw.slate800} /></Pressable>
        <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "600", letterSpacing: -0.5, color: tw.slate900 }}>About Us</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 112, gap: 16 }}>
        <View style={[styles.box, { alignItems: "center", padding: 20 }]}>
          <View style={{ padding: 12, borderRadius: 10, backgroundColor: tw.slate100, marginBottom: 12 }}><ShoppingBag size={24} color={tw.slate700} /></View>
          <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "600", letterSpacing: -0.5, color: tw.slate900, marginBottom: 4 }}>{APP}</Text>
          <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, color: tw.slate600 }}>Delivering happiness to your doorstep in minutes.</Text>
        </View>
        <View style={styles.box}>
          {head(Truck, "Our Mission")}
          <Text style={{ fontSize: 14, lineHeight: 23, color: tw.slate600 }}>To revolutionize quick commerce by providing the fastest, most reliable delivery of daily essentials, ensuring quality and convenience for every household.</Text>
        </View>
        <View style={styles.box}>
          {head(Heart, "Our Values")}
          <View style={{ gap: 12 }}>
            {VALUES.map(([name, text]) => (
              <View key={name} style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: tw.slate300 }} />
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: tw.slate600 }}><Text style={{ fontSize: 14, fontWeight: "700", color: tw.slate600 }}>{name}</Text> {text}</Text>
              </View>
            ))}
          </View>
        </View>
        <Text style={{ paddingTop: 8, textAlign: "center", fontSize: 12, color: tw.slate400 }}>© {new Date().getFullYear()} {APP}. All rights reserved.</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  legalHead: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#ffffff", ...shadow.sm },
  legal: { borderRadius: 32, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", padding: 24, ...shadow.sm },
  body: { fontSize: 14, lineHeight: 23, color: tw.slate600 },
  aboutHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(226,232,240,0.6)" },
  box: { borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", padding: 16 },
  icon: { width: 36, height: 36, borderRadius: 10, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center" },
});
