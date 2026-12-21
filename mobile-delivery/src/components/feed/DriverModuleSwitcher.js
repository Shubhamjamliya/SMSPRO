// Port of DeliveryV2 components/DriverModuleSwitcher.jsx: work-module tabs (Food / Quick /
// Porter / Taxi). Approved modules switch the work context; others open their status.
import { router } from "expo-router";
import { CarTaxiFront, Package, ShoppingBasket, Truck, UtensilsCrossed } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { enrollmentStatusLabel, getModuleShortLabel, normalizeDriverModuleKey, orderSwitcherEnrollments } from "../../lib/driverModules";
import { useDeliveryStore } from "../../store/deliveryStore";
import { colors } from "../../theme/tokens";
import { SLATE, Text, toast } from "../kit";

const ICONS = { food: UtensilsCrossed, "quick-commerce": ShoppingBasket, porter: Truck, parcel: Package, taxi: CarTaxiFront };

export default function DriverModuleSwitcher({ onSwitched }) {
  const isOnline = useDeliveryStore((s) => s.isOnline);
  const activeOrder = useDeliveryStore((s) => s.activeOrder);
  const enrollments = useDeliveryStore((s) => s.moduleEnrollments);
  const activeModule = useDeliveryStore((s) => s.activeModule);
  const setActiveModule = useDeliveryStore((s) => s.setActiveModule);
  const resolveActiveModule = useDeliveryStore((s) => s.resolveActiveModule);
  const visible = useMemo(() => orderSwitcherEnrollments(enrollments), [enrollments]);
  const current = normalizeDriverModuleKey(activeModule) || resolveActiveModule() || null;
  if (!visible.length) return null;

  const select = (enrollment) => {
    const key = normalizeDriverModuleKey(enrollment.module);
    if ((enrollment.status || "pending") !== "approved") {
      // Pending / rejected modules: status and resubmit live on the profile.
      router.push("/profile");
      return;
    }
    if (key === current) return;
    const result = setActiveModule(key);
    if (!result.ok) {
      toast.error(result.reason === "online" ? "Go offline to switch service modules" : result.reason === "active_trip" ? "Finish your current trip before switching modules" : "Unable to switch module");
      return;
    }
    toast.success(`Switched to ${getModuleShortLabel(key)}`);
    onSwitched?.(key);
  };

  return (
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: "rgba(229,231,235,0.7)", backgroundColor: "#fff", padding: 4, boxShadow: "0px 4px 12px rgba(0,0,0,0.1)" }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, flexGrow: 1 }}>
        {visible.map((e) => {
          const key = normalizeDriverModuleKey(e.module);
          const Icon = ICONS[key] || Package;
          const status = e.status || "pending";
          const approved = status === "approved";
          const active = approved && key === current;
          const dim = (isOnline || Boolean(activeOrder)) && approved && !active;
          return (
            <Pressable
              key={key}
              onPress={() => select(e)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[{ flex: 1, minWidth: 76, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 8, alignItems: "center", gap: 2 }, active && { backgroundColor: colors.primary, boxShadow: "0px 2px 8px rgba(255,106,0,0.3)" }, dim && { opacity: 0.8 }]}
            >
              <Icon size={18} color={active ? "#fff" : approved ? SLATE[600] : SLATE[400]} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#fff" : approved ? SLATE[600] : SLATE[400] }}>{getModuleShortLabel(key)}</Text>
              {!approved ? (
                <Text style={{ fontSize: 8, fontWeight: "700", color: status === "rejected" ? "#EF4444" : "#D97706" }} numberOfLines={1}>{enrollmentStatusLabel(e)}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
