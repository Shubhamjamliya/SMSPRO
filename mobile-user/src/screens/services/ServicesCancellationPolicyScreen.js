// Web CancellationPolicy (/services/cancellation-policy); the admin can change every text.
import { CircleAlert, CircleCheckBig, Clock, Info } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { useLoad } from "../../components/kit";
import { H, HsButton, hsBack, HsHeader } from "../../components/services/ui";
import { Screen, Text } from "../../components/ui";

const DEFAULTS = {
  freeCancellationTitle: "Free Cancellation",
  freeCancellationDesc: "Until professional is assigned",
  lateFeeTitle: "Late Fee",
  lateFeeDesc: "If cancelled after assignment",
  stage1Title: "Before Journey Start",
  stage1Desc: "Any time before professional starts travel",
  stage1RefundText: "Full Refund • No Fee",
  stage2Title: "Journey Started",
  stage2Desc: "When professional is on the way",
  stage2RefundText: "₹{penalty} Cancellation Penalty Applies",
  stage3Title: "Professional Arrived",
  stage3Desc: "When professional reaches your location",
  stage3RefundText: "₹{visitingCharges} Visiting Charges Apply",
  whyChargeTitle: "Why do we charge a fee?",
  whyChargeSubtitle: "To support our professionals time & effort",
  whyChargeDetails:
    "Our service partners reserve their time exclusively for your booking and may travel significant distances. The cancellation fee compensates them for their lost time and travel expenses if a confirmed booking is cancelled last minute.",
  rescheduleTitle: "Need to change plans?",
  rescheduleDesc: "Instead of cancelling, you can reschedule your booking for free up to 2 hours before the service time.",
  rescheduleButtonLabel: "Go Back to Booking",
};
// icon, dot, then text/background/border of the refund label
const STAGES = [
  [1, CircleCheckBig, "#00c950", "#4ade80", "#E9FBF0", "#D2F7DF"],
  [2, Clock, "#ff8904", "#fb923c", "#FDF1E6", "#FDE0C8"],
  [3, CircleAlert, "#fb2c36", "#f87171", "#FBEDEE", "#FAD7D8"],
];

const Title = ({ children, style }) => <Text heading style={[{ fontSize: 17, lineHeight: 26, fontWeight: "600", color: H.text }, style]}>{children}</Text>;

export default function ServicesCancellationPolicyScreen() {
  const { data } = useLoad(() => hs.getConfig(), [], { silent: true });
  const s = data?.settings || {};
  const c = { ...DEFAULTS, ...s.cancellationPageConfig };
  const fill = (text) => String(text || "").replace("{penalty}", s.cancellationPenalty || 49).replace("{visitingCharges}", s.visitedCharges || 49);

  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="Cancellation Policy" box={0} size={19} />
      <ScrollView contentContainerStyle={{ gap: 22, paddingHorizontal: 15, paddingTop: 22, paddingBottom: 64 }}>
        <View style={{ flexDirection: "row", gap: 15 }}>
          {[[CircleCheckBig, "#00c950", "#DDF6E7", c.freeCancellationTitle, c.freeCancellationDesc], [Clock, "#ff6900", "#FFEDE0", c.lateFeeTitle, c.lateFeeDesc]].map(([Icon, color, tint, title, text]) => (
            <View key={title} style={[styles.card, { flex: 1, alignItems: "center", padding: 15 }]}>
              <View style={[styles.round, { backgroundColor: tint }]}><Icon size={22} color={color} /></View>
              <Text heading style={{ marginBottom: 4, fontSize: 15, lineHeight: 22, fontWeight: "600", textAlign: "center", color: H.text }}>{title}</Text>
              <Text style={{ fontSize: 11, lineHeight: 15, fontWeight: "500", textAlign: "center", color: H.sub }}>{text}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.card, styles.big]}>
          <Title style={{ marginBottom: 22 }}>Cancellation Timeline</Title>
          <View style={{ gap: 30 }}>
            <View style={styles.line} />
            {STAGES.map(([n, Icon, dot, ink, bg, border]) => (
              <View key={n} style={{ flexDirection: "row" }}>
                <View style={[styles.dot, { backgroundColor: dot }]}><Icon size={14} color="#fff" /></View>
                <View style={{ flex: 1 }}>
                  <Text heading style={{ fontSize: 13, lineHeight: 19, fontWeight: "600", color: H.text }}>{c[`stage${n}Title`]}</Text>
                  <Text style={{ marginTop: 4, marginBottom: 8, fontSize: 11, lineHeight: 15, color: H.sub }}>{c[`stage${n}Desc`]}</Text>
                  <View style={[styles.label, { backgroundColor: bg, borderColor: border }]}><Text style={{ fontSize: 11, lineHeight: 15, color: ink }}>{fill(c[`stage${n}RefundText`])}</Text></View>
                </View>
              </View>
            ))}
          </View>
        </View>
        <View style={[styles.card, styles.big]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 15 }}>
            <View style={{ padding: 8, borderRadius: 14, backgroundColor: "#FFEDE0" }}><Info size={19} color="#ff6900" /></View>
            <View style={{ flex: 1 }}>
              <Title>{c.whyChargeTitle}</Title>
              <Text style={{ fontSize: 11, lineHeight: 15, color: H.sub }}>{c.whyChargeSubtitle}</Text>
            </View>
          </View>
          <Text style={styles.details}>{c.whyChargeDetails}</Text>
        </View>
        <View style={[styles.big, { borderWidth: 1, borderColor: "#D0F1ED", backgroundColor: "#F3FBFB" }]}>
          <Text heading style={{ marginBottom: 8, fontSize: 15, lineHeight: 22, fontWeight: "600", color: H.brand }}>{c.rescheduleTitle}</Text>
          <Text style={{ marginBottom: 15, fontSize: 13, lineHeight: 19, color: H.sub }}>{c.rescheduleDesc}</Text>
          <HsButton title={c.rescheduleButtonLabel} outline onPress={() => hsBack()} style={{ height: 46, borderRadius: 14, borderColor: H.border, backgroundColor: H.card }} textStyle={{ fontSize: 15, fontWeight: "400" }} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  big: { padding: 22, borderRadius: 32 },
  round: { width: 37, height: 37, marginBottom: 11, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  line: { position: "absolute", left: 14, top: 8, bottom: 8, width: 2, backgroundColor: H.border },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 4, borderColor: "#fff", alignItems: "center", justifyContent: "center", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  label: { alignSelf: "flex-start", paddingHorizontal: 11, paddingVertical: 4, borderRadius: 10, borderWidth: 1 },
  details: { padding: 15, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", fontSize: 13, lineHeight: 21, color: H.sub },
});
