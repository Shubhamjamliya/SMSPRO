// Port of Frontend/src/modules/DeliveryV2/pages/help/SupportTicketsV2.jsx.
import { router, useFocusEffect } from "expo-router";
import { ChevronRight, MessageSquare, Plus } from "lucide-react-native";
import { useCallback } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { getSupportTickets } from "../../api/delivery";
import { Page, SLATE, Text, formatDate, useLoad } from "../../components/kit";

export const ticketTone = (status) => {
  switch (String(status || "").toLowerCase()) {
    case "open": return { bg: "#FEF2F2", fg: "#DC2626", border: "#FEE2E2" };
    case "in_progress": return { bg: "#EFF6FF", fg: "#2563EB", border: "#DBEAFE" };
    case "resolved": return { bg: "#F0FDF4", fg: "#16A34A", border: "#DCFCE7" };
    default: return { bg: SLATE[50], fg: SLATE[600], border: SLATE[100] };
  }
};

export default function TicketsScreen() {
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => (await getSupportTickets())?.tickets || [], [], { initial: [] });
  useFocusEffect(useCallback(() => reload(), [reload]));
  const tickets = data || [];

  return (
    <Page title="Support Tickets" backTo="/profile" refreshing={refreshing} onRefresh={refresh}>
      <Pressable
        onPress={() => router.push("/help/tickets/create")}
        style={({ pressed }) => [{ backgroundColor: "#000", borderRadius: 16, padding: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 20 }, pressed && { transform: [{ scale: 0.98 }] }]}
      >
        <Plus size={20} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "900", letterSpacing: 1.5 }}>RAISE NEW TICKET</Text>
      </Pressable>

      {loading && !tickets.length ? (
        <View style={{ alignItems: "center", paddingVertical: 60, gap: 10 }}>
          <ActivityIndicator color={SLATE[300]} size="large" />
          <Text style={{ fontSize: 10, fontWeight: "900", color: SLATE[400], letterSpacing: 1.5 }}>SYNCING TICKETS...</Text>
        </View>
      ) : !tickets.length ? (
        <View style={{ alignItems: "center", paddingVertical: 72 }}>
          <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: SLATE[50], alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
            <MessageSquare size={40} color={SLATE[200]} />
          </View>
          <Text style={{ fontSize: 14, fontWeight: "900", letterSpacing: 1.5 }}>NO ACTIVE TICKETS</Text>
          <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], marginTop: 8 }}>CREATE A TICKET IF YOU NEED ASSISTANCE</Text>
        </View>
      ) : (
        tickets.map((t, idx) => {
          const tone = ticketTone(t.status);
          return (
            <Pressable
              key={t._id || idx}
              onPress={() => router.push(`/help/tickets/${t._id}`)}
              style={({ pressed }) => [{ backgroundColor: "#fff", borderWidth: 1, borderColor: SLATE[100], borderRadius: 16, padding: 18, marginBottom: 12 }, pressed && { transform: [{ scale: 0.98 }] }]}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <Text style={{ fontSize: 14, fontWeight: "900", flexShrink: 1, textTransform: "uppercase" }} numberOfLines={1}>{t.subject}</Text>
                    {t.ticketId ? <Text style={{ fontSize: 9, fontWeight: "700", backgroundColor: SLATE[100], paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: "hidden" }}>#{t.ticketId}</Text> : null}
                  </View>
                  <Text style={{ fontSize: 12, color: SLATE[500] }} numberOfLines={1}>{t.description}</Text>
                </View>
                <ChevronRight size={20} color={SLATE[200]} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: SLATE[50] }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontSize: 9, fontWeight: "900", letterSpacing: 1, color: tone.fg, backgroundColor: tone.bg, borderColor: tone.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: "hidden" }}>
                    {String(t.status || "").replace("_", " ").toUpperCase()}
                  </Text>
                  <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[400], letterSpacing: 1 }}>{String(t.category || "").toUpperCase()}</Text>
                </View>
                <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[300] }}>{formatDate(t.createdAt)}</Text>
              </View>
            </Pressable>
          );
        })
      )}
    </Page>
  );
}
