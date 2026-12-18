// Web Rewards (/services/rewards): the Home Services referral code and what it has earned.
import * as Clipboard from "expo-clipboard";
import { Check, Copy, Gift } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import HsBell from "../../components/services/Bell";
import { H, HsHeader } from "../../components/services/ui";
import { Messenger, WhatsApp } from "../../components/ui/BrandIcons";
import { Screen, Text, toast } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { useCompanyName } from "../../context/AppSettingsContext";

const GREEN = "#009966";

const Caption = ({ children, style }) => <Text style={[styles.caption, style]}>{children}</Text>;

function ShareButton({ label, color, onPress, children, ink = H.sub }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [{ alignItems: "center", gap: 4 }, pressed && { opacity: 0.7 }]}>
      <View style={[styles.round, { backgroundColor: color }]}>{children}</View>
      <Text style={{ fontSize: 9, lineHeight: 13, fontWeight: "700", color: ink }}>{label}</Text>
    </Pressable>
  );
}

export default function ServicesRewardsScreen() {
  const company = useCompanyName();
  const { data, refreshing, refresh } = useLoad(() => hs.getReferralDetails());
  const [copied, setCopied] = useState(null); // "code" | "link"
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const code = data?.referralCode || "";
  const mine = data?.referrerReward ?? 100;
  const theirs = data?.refereeReward ?? 100;
  const link = `${WEB_ORIGIN}/user/auth/login?ref=${encodeURIComponent(code)}`;

  const copy = async (what) => {
    if (!code) return;
    try {
      await Clipboard.setStringAsync(what === "code" ? code : link);
    } catch {
      toast.error("Failed to copy");
      return;
    }
    toast.success(what === "code" ? "Referral code copied!" : "Link copied to clipboard!");
    setCopied(what);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2500);
  };
  const open = (url, fallback) => code && Linking.openURL(url).catch(() => (fallback ? Linking.openURL(fallback) : Promise.reject(new Error()))).catch(() => toast.error("Could not open the app"));
  const message = `Join ${company} using my referral code ${code} and get ₹${theirs} welcome reward in your wallet! ${link}`;

  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="Refer & Earn" background={H.card} icon={<Gift size={19} color={H.brand} style={{ marginRight: -4 }} />} right={<HsBell />} />
      <ScrollView contentContainerStyle={{ gap: 15, padding: 11, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}>
        <View style={[styles.card, { gap: 14 }]}>
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <Pattern id="dots" width={20} height={20} patternUnits="userSpaceOnUse"><Circle cx={10} cy={10} r={1} fill={H.text} fillOpacity={0.08} /></Pattern>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#dots)" />
          </Svg>
          <View style={{ flexDirection: "row", gap: 11 }}>
            <View style={{ flex: 1 }}>
              <Text heading style={{ marginBottom: 2, fontSize: 15, lineHeight: 22, fontWeight: "600", color: H.text }}>Refer and get FREE services</Text>
              <Text style={{ fontSize: 11, lineHeight: 18, color: H.sub }}>Invite friends. They get ₹{theirs} on signup. You get ₹{mine} on first booking completion.</Text>
            </View>
            <View style={styles.gift}><Text style={{ fontSize: 19, lineHeight: 26 }}>🎁</Text></View>
          </View>
          <View style={styles.code}>
            <View>
              <Caption>Referral Code</Caption>
              <Text selectable style={{ fontFamily: "monospace", fontSize: 15, lineHeight: 22, fontWeight: "700", letterSpacing: 0.4, color: H.text }}>{code || "DM-XXXXXX"}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Copy code" hitSlop={8} onPress={() => copy("code")} style={[styles.copy, copied === "code" && { backgroundColor: GREEN }]}>
              {copied === "code" ? <Check size={11} color="#fff" strokeWidth={3} /> : <Copy size={11} color={GREEN} />}
              <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: copied === "code" ? "#fff" : GREEN }}>{copied === "code" ? "Copied" : "Copy"}</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 13 }}>
            {[["Total Referrals", data?.successfulReferrals || 0, GREEN], ["Total Earnings", `₹${data?.totalEarnings || 0}`, "#009689"]].map(([label, value, color]) => (
              <View key={label} style={styles.stat}>
                <Caption>{label}</Caption>
                <Text heading style={{ fontSize: 17, lineHeight: 26, fontWeight: "700", color }}>{value}</Text>
              </View>
            ))}
          </View>
          <View>
            <Caption style={{ marginBottom: 6 }}>Refer via</Caption>
            <View style={{ flexDirection: "row", gap: 15 }}>
              <ShareButton label="Whatsapp" color="#25D366" onPress={() => open(`https://wa.me/?text=${encodeURIComponent(message)}`)}><WhatsApp size={17} color="#fff" /></ShareButton>
              <ShareButton label="Messenger" color="#0084FF" onPress={() => open(`fb-messenger://share/?link=${encodeURIComponent(link)}`, `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`)}><Messenger size={15} color="#fff" /></ShareButton>
              <ShareButton label={copied === "link" ? "Copied!" : "Copy Link"} ink={copied === "link" ? "#10b981" : H.sub} color={copied === "link" ? "#007a55" : GREEN} onPress={() => copy("link")}>
                {copied === "link" ? <Check size={15} color="#fff" strokeWidth={3} /> : <Copy size={15} color="#fff" />}
              </ShareButton>
            </View>
          </View>
        </View>
        <View style={styles.card}>
          <Text heading style={{ marginBottom: 11, fontSize: 11.5, lineHeight: 15, fontWeight: "600", color: H.text }}>How it works?</Text>
          <View style={{ gap: 7 }}>
            <View style={styles.line} />
            {["Invite friends & get rewarded", `They get ₹${theirs} wallet bonus instantly upon signup`, `You get ₹${mine} once their first booking is completed`].map((step, i) => (
              <View key={step} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                <View style={styles.number}><Text style={{ fontSize: 10, lineHeight: 14, fontWeight: "900", color: H.text }}>{i + 1}</Text></View>
                <Text style={{ flex: 1, fontSize: 11, lineHeight: 16, fontWeight: "700", color: H.sub }}>{step}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 15, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, overflow: "hidden" },
  gift: { width: 37, height: 37, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#fcc800", transform: [{ rotate: "12deg" }] },
  code: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 7, paddingHorizontal: 11, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  caption: { marginBottom: 2, fontSize: 9, lineHeight: 13.5, fontWeight: "800", letterSpacing: 0.9, textTransform: "uppercase", color: H.muted },
  copy: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 11, paddingVertical: 4, borderRadius: 10, backgroundColor: "#ecfdf5" },
  stat: { flex: 1, alignItems: "center", padding: 9, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  round: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  line: { position: "absolute", left: 10.5, top: 8, bottom: 8, width: 2, backgroundColor: H.border },
  number: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: H.border, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
});
