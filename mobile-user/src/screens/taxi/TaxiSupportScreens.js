// Port of Frontend/src/modules/taxi/user/pages/Support.jsx and pages/support/*. The web pages are
// mock-ups: the chat is scripted and no button dials. Here SOS really calls and shares, the safety
// desk and "Support request" use the app's own forms, and phone/email work once the admin has set
// real ones in the business settings.
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Ambulance, Clock3, Mail, MapPinned, MessageCircle, Phone, ShieldAlert, Siren } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, View } from "react-native";
import { locateMe } from "../../lib/locate";
import { Accordion, ListTile, SectionLabel, TaxiButton, TaxiPage } from "../../components/taxi/ui";
import { Text, toast } from "../../components/ui";
import { useAppSettings } from "../../context/AppSettingsContext";
import { shadow } from "../../theme/tokens";
import { EM, G, ORANGE } from "./lib";
import { FAQS, GUIDES, TOPIC_FAQS, TOPICS } from "./supportContent";

const SUPPORT = "/taxi/support";
const REQUEST = "/profile/support?backTo=/taxi/support";
const go = (to) => () => router.push(to);

// The seeded settings hold placeholders; a wrong number is worse than none.
function useContact() {
  const { settings } = useAppSettings();
  const digits = String(settings?.phone?.number || "").replace(/\D/g, "");
  const email = String(settings?.email || "").trim();
  return {
    phone: /^[6-9]\d{9}$/.test(digits) && !/0{7}$/.test(digits) ? { dial: `+91${digits}`, text: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` } : null,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/^admin@(gmail|appzeto|example)\.com$/i.test(email) ? email : null,
  };
}

async function dial(number) {
  try {
    await Linking.openURL(`tel:${number}`);
  } catch {
    toast.error(`Could not open the phone app. Please dial ${number || "from your phone"}.`);
  }
}

export function TaxiSupportScreen() {
  return (
    <TaxiPage title="Support" subtitle="Help when you need it" backTo="/taxi" nav>
      <View>
        <SectionLabel>Quick actions</SectionLabel>
        <View style={{ gap: 10 }}>
          <ListTile icon={MessageCircle} title="Support Request" subtitle="Tell us what went wrong" onPress={go(REQUEST)} />
          <ListTile icon={Phone} tone="#0084d1" bg="#f0f9ff" title="Call Support" subtitle="Speak to customer care" onPress={go(`${SUPPORT}/call`)} />
          <ListTile icon={Siren} tone="#e7000b" bg="#fef2f2" title="Emergency SOS" subtitle="Get help immediately" onPress={go(`${SUPPORT}/sos`)} />
          <ListTile icon={Mail} tone={EM[600]} bg={EM[50]} title="Email Support" subtitle="Write to us anytime" onPress={go(`${SUPPORT}/email`)} />
        </View>
      </View>
      <View>
        <SectionLabel>Help topics</SectionLabel>
        <View style={{ gap: 8 }}>
          {TOPICS.map((t) => (
            <ListTile key={t.slug} title={t.title} subtitle={t.summary} subtitleLines={2} onPress={go(`${SUPPORT}/topics/${t.slug}`)} />
          ))}
        </View>
      </View>
    </TaxiPage>
  );
}

export function TaxiCallSupportScreen() {
  const { phone } = useContact();
  return (
    <TaxiPage title="Call Support" subtitle="Customer care" backTo={SUPPORT} gap={16}>
      <View style={[styles.card, { padding: 20, alignItems: "center" }]}>
        <View style={[styles.big, { backgroundColor: "rgba(255,106,0,0.1)" }]}>
          <Phone size={24} color={ORANGE} />
        </View>
        <Text style={styles.caps}>Customer care number</Text>
        <Text style={{ marginTop: 4, fontSize: phone ? 24 : 16, lineHeight: 32, fontWeight: phone ? "900" : "700", color: G[900] }}>{phone?.text || "Not available yet"}</Text>
        {phone ? (
          <View style={styles.hours}>
            <Clock3 size={14} color={ORANGE} />
            <Text style={{ fontSize: 11, fontWeight: "600", color: G[600] }}>24×7 · All days</Text>
          </View>
        ) : (
          <Text style={{ marginTop: 8, textAlign: "center", fontSize: 12, lineHeight: 18, color: G[500] }}>Send us a support request and we will get back to you.</Text>
        )}
      </View>
      {phone ? <TaxiButton title="Call now" icon={Phone} onPress={() => dial(phone.dial)} /> : <TaxiButton title="Send a support request" icon={MessageCircle} onPress={go(REQUEST)} />}
    </TaxiPage>
  );
}

export function TaxiEmailSupportScreen() {
  const { email } = useContact();
  const compose = () => Linking.openURL(`mailto:${email}?subject=${encodeURIComponent("Taxi support")}`).catch(() => toast.error("No email app found on this phone."));
  return (
    <TaxiPage title="Email Support" subtitle="We reply within 24 hours" backTo={SUPPORT} gap={16}>
      <View style={[styles.card, { padding: 20 }]}>
        <View style={[styles.big, { width: 48, height: 48, backgroundColor: EM[50] }]}>
          <Mail size={20} color={EM[600]} />
        </View>
        <Text heading style={{ marginTop: 12, fontWeight: "800", color: G[900] }}>Write to us</Text>
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 19.5, color: G[500] }}>Include your Ride ID, screenshots, and a short description of the issue for faster resolution.</Text>
        {email ? <Text style={styles.email}>{email}</Text> : null}
      </View>
      {email ? <TaxiButton title="Compose email" icon={Mail} onPress={compose} /> : <TaxiButton title="Send a support request" icon={MessageCircle} onPress={go(REQUEST)} />}
    </TaxiPage>
  );
}

const SOS_TIPS = [
  "Move to a well-lit, public area if it is safe to do so.",
  "Share your location with someone you trust.",
  "Note the vehicle number and driver name from the ride screen.",
  "After calling emergency services, alert our safety desk below.",
];

export function TaxiSosScreen() {
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const here = await locateMe();
      await Share.share({ message: `I need help. My location: https://www.google.com/maps?q=${here.lat},${here.lng}` });
    } catch (err) {
      toast.error(err.message || "Could not get your location.");
    } finally {
      setSharing(false);
    }
  };
  const actions = [
    [Phone, ORANGE, "#FFF4ED", "rgba(255,106,0,0.2)", "Emergency Contact", "Open your phone to call someone you trust", () => dial("")],
    [ShieldAlert, "#e7000b", "#fef2f2", "#ffc9c9", "Call Police", "Dial 112", () => dial("112")],
    [Ambulance, "#e7000b", "#fef2f2", "#ffc9c9", "Call Ambulance", "Dial 108", () => dial("108")],
    [MapPinned, "#0069a8", "#f0f9ff", "#b8e6fe", "Share Live Location", "Send your pin to trusted contacts", share, sharing],
  ];
  return (
    <TaxiPage title="Emergency SOS" subtitle="Get help immediately" backTo={SUPPORT}>
      <LinearGradient colors={["#e7000b", "#fb2c36"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sos}>
        <View style={styles.sosIcon}>
          <Siren size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 16, fontWeight: "800", color: "#fff" }}>You are in SOS mode</Text>
          <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 19.5, color: "rgba(255,255,255,0.9)" }}>Use the actions below only in a real emergency. They open your phone’s dialer with the number ready to call.</Text>
        </View>
      </LinearGradient>
      <View style={{ gap: 10 }}>
        {actions.map(([Icon, color, bg, borderColor, title, subtitle, onPress, busy]) => (
          <Pressable key={title} accessibilityRole="button" disabled={busy} onPress={onPress} style={[styles.action, { backgroundColor: bg, borderColor }]}>
            <View style={styles.actionIcon}>{busy ? <ActivityIndicator size="small" color={color} /> : <Icon size={20} color={color} />}</View>
            <View style={{ flex: 1 }}>
              <Text style={{ lineHeight: 20, fontWeight: "800", color: G[900] }}>{title}</Text>
              <Text style={{ marginTop: 2, fontSize: 11, fontWeight: "500", color: G[600] }}>{subtitle}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <View>
        <SectionLabel>Emergency instructions</SectionLabel>
        <Numbered items={SOS_TIPS} color="#e7000b" bg="#fef2f2" />
      </View>
      <TaxiButton variant="danger" title="Alert Safety Desk" onPress={go("/profile/report-safety-emergency?backTo=/taxi/support/sos")} />
    </TaxiPage>
  );
}

const Numbered = ({ items, color = ORANGE, bg = "rgba(255,106,0,0.1)" }) => (
  <View style={[styles.card, { padding: 16, gap: 10 }]}>
    {items.map((line, i) => (
      <View key={line} style={{ flexDirection: "row", gap: 10 }}>
        <View style={[styles.number, { backgroundColor: bg }]}>
          <Text style={{ fontSize: 10, lineHeight: 14, fontWeight: "800", color }}>{i + 1}</Text>
        </View>
        <Text style={styles.line}>{line}</Text>
      </View>
    ))}
  </View>
);

const SOLUTIONS = [
  "Open Rides → select the trip → check live status and driver details.",
  "Confirm pickup/drop pins match what you intended on the map.",
  "If payment is involved, verify wallet balance or retry with UPI/card.",
  "Still stuck? Send a support request with your Ride ID ready.",
];
const TIPS = [
  "Keep screenshots of the fare breakup and map route.",
  "Share the Ride ID — it speeds up resolution dramatically.",
  "For safety issues, use Emergency SOS first, then report here.",
];

export function TaxiTopicScreen() {
  const { slug } = useLocalSearchParams();
  const topic = TOPICS.find((t) => t.slug === slug);
  if (!topic) {
    return (
      <TaxiPage title="Topic not found" backTo={SUPPORT}>
        <Text style={{ marginTop: 16, textAlign: "center", color: G[500] }}>This help topic is unavailable.</Text>
      </TaxiPage>
    );
  }
  return (
    <TaxiPage title={topic.title} subtitle="Help Center" backTo={SUPPORT}>
      <View style={[styles.card, { padding: 16 }]}>
        <Text style={[styles.line, { color: G[600] }]}>We’re sorry you’re facing an issue with “{topic.title}”. Follow the steps below — most cases resolve in a few minutes without waiting on hold.</Text>
      </View>
      <View>
        <SectionLabel>Common solutions</SectionLabel>
        <Numbered items={SOLUTIONS} />
      </View>
      <View>
        <SectionLabel>Helpful tips</SectionLabel>
        <View style={[styles.card, { padding: 16, gap: 8 }]}>
          {TIPS.map((tip) => (
            <View key={tip} style={{ flexDirection: "row", gap: 8 }}>
              <View style={styles.bullet} />
              <Text style={[styles.line, { color: G[600] }]}>{tip}</Text>
            </View>
          ))}
        </View>
      </View>
      <View>
        <SectionLabel>Related FAQs</SectionLabel>
        <View style={{ gap: 8 }}>
          {TOPIC_FAQS.map((f) => (
            <Accordion key={f.question} {...f} />
          ))}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <TaxiButton title="Send a support request" icon={MessageCircle} onPress={go(REQUEST)} />
        <TaxiButton variant="outline" title="Contact Support" icon={Phone} onPress={go(`${SUPPORT}/call`)} />
      </View>
    </TaxiPage>
  );
}

// FAQs, help center and contact are opened from the profile too, which passes ?backTo=.
const useBackTo = () => useLocalSearchParams().backTo || SUPPORT;

export function TaxiFaqsScreen() {
  return (
    <TaxiPage title="FAQs" subtitle="Quick answers" backTo={useBackTo()}>
      {[...new Set(FAQS.map((f) => f.category))].map((category) => (
        <View key={category}>
          <SectionLabel>{category}</SectionLabel>
          <View style={{ gap: 8 }}>
            {FAQS.filter((f) => f.category === category).map((f) => (
              <Accordion key={f.question} question={f.question} answer={f.answer} />
            ))}
          </View>
        </View>
      ))}
    </TaxiPage>
  );
}

export function TaxiHelpCenterScreen() {
  return (
    <TaxiPage title="Help Center" subtitle="Guides & articles" backTo={useBackTo()}>
      {GUIDES.map((group) => (
        <View key={group.title}>
          <SectionLabel>{group.title}</SectionLabel>
          <View style={{ gap: 8 }}>
            {group.articles.map((a) => (
              <ListTile key={a.title} title={a.title} subtitle={`${a.readMins} min read`} onPress={go(a.to)} />
            ))}
          </View>
        </View>
      ))}
    </TaxiPage>
  );
}

export function TaxiContactScreen() {
  return (
    <TaxiPage title="Contact Support" subtitle="Choose a channel" backTo={useBackTo()} gap={10}>
      <ListTile title="Call" subtitle="Speak to customer care" onPress={go(`${SUPPORT}/call`)} />
      <ListTile title="Email" subtitle="Write to support" onPress={go(`${SUPPORT}/email`)} />
      <ListTile title="Support Request" subtitle="Tell us what went wrong" onPress={go(REQUEST)} />
    </TaxiPage>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, borderColor: G[100], backgroundColor: "#fff", ...shadow.sm },
  big: { width: 56, height: 56, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  caps: { marginTop: 16, fontSize: 11, fontWeight: "700", letterSpacing: 0.28, textTransform: "uppercase", color: G[400] },
  hours: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: G[50], paddingHorizontal: 12, paddingVertical: 6 },
  email: { marginTop: 16, borderRadius: 14, overflow: "hidden", backgroundColor: G[50], paddingHorizontal: 12, paddingVertical: 10, fontWeight: "700", color: G[900] },
  sos: { flexDirection: "row", gap: 12, borderRadius: 24, padding: 16 },
  sosIcon: { width: 44, height: 44, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.2)" },
  action: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, padding: 14 },
  actionIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.8)" },
  number: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  bullet: { marginTop: 7, width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE },
  line: { flex: 1, fontSize: 12, lineHeight: 19.5, color: G[700] },
});
