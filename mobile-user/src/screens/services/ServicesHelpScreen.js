// Web HelpSupport (/services/help-support). Its question list and ticket form are never shown there.
import { Mail, MessageCircle, Phone } from "lucide-react-native";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { H, HsHeader } from "../../components/services/ui";
import { Screen, Text, toast } from "../../components/ui";
import { useAppSettings } from "../../context/AppSettingsContext";
import { firstPhone } from "./booking";

const open = (url) => Linking.openURL(url).catch(() => toast.error("No app can open this"));

export default function ServicesHelpScreen() {
  const { settings } = useAppSettings();
  const { data } = useLoad(() => hs.getConfig(), [], { silent: true });
  const info = data?.settings || {};
  const email = info.supportEmail || settings?.email || settings?.supportEmail || "";
  const phone = firstPhone(info.supportPhone);
  const whatsapp = String(info.supportWhatsapp || "").replace(/\D/g, "");
  const ways = [
    ["WhatsApp", MessageCircle, "#25D366", whatsapp && `https://wa.me/${whatsapp}`],
    ["Email", Mail, "#10B981", email && `mailto:${email}`],
    ["Call", Phone, "#F59E0B", phone && `tel:${phone}`],
  ];
  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="Help Center" size={19} />
      <ScrollView contentContainerStyle={{ padding: 15, paddingTop: 34 }}>
        <View style={{ borderTopWidth: 1, borderTopColor: H.divider, paddingTop: 15 }}>
          <Text heading style={{ marginBottom: 11, fontSize: 15, lineHeight: 22, fontWeight: "600", textAlign: "center", color: H.text }}>Contact Us</Text>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 30, paddingVertical: 8 }}>
            {ways.map(([name, Icon, color, url]) => (
              <Pressable key={name} accessibilityRole="button" onPress={() => (url ? open(url) : toast(`${name === "Call" ? "Phone" : name} support is currently unavailable`))} style={({ pressed }) => [{ alignItems: "center", gap: 6 }, pressed && { opacity: 0.7 }]}>
                <View style={styles.round}><Icon size={17} color={color} /></View>
                <Text style={{ fontSize: 9, lineHeight: 13, fontWeight: "800", letterSpacing: 0.45, textTransform: "uppercase", color: H.sub }}>{name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  round: { width: 41, height: 41, borderRadius: 21, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, alignItems: "center", justifyContent: "center", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
});
