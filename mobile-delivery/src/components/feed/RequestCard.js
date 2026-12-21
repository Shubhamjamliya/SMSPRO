// Port of DeliveryV2 components/feed/RequestCard.jsx (+ StatusBadge, FeedActionButton): compact
// request card; taxi rides get the fare-forward layout with a dotted route connector.
import { Banknote, Clock3, CreditCard, MapPin, Navigation, Route } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { buildFeedRequestViewModel } from "../../lib/delivery/feedRequestFormatters";
import { getReturnPickupStopLabels, isReturnPickupTrip } from "../../lib/delivery/orderRouting";
import { colors } from "../../theme/tokens";
import { SLATE, Text } from "../kit";

const STATUS = {
  new: { label: "New", bg: "#ECFDF5", fg: "#047857", border: "#A7F3D0" },
  assigned: { label: "Assigned", bg: "#F0F9FF", fg: "#0369A1", border: "#BAE6FD" },
  accepted: { label: "Accepted", bg: "#EEF2FF", fg: "#4338CA", border: "#C7D2FE" },
  scheduled: { label: "Scheduled", bg: "#F5F3FF", fg: "#6D28D9", border: "#DDD6FE" },
  priority: { label: "Priority", bg: "#FFFBEB", fg: "#92400E", border: "#FDE68A" },
  expiring: { label: "Expiring Soon", bg: "#FEF2F2", fg: "#B91C1C", border: "#FECACA" },
};

export function StatusBadge({ statusKey = "new", label }) {
  const s = STATUS[statusKey] || STATUS.new;
  return <Text style={[styles.badge, { backgroundColor: s.bg, color: s.fg, borderColor: s.border, borderWidth: 1 }]}>{(label || s.label).toUpperCase()}</Text>;
}

export function ServiceBadge({ label }) {
  return <Text style={[styles.badge, { backgroundColor: SLATE[900], color: "#fff" }]}>{String(label || "").toUpperCase()}</Text>;
}

export function FeedActionButton({ children, variant = "primary", loading, disabled, onPress, style }) {
  const v = {
    primary: { bg: colors.primary, fg: "#fff", border: colors.primary },
    secondary: { bg: "#fff", fg: SLATE[800], border: SLATE[200] },
    danger: { bg: "#fff", fg: "#DC2626", border: "#FECACA" },
    ghost: { bg: "transparent", fg: SLATE[500], border: "transparent" },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [styles.action, { backgroundColor: v.bg, borderColor: v.border }, off && { opacity: 0.5 }, pressed && !off && { transform: [{ scale: 0.98 }] }, style]}
    >
      {loading ? <ActivityIndicator size="small" color={v.fg} /> : null}
      {typeof children === "string" ? <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.6, color: v.fg }}>{children.toUpperCase()}</Text> : children}
    </Pressable>
  );
}

function RouteStop({ tone, label, title, address, taxi }) {
  const dot = taxi ? (tone === "drop" ? "#EF4444" : "#10B981") : tone === "drop" ? "#0EA5E9" : colors.primary;
  const ring = taxi ? (tone === "drop" ? "#FEE2E2" : "#D1FAE5") : tone === "drop" ? "#E0F2FE" : "#FFEDD5";
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ alignItems: "center", paddingTop: 4 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot, borderWidth: 3, borderColor: ring }} />
        {tone === "pickup" ? <View style={[{ flex: 1, minHeight: 18, marginVertical: 4 }, taxi ? { borderLeftWidth: 1, borderStyle: "dashed", borderColor: SLATE[300] } : { width: 1, backgroundColor: SLATE[200] }]} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingBottom: 8 }}>
        <Text style={styles.stopLabel}>{label.toUpperCase()}</Text>
        <Text style={{ fontSize: 14, fontWeight: "700" }} numberOfLines={1}>{title}</Text>
        <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2, lineHeight: 15 }} numberOfLines={2}>{address}</Text>
      </View>
    </View>
  );
}

