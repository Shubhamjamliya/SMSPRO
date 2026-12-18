// Web porter/user/pages/VehicleSelection.jsx: route, vehicles with a partner nearby, capacity sheet.
import { router } from "expo-router";
import { ArrowDownUp, Info, Pencil, Plus, Truck } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";
import { porterApi } from "../../api/porter";
import { useLoad } from "../../components/kit";
import { CloseButton, StepBtn, StepPage, StepRoute } from "../../components/porter/ui";
import { AppImage, BottomSheet, Text, toast } from "../../components/ui";
import { usePorter } from "../../context/PorterContext";
import { goTo } from "../../navigation/back";
import { addressLine, B, hasPoint, INK, personLine, rupee } from "./lib";

const kmText = (km) => (km != null ? `${Number(km).toFixed(1)} km` : "");
const canPick = (row) => row?.selectable !== false && row?.fareEstimateTotal != null && row?.pricingConfigured !== false;
const point = (p) => ({ lat: p.lat, lng: p.lng, address: p.address || "" });

export function VehicleArt({ vehicle, width, height, icon }) {
  const src = vehicle?.iconUrl || vehicle?.image;
  return src ? (
    <AppImage src={src} width={width} contentFit="contain" placeholderType="none" style={{ width, height }} />
  ) : (
    <Truck size={icon} color={B} strokeWidth={1.5} />
  );
}

function Dimension({ label, width, height, side }) {
  const w = side ? 92 : 56;
  const h = side ? 52 : 72;
  const x = (148 - w) / 2 + 6;
  const y = (128 - h) / 2 - 4;
  const right = x + w;
  const bottom = y + h;
  const text = { fill: B, fontSize: 11, fontWeight: "700", textAnchor: "middle", fontFamily: "Inter_700Bold" };
  const cm = (n) => `${Math.round(n)} cm`;
  return (
    <View style={styles.dimension}>
      <Text style={styles.dimensionLabel}>{label}</Text>
      {width > 0 && height > 0 ? (
        <Svg width="100%" height={118} viewBox="0 0 148 128">
          <Rect x={x} y={y} width={w} height={h} rx={10} fill="rgba(255,255,255,0.72)" stroke={B} strokeWidth={2.2} />
          <Path d={`M${x + 10} ${y + h * 0.38}H${right - 10}`} stroke={B} strokeWidth={1.4} strokeOpacity={0.35} strokeLinecap="round" />
          <Circle cx={x + w / 2} cy={y + h * 0.62} r={3.5} fill={B} fillOpacity={0.2} />
          <Path d={`M${x - 14} ${y}V${bottom}M${x - 18} ${y}H${x - 10}M${x - 18} ${bottom}H${x - 10}M${x} ${bottom + 14}H${right}M${x} ${bottom + 10}V${bottom + 18}M${right} ${bottom + 10}V${bottom + 18}`} stroke={B} strokeWidth={1.4} />
          <SvgText {...text} x={x - 20} y={y + h / 2} transform={`rotate(-90 ${x - 20} ${y + h / 2})`}>{cm(height)}</SvgText>
          <SvgText {...text} x={x + w / 2} y={bottom + 28}>{cm(width)}</SvgText>
        </Svg>
      ) : (
        <View style={{ height: 118, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 12, fontWeight: "500", color: "#94A3B8" }}>Size not set</Text>
        </View>
      )}
    </View>
  );
}

function CapacitySheet({ vehicle, visible, onClose }) {
  const weight = Number(vehicle?.maxWeight || 0);
  const [length, width, height] = ["maxLengthCm", "maxWidthCm", "maxHeightCm"].map((k) => Number(vehicle?.[k] || 0));
  const specs = [
    ["Weight", weight > 0 ? `${Math.round(weight)} kg` : "—"],
    ...[["Length", length], ["Width", width], ["Height", height]].map(([k, v]) => [k, v > 0 ? String(Math.round(v)) : "—"]),
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
      <View style={{ padding: 20 }}>
        <View style={{ height: 64, marginBottom: 16, alignItems: "center", justifyContent: "center" }}>
          <VehicleArt vehicle={vehicle} width={88} height={56} icon={40} />
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Dimension label="Front" width={width} height={height} />
          <Dimension label="Side" width={length} height={height} side />
        </View>
        <Text heading style={styles.sheetTitle}>{vehicle?.name || "Vehicle"}</Text>
        <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: "#64748B" }}>Max load capacity for this vehicle type</Text>
        <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
          {specs.map(([label, value]) => (
            <View key={label} style={styles.spec}>
              <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.25, color: "#94A3B8" }}>{label.toUpperCase()}</Text>
              <Text style={{ marginTop: 2, fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: INK }}>{value}</Text>
            </View>
          ))}
        </View>
        {length || width || height ? <Text style={styles.specNote}>Dimensions in cm · L × W × H</Text> : null}
        <View style={styles.fleet}>
          <Truck size={16} color="#64748B" />
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "500", color: "#64748B" }}>Fleet includes all {vehicle?.name} vehicles.</Text>
        </View>
        <StepBtn title="Done" onPress={onClose} style={{ marginTop: 20 }} />
        <CloseButton onPress={onClose} style={{ position: "absolute", right: 16, top: 16 }} />
      </View>
    </BottomSheet>
  );
}

