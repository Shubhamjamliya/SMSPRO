// Port of DeliveryV2 components/feed/DriverFeedPanel.jsx (+ FeedEmptyState, FeedErrorState,
// FeedRequestSkeleton): the bottom sheet over the map listing queued offers.
import { AlertCircle, CarTaxiFront, ChevronUp, Inbox, Radio, RefreshCw, WifiOff } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { buildFeedRequestViewModel } from "../../lib/delivery/feedRequestFormatters";
import { useDeliveryStore } from "../../store/deliveryStore";
import { colors } from "../../theme/tokens";
import { SLATE, Text } from "../kit";
import RequestCard, { FeedActionButton } from "./RequestCard";

function EmptyState({ isOnline, onGoOnline, taxi }) {
  if (!isOnline) {
    return (
      <View style={[styles.state, taxi ? { backgroundColor: "#FFF7F0", borderColor: "rgba(0,0,0,0.06)" } : null]}>
        <View style={[styles.stateIcon, { backgroundColor: taxi ? "#171717" : SLATE[100] }]}>
          {taxi ? <CarTaxiFront size={20} color="#fff" /> : <WifiOff size={20} color={SLATE[500]} />}
        </View>
        <Text style={styles.stateTitle}>{"You're offline"}</Text>
        <Text style={styles.stateText}>
          {taxi ? "Go online to start receiving nearby ride requests from passengers." : "Go online to start receiving nearby delivery and ride requests."}
        </Text>
        {onGoOnline ? <FeedActionButton onPress={onGoOnline} style={{ marginTop: 16, alignSelf: "stretch" }}>Go Online</FeedActionButton> : null}
      </View>
    );
  }
  if (taxi) {
    return (
      <View style={[styles.state, { borderStyle: "dashed", borderColor: "rgba(255,106,0,0.25)", backgroundColor: "#FFFBF7" }]}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
          <Radio size={20} color="#fff" />
        </View>
        <Text style={styles.stateTitle}>Scanning for rides</Text>
        <Text style={styles.stateText}>Stay in your zone. New taxi requests will pop up here the moment a passenger books.</Text>
      </View>
    );
  }
  return (
    <View style={[styles.state, { borderStyle: "dashed" }]}>
      <View style={[styles.stateIcon, { backgroundColor: "#ECFDF5" }]}>
        <Inbox size={20} color="#059669" />
      </View>
      <Text style={styles.stateTitle}>No requests yet</Text>
      <Text style={styles.stateText}>Stay nearby. New orders and rides will appear here as they come in.</Text>
    </View>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <View style={[styles.state, { borderColor: "#FEE2E2", backgroundColor: "rgba(254,242,242,0.8)" }]}>
      <View style={[styles.stateIcon, { backgroundColor: "#fff", borderWidth: 1, borderColor: "#FEE2E2" }]}>
        <AlertCircle size={20} color="#EF4444" />
      </View>
      <Text style={styles.stateTitle}>{"Couldn't load requests"}</Text>
      <Text style={styles.stateText}>{message || "Check your connection and try again."}</Text>
      {onRetry ? (
        <FeedActionButton variant="secondary" onPress={onRetry} style={{ marginTop: 16, alignSelf: "stretch" }}>
          <RefreshCw size={14} color={SLATE[800]} />
          <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.6 }}>RETRY</Text>
        </FeedActionButton>
      ) : null}
    </View>
  );
}

function Skeleton() {
  return (
    <View style={{ gap: 12 }}>
      {[0, 1].map((i) => (
        <View key={i} style={{ borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", padding: 14, gap: 10, opacity: 0.7 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <View style={{ width: 110, height: 20, borderRadius: 10, backgroundColor: SLATE[200] }} />
            <View style={{ width: 64, height: 28, borderRadius: 8, backgroundColor: "#D1FAE5" }} />
          </View>
          {[0.75, 1, 0.66].map((w) => (
            <View key={w} style={{ width: `${w * 100}%`, height: 10, borderRadius: 4, backgroundColor: SLATE[100] }} />
          ))}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[0, 1, 2].map((n) => (
              <View key={n} style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: n === 2 ? "#FFEDD5" : SLATE[100] }} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export default function DriverFeedPanel({ isOnline, offers = [], loading, error, onRetry, refreshing, onRefresh, onGoOnline, onAccept, onDecline, onOpenOffer, busyOrderId, variant = "default" }) {
  const riderLocation = useDeliveryStore((s) => s.riderLocation);
  const { height } = useWindowDimensions();
  const [expandedId, setExpandedId] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const taxi = variant === "taxi";
  const vms = useMemo(() => (offers || []).map((o) => buildFeedRequestViewModel(o, { riderLocation })).filter(Boolean), [offers, riderLocation]);
  const count = vms.length
    ? `${vms.length} ${taxi ? (vms.length === 1 ? "ride" : "rides") : vms.length === 1 ? "request" : "requests"}`
    : taxi ? "Listening" : "Waiting";

  return (
    <View style={[styles.panel, taxi && { borderTopLeftRadius: 28, borderTopRightRadius: 28 }]}>
      <Pressable onPress={() => setCollapsed((v) => !v)} style={{ alignItems: "center", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }} accessibilityState={{ expanded: !collapsed }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: taxi ? "rgba(255,106,0,0.35)" : SLATE[300], marginBottom: 8 }} />
        <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "stretch", gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isOnline ? (taxi ? colors.primary : "#10B981") : SLATE[400] }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700" }}>{isOnline ? (taxi ? "Nearby rides" : "Nearby requests") : taxi ? "Ride feed paused" : "Feed paused"}</Text>
            <Text style={{ fontSize: 11, color: SLATE[500] }}>{count}</Text>
          </View>
          <Radio size={14} color={SLATE[400]} />
          <ChevronUp size={16} color={SLATE[400]} style={{ transform: [{ rotate: collapsed ? "180deg" : "0deg" }] }} />
        </View>
      </Pressable>
      {!collapsed ? (
        <ScrollView style={{ maxHeight: height * 0.42 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }} nestedScrollEnabled refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[colors.primary]} /> : undefined}>
          {loading ? <Skeleton /> : error ? <ErrorState message={error} onRetry={onRetry} /> : !vms.length ? <EmptyState isOnline={isOnline} onGoOnline={onGoOnline} taxi={taxi} /> : null}
          {!loading && !error
            ? vms.map((vm, i) => (
                <RequestCard
                  key={vm.id}
                  viewModel={vm}
                  order={vm.raw}
                  variant={variant}
                  highlighted={i === 0 && isOnline}
                  expanded={expandedId === vm.id}
                  accepting={busyOrderId != null && String(busyOrderId) === String(vm.requestId || vm.id)}
                  onAccept={onAccept ? () => onAccept(vm.raw) : undefined}
                  onDecline={onDecline ? () => onDecline(vm.raw) : undefined}
                  onViewDetails={() => {
                    setExpandedId((prev) => (prev === vm.id ? null : vm.id));
                    onOpenOffer?.(vm.raw);
                  }}
                />
              ))
            : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: "rgba(255,255,255,0.97)", borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: "rgba(226,232,240,0.8)", boxShadow: "0px -12px 40px rgba(15,23,42,0.12)", overflow: "hidden" },
  state: { borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 28, alignItems: "center" },
  stateIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  stateTitle: { fontSize: 14, fontWeight: "700" },
  stateText: { fontSize: 12, color: SLATE[500], textAlign: "center", marginTop: 6, lineHeight: 18, maxWidth: 270 },
});