function StatChip({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <View style={styles.chip}>
      <Icon size={14} color={SLATE[400]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 9, fontWeight: "600", color: SLATE[400] }} numberOfLines={1}>{label.toUpperCase()}</Text>
        <Text style={{ fontSize: 11, fontWeight: "700", color: SLATE[800] }} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

/**
 * Short request id for display. Readable order numbers ("FOD-XAD2EN", "QC56236089") are shown
 * whole; only long Mongo ids are cut to their last 8 characters (the web cuts every id, which
 * turned "FOD-XAD2EN" into "D-XAD2EN").
 */
export function formatRequestId(requestId) {
  if (!requestId) return "—";
  const id = String(requestId);
  return (id.length <= 12 ? id : id.slice(-8)).toUpperCase();
}

export default function RequestCard({ order, viewModel, riderLocation, highlighted, expanded, accepting, declining, onAccept, onDecline, onViewDetails, variant = "default" }) {
  const vm = viewModel || buildFeedRequestViewModel(order, { riderLocation });
  if (!vm) return null;
  const taxi = variant === "taxi" || vm.serviceKey === "taxi";
  const isReturn = isReturnPickupTrip(order || vm.raw);
  const labels = isReturn ? getReturnPickupStopLabels() : null;
  const id = formatRequestId(vm.requestId);

  return (
    <View style={[styles.card, highlighted && { borderColor: "rgba(255,106,0,0.45)", boxShadow: "0px 8px 28px rgba(255,106,0,0.12)" }]}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {taxi ? <Text style={[styles.badge, { backgroundColor: "#FFF1E6", color: colors.primary, borderRadius: 6 }]}>TAXI RIDE</Text> : <ServiceBadge label={vm.serviceLabel} />}
            <StatusBadge statusKey={vm.statusKey} />
            {vm.expiresInSec != null && vm.expiresInSec <= 30 ? <StatusBadge statusKey="expiring" label={`${Math.max(0, vm.expiresInSec)}s`} /> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontSize: 10, fontWeight: "600", color: SLATE[400] }}>{taxi ? "FARE" : "EARN"}</Text>
            <Text style={{ fontSize: taxi ? 20 : 18, fontWeight: "900", color: taxi ? "#0A0A0A" : "#059669" }}>{vm.earningsLabel || "—"}</Text>
          </View>
        </View>
        <View>
          <RouteStop taxi={taxi} tone="pickup" label={isReturn ? labels.pickupLabel : "Pickup"} title={vm.pickup.title} address={vm.pickup.address} />
          <RouteStop taxi={taxi} tone="drop" label={isReturn ? labels.dropLabel : "Drop"} title={vm.drop.title} address={vm.drop.address} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <StatChip icon={Navigation} label={isReturn ? "You → Customer" : "To pickup"} value={vm.pickupDistanceLabel} />
          <StatChip icon={Route} label={isReturn ? "Customer → Seller" : "Trip"} value={vm.tripDistanceLabel} />
          <StatChip icon={Clock3} label="ETA" value={vm.etaLabel} />
          <StatChip icon={CreditCard} label="Pay" value={vm.paymentLabel} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ fontSize: 10, fontWeight: "500", color: SLATE[400] }} numberOfLines={1}>ID {id}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Clock3 size={12} color={SLATE[400]} />
            <Text style={{ fontSize: 10, fontWeight: "500", color: SLATE[400] }}>{vm.receivedLabel || vm.receivedClock || "Just received"}</Text>
          </View>
        </View>
        {expanded ? (
          <View style={{ gap: 6, borderRadius: 12, borderWidth: 1, borderColor: SLATE[100], backgroundColor: SLATE[50], padding: 12 }}>
            <Text style={styles.stopLabel}>{taxi ? "RIDE DETAILS" : "DETAILS"}</Text>
            <Text style={{ fontSize: 12, color: SLATE[600], lineHeight: 18 }}>
              <Text style={{ fontSize: 12, fontWeight: "600" }}>Pickup: </Text>
              {vm.pickup.address}
            </Text>
            <Text style={{ fontSize: 12, color: SLATE[600], lineHeight: 18 }}>
              <Text style={{ fontSize: 12, fontWeight: "600" }}>Drop: </Text>
              {vm.drop.address}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Banknote size={14} color={SLATE[400]} />
              <Text style={{ fontSize: 12, color: SLATE[600] }}>{`${taxi ? "Fare" : "Estimated earnings"} ${vm.earningsLabel || "—"} · ${vm.paymentLabel}`}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <MapPin size={14} color={SLATE[400]} />
              <Text style={{ fontSize: 12, color: SLATE[600] }}>{`${taxi ? "Taxi" : `Service ${vm.serviceLabel}`}${vm.requestId ? ` · #${vm.requestId}` : ""}`}</Text>
            </View>
          </View>
        ) : null}
      </View>
      {onAccept || onDecline || onViewDetails ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
          {onAccept || onDecline ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {onDecline ? <FeedActionButton variant="danger" onPress={onDecline} loading={declining} disabled={accepting} style={{ flex: 1 }}>Decline</FeedActionButton> : <View style={{ flex: 1 }} />}
              {onViewDetails ? <FeedActionButton variant="secondary" onPress={onViewDetails} disabled={accepting || declining} style={{ flex: 1 }}>{expanded ? "Hide" : "Details"}</FeedActionButton> : <View style={{ flex: 1 }} />}
              {onAccept ? <FeedActionButton variant="primary" onPress={onAccept} loading={accepting} disabled={declining} style={{ flex: 1 }}>Accept</FeedActionButton> : <View style={{ flex: 1 }} />}
            </View>
          ) : (
            <FeedActionButton variant="secondary" onPress={onViewDetails}>{expanded ? "Hide details" : "View details"}</FeedActionButton>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", overflow: "hidden" },
  badge: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  stopLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1, color: SLATE[400] },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, width: "48.5%", flexGrow: 1, borderRadius: 8, borderWidth: 1, borderColor: SLATE[100], backgroundColor: SLATE[50], paddingHorizontal: 8, paddingVertical: 6 },
  action: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