function VehicleCard({ row, active, onPress }) {
  const v = row.vehicle || {};
  const open = canPick(row);
  const capacity = Number(v.maxWeight || 0);
  const eta = row.durationMin != null ? `${Math.max(1, Math.round(row.durationMin))} mins` : row.nearestPartnerDistanceKm != null ? `${kmText(row.nearestPartnerDistanceKm)} away` : "—";
  const name = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: active ? 16 : 15, lineHeight: 23, fontWeight: "700", color: INK }}>{v.name || "Vehicle"}</Text>
        <Info size={14} color="#A8B3C7" />
      </View>
      <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 18, fontWeight: "500", color: "#6B7280" }}>{capacity > 0 ? `${capacity} kg` : "Capacity —"} · {eta}</Text>
    </>
  );
  const fare = (
    <View style={{ alignItems: "flex-end" }}>
      <Text style={{ fontSize: active ? 20 : 16, lineHeight: active ? 30 : 24, fontWeight: "800", letterSpacing: active ? -0.5 : 0, color: INK }}>{open ? rupee(row.fareEstimateTotal) : "—"}</Text>
      {open && row.distanceKm != null ? <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "500", color: "#9AA3B2" }}>{kmText(row.distanceKm)}</Text> : null}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active, disabled: !open }}
      accessibilityHint={active ? "Shows the load capacity" : undefined}
      onPress={onPress}
      style={[styles.vehicle, active ? styles.vehicleActive : { borderColor: open ? "#E8EEF7" : "transparent" }, !open && { opacity: 0.55 }]}
    >
      {active ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14 }}>
          <View style={{ height: 120, marginBottom: 12, alignItems: "center", justifyContent: "center" }}>
            <VehicleArt vehicle={v} width={200} height={100} icon={56} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
            <View style={{ flex: 1 }}>{name}</View>
            {fare}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
          <View style={styles.thumb}>
            <VehicleArt vehicle={v} width={64} height={44} icon={28} />
          </View>
          <View style={{ flex: 1 }}>
            {name}
            {open ? null : <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, fontWeight: "500", color: "#e17100" }}>{reason(row)}</Text>}
          </View>
          {fare}
        </View>
      )}
    </Pressable>
  );
}

const reason = (row) => (row.pricingConfigured === false ? "Prices are not configured" : row.error || "Not available for this route");

