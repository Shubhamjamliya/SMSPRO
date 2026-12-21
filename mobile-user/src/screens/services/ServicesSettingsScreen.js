// Web Settings (/services/settings). The web also lists languages, but the translation address it
// calls is not mounted on the server, so choosing one changes nothing; left out until it is.
import { ChevronRight, LogOut, Shield, Trash2, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import hs from "../../api/homeservice";
import { useAction, useLoad } from "../../components/kit";
import { ConfirmBox } from "../../components/services/BookingDialogs";
import { H, HsButton, HsHeader } from "../../components/services/ui";
import { BottomSheet, Screen, Text, toast } from "../../components/ui";
import useSignOut from "../../hooks/useSignOut";

const PRIVACY = "Your data security and privacy is our top priority. We only collect essential name, address and phone data to match you with verified service partners.";
export const paragraphs = (text) => String(text || "").split(/\r?\n/).map((p) => p.trim()).filter(Boolean);

function Row({ Icon, tint, color, title, text, ink = H.text, right, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.row, (pressed || disabled) && { opacity: 0.6 }]}>
      <View style={[styles.icon, { backgroundColor: tint }]}><Icon size={19} color={color} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: ink }}>{title}</Text>
        {text ? <Text style={{ fontSize: 11, lineHeight: 16, color: H.sub }}>{text}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

function PrivacySheet({ visible, onClose }) {
  const { data, loading } = useLoad(() => hs.getConfig(), [], { silent: true });
  const text = data?.settings?.privacyPolicy || PRIVACY;
  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden", backgroundColor: H.card }}>
      <LinearGradient colors={["#0f172b", "#1d293d"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.head}>
        <Shield size={19} color="#00d492" />
        <Text heading style={{ flex: 1, fontSize: 15, lineHeight: 19, fontWeight: "600", color: "#fff" }}>Privacy & Data Policy</Text>
        <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={styles.close}><X size={14} color="#fff" /></Pressable>
      </LinearGradient>
      <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10, padding: 19 }}>
        {(loading && !data ? ["Loading Privacy Policy..."] : paragraphs(text)).map((p, i) => (
          <Text key={i} style={{ fontSize: 11.5, lineHeight: 18, color: H.text }}>{p}</Text>
        ))}
      </ScrollView>
      <View style={styles.foot}>
        <HsButton title="Close" onPress={onClose} style={{ height: 34, borderRadius: 14 }} textStyle={{ fontSize: 11 }} />
      </View>
    </BottomSheet>
  );
}

export default function ServicesSettingsScreen() {
  const signOut = useSignOut();
  const [ask, setAsk] = useState(null);
  const [privacy, setPrivacy] = useState(false);
  const [busy, run] = useAction();

  const leave = () => run(async () => {
    await signOut();
    toast.success("Logged out successfully");
  });
  const remove = () => run(async () => {
    await hs.deleteProfile();
    await signOut();
    toast.success("Account deleted successfully");
  }, { errorFallback: "Failed to delete account. Please try again later." });

  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="Settings" box={38} size={19} />
      <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 48 }}>
        <Text heading style={{ marginBottom: 15, fontSize: 15, lineHeight: 22, fontWeight: "600", color: H.text }}>Account</Text>
        <View style={{ gap: 12 }}>
          <Row Icon={LogOut} tint="#FDE4E6" color="#fb2c36" title="Log Out" ink="#fb2c36" disabled={busy} onPress={() => setAsk({ title: "Log Out", message: "Are you sure you want to log out?", label: "Log Out", onConfirm: leave })} />
          <Row Icon={Trash2} tint="#fff" color={H.muted} title="Delete Account" text="Permanently remove your data" disabled={busy} onPress={() => setAsk({ title: "Delete Account", message: "Are you sure you want to delete your Home Services account? This action is irreversible.", label: "Delete", onConfirm: remove })} />
        </View>
        <View style={{ marginTop: 22 }}>
          <Row Icon={Shield} tint="#FFEFE0" color="#00bc7d" title="Privacy & data" right={<ChevronRight size={19} color={H.sub} />} onPress={() => setPrivacy(true)} />
        </View>
      </ScrollView>
      <ConfirmBox ask={ask} onClose={() => setAsk(null)} />
      <PrivacySheet visible={privacy} onClose={() => setPrivacy(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 61, flexDirection: "row", alignItems: "center", gap: 11, padding: 15, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
  icon: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 19, paddingVertical: 15 },
  close: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
  foot: { flexDirection: "row", justifyContent: "flex-end", padding: 13, borderTopWidth: 1, borderTopColor: H.border, backgroundColor: "#fff" },
});
