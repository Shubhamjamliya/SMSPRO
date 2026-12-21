// Port of Frontend/src/modules/DeliveryV2/pages/help/ViewSupportTicketV2.jsx.
import { useLocalSearchParams } from "expo-router";
import { Mail, ShieldCheck } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { getSupportTicket } from "../../api/delivery";
import { Page, SLATE, Text, formatDate, useLoad } from "../../components/kit";
import { colors } from "../../theme/tokens";

const tone = (status) => {
  switch (String(status || "").toLowerCase()) {
    case "open": return { fg: "#DC2626", bg: "#FEF2F2" };
    case "resolved": return { fg: "#16A34A", bg: "#F0FDF4" };
    case "closed": return { fg: SLATE[600], bg: SLATE[50] };
    default: return { fg: "#2563EB", bg: "#EFF6FF" };
  }
};

const card = { backgroundColor: "#fff", borderRadius: 20, padding: 20, borderWidth: 1, borderColor: SLATE[100], marginBottom: 16 };
const caption = { fontSize: 10, fontWeight: "900", color: SLATE[400], letterSpacing: 1.5 };

export default function TicketDetailScreen() {
  const { ticketId } = useLocalSearchParams();
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const res = await getSupportTicket(ticketId);
    return res?.ticket || res || null;
  }, [ticketId]);
  const ticket = data;
  const t = tone(ticket?.status);

  return (
    <Page title="Ticket Info" backTo="/help/tickets" refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 60 }} />
      ) : !ticket ? (
        <Text style={{ textAlign: "center", marginTop: 80, color: SLATE[400], fontWeight: "700", letterSpacing: 1.5 }}>TICKET NOT FOUND</Text>
      ) : (
        <>
          <View style={[card, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
            <View>
              <Text style={caption}>ID REFERENCE</Text>
              <Text style={{ fontSize: 18, fontWeight: "900", marginTop: 4 }}>#{ticket.ticketId || "Pending"}</Text>
            </View>
            <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 1.5, color: t.fg, backgroundColor: t.bg, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, overflow: "hidden" }}>
              {String(ticket.status || "").toUpperCase()}
            </Text>
          </View>

          <View style={card}>
            <Text style={caption}>SUBJECT</Text>
            <Text style={{ fontSize: 14, fontWeight: "900", marginTop: 4 }}>{ticket.subject}</Text>
            <View style={{ borderTopWidth: 1, borderTopColor: SLATE[50], marginTop: 16, paddingTop: 16 }}>
              <Text style={caption}>DETAIL DESCRIPTION</Text>
              <Text style={{ fontSize: 13, color: SLATE[600], lineHeight: 20, marginTop: 4 }}>{ticket.description}</Text>
            </View>
          </View>

          <View style={[card, { borderColor: "#FED7AA", flexDirection: "row", gap: 14 }]}>
            <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: "#FFF7ED", alignItems: "center", justifyContent: "center" }}>
              <ShieldCheck size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={caption}>SUPPORT RESPONSE</Text>
              <Text style={{ fontSize: 13, color: "#C2410C", fontWeight: "700", fontStyle: "italic", lineHeight: 20 }}>
                {ticket.adminResponse || "Our support team is currently reviewing your ticket. You'll receive a notification once there is an update."}
              </Text>
              {ticket.respondedAt ? <Text style={[caption, { fontSize: 10 }]}>UPDATED {formatDate(ticket.respondedAt, true).toUpperCase()}</Text> : null}
            </View>
          </View>

          <View style={{ alignItems: "center", opacity: 0.2, marginTop: 24, gap: 12 }}>
            <Mail size={48} color={SLATE[900]} />
            <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 4 }}>SUPPORT FLEET</Text>
          </View>
        </>
      )}
    </Page>
  );
}