export default function PorterVehicleScreen() {
  const { pickup, delivery, parcel, vehicleId, ready, update } = usePorter();
  const [capacity, setCapacity] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const hasRoute = hasPoint(pickup) && hasPoint(delivery);
  const quoteKey = hasRoute ? [pickup.lat, pickup.lng, delivery.lat, delivery.lng].join() : "";

  const { data, loading, error, refresh, refreshing } = useLoad(
    async () => {
      if (!hasRoute) return null;
      const result = await porterApi.getAvailableVehicles({ pickup: point(pickup), drop: point(delivery), parcel: { weightKg: Number(parcel.weightKg || 0), description: "" } });
      const open = result.vehicles.filter(canPick);
      const preferred = open.find((r) => r.vehicle?.id === vehicleId) || open[0];
      update({ vehicleId: preferred?.vehicle.id || null, apiQuote: preferred || null });
      return result;
    },
    [quoteKey],
    { silent: true },
  );

  if (!ready) return null;
  if (!hasRoute) {
    return (
      <StepPage title="Select Vehicle">
        <View style={{ alignItems: "center", paddingTop: 200, paddingHorizontal: 8 }}>
          <Text style={{ marginBottom: 16, textAlign: "center", color: "#45556c" }}>Set pickup and drop locations to see vehicles.</Text>
          <StepBtn title="Set locations" onPress={() => goTo("/porter/book")} style={{ paddingHorizontal: 20 }} />
        </View>
      </StepPage>
    );
  }

  const rows = data?.vehicles || [];
  const selected = rows.find((r) => r.vehicle?.id === vehicleId && canPick(r));
  const pick = (row) => {
    if (!canPick(row)) {
      toast.error(reason(row));
    } else if (row === selected) {
      setCapacity(row.vehicle);
      setSheetOpen(true);
    } else {
      update({ vehicleId: row.vehicle.id, apiQuote: row });
    }
  };
  const swap = () => update({ pickup: delivery, delivery: pickup });
  const edit = () => goTo("/porter/book");

  return (
    <StepPage title="Select Vehicle" footer={<StepBtn title={selected ? `Proceed With ${selected.vehicle.name}` : "Proceed"} disabled={!selected || loading} onPress={() => router.push("/porter/fare-estimate")} />}>
      <View style={[styles.panel, { borderRadius: 20 }]}>
        <View style={{ padding: 16 }}>
          <StepRoute
            rows={[pickup, delivery].map((p) => [personLine(p), addressLine(p)])}
            right={
              <Pressable accessibilityLabel="Swap locations" onPress={swap} style={styles.swap}>
                <ArrowDownUp size={16} color={B} strokeWidth={2.2} />
              </Pressable>
            }
          />
        </View>
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: "#F1F5F9" }}>
          {[["Add Stop", Plus], ["Edit Locations", Pencil]].map(([label, Icon], i) => (
            <Pressable key={label} accessibilityRole="button" onPress={edit} style={[styles.edit, i > 0 && { borderLeftWidth: 1, borderLeftColor: "#E8EEF7" }]}>
              <Icon size={14} color={B} strokeWidth={2.4} />
              <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: B }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.panel, { marginTop: 16, padding: 12, gap: 10 }]}>
        {loading || refreshing ? (
          <ActivityIndicator color={B} size="large" style={{ paddingVertical: 60 }} />
        ) : rows.length ? (
          rows.map((row) => <VehicleCard key={row.vehicle?.id} row={row} active={row === selected} onPress={() => pick(row)} />)
        ) : (
          <View style={{ alignItems: "center", paddingHorizontal: 4, paddingVertical: 36 }}>
            <Text style={{ textAlign: "center", color: "#45556c" }}>
              {error?.message || `No vehicles with online partners within ${data?.searchRadiusKm ?? 5} km of pickup`}
            </Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={refresh} style={{ marginTop: 12 }}>
              <Text style={{ fontWeight: "700", color: B }}>Retry</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => goTo("/porter")} style={{ marginTop: 12 }}>
              <Text style={{ fontSize: 12, color: "#90a1b9" }}>Back to home</Text>
            </Pressable>
          </View>
        )}
      </View>
      <CapacitySheet vehicle={capacity} visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </StepPage>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 22, backgroundColor: "#fff", boxShadow: "0px 10px 30px rgba(15,40,90,0.08)" },
  swap: { width: 36, height: 36, marginTop: 8, borderRadius: 18, borderWidth: 1, borderColor: "#E8EEF7", backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center" },
  edit: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12 },
  vehicle: { borderRadius: 24, borderWidth: 2, backgroundColor: "#fff", overflow: "hidden" },
  vehicleActive: { borderColor: B, backgroundColor: "#F3F7FF" },
  thumb: { width: 72, height: 56, borderRadius: 14, backgroundColor: "#F4F7FC", alignItems: "center", justifyContent: "center" },
  dimension: { flex: 1, borderRadius: 24, backgroundColor: "#EEF4FF", paddingHorizontal: 8, paddingTop: 12, paddingBottom: 10 },
  dimensionLabel: { marginBottom: 4, textAlign: "center", fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", color: "rgba(47,107,255,0.7)" },
  sheetTitle: { marginTop: 16, fontSize: 22, lineHeight: 33, fontWeight: "800", letterSpacing: -0.55, color: INK },
  spec: { flex: 1, alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: "#E8EEF7", backgroundColor: "#F8FAFC", paddingVertical: 8 },
  specNote: { marginTop: 6, textAlign: "center", fontSize: 10, lineHeight: 15, fontWeight: "500", color: "#94A3B8" },
  fleet: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 24, backgroundColor: "#F3F5F8", paddingHorizontal: 14, paddingVertical: 12 },
});
