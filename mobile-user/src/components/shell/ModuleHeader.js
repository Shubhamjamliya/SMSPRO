// Port of Frontend/src/modules/Food/components/user/home/HomeHeader.jsx: the location pill with the
// Switch Service, wallet and notification buttons. Food, Taxi, Home Services and Construction use it.
import { router } from "expo-router";
import { Bell, BellOff, ChevronDown, LayoutGrid, MapPin, Wallet, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { useUserNotifications } from "../../context/UserNotificationContext";
import Text from "../ui/Text";
import { padHour } from "../../lib/time";

const isMeaningful = (value) => {
  const v = String(value || "").trim().toLowerCase();
  return Boolean(v && v !== "select location" && v !== "current location");
};

// "House, Street, Area, City" -> first two parts as the title, the rest below.
export function locationDisplay(location) {
  const full = [location?.formattedAddress, location?.address].find(isMeaningful);
  const parts = String(full || "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length) return { title: parts.slice(0, 2).join(", "), subtitle: parts.slice(2).join(", ") || "Tap to choose delivery location" };
  return {
    title: [location?.area, location?.city].find(isMeaningful) || "Select Location",
    subtitle: "Tap to choose delivery location",
  };
}

const formatTime = (value) =>
  value ? padHour(new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })) : "Just now";

function NotificationPopover({ visible, onClose, top }) {
  const { items, localNotifications, totalUnreadCount, dismiss, removeLocalNotification } = useUserNotifications();
  const merged = useMemo(
    () =>
      [
        ...items.map((n) => ({ ...n, id: n.id || n._id, remote: true, time: formatTime(n.createdAt) })),
        ...localNotifications.map((n) => ({ ...n, remote: false })),
      ].sort((a, b) => new Date(b.createdAt || b.timestamp || 0) - new Date(a.createdAt || a.timestamp || 0)),
    [items, localNotifications],
  );
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.popover, { top }]}>
        <View style={styles.popHead}>
          <Text heading style={styles.popTitle}>Notifications</Text>
          {totalUnreadCount > 0 ? <Text style={styles.popBadge}>{totalUnreadCount} New</Text> : null}
          <View style={{ flex: 1 }} />
          {merged.length > 0 ? (
            <Pressable
              hitSlop={8}
              onPress={() => {
                onClose();
                router.push("/notifications");
              }}
            >
              <Text style={styles.popAll}>View All</Text>
            </Pressable>
          ) : null}
        </View>
        {merged.length > 0 ? (
          <ScrollView style={{ maxHeight: 384 }}>
            {merged.slice(0, 5).map((item, i) => (
              <View key={item.id || i} style={styles.popRow}>
                <View style={styles.popIcon}>
                  <Bell size={16} color="#e7000b" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.popRowTop}>
                    <Text numberOfLines={1} style={styles.popRowTitle}>{item.title}</Text>
                    <Text style={styles.popTime}>{item.time}</Text>
                    <Pressable hitSlop={8} accessibilityLabel="Dismiss" onPress={() => (item.remote ? dismiss : removeLocalNotification)(item.id)}>
                      <X size={14} color="#99a1af" />
                    </Pressable>
                  </View>
                  <Text numberOfLines={2} style={styles.popText}>{item.message}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.popEmpty}>
            <BellOff size={40} color="#d1d5dc" />
            <Text style={styles.popEmptyText}>All caught up!</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

/**
 * source: the service name used for `?from=` and the address picker's return path.
 * floating: taxi's version, white pills over the map (no bar behind them).
 */
export default function ModuleHeader({ source = "food", path = "/food", accent = "#FF6A00", floating = false, walletBalance, notificationsPath, style }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const { totalUnreadCount, unreadCount } = useUserNotifications();
  const [open, setOpen] = useState(false);
  const { title, subtitle } = locationDisplay(location);
  const btn = [styles.btn, floating && styles.btnFloating];
  const hasUnread = (notificationsPath ? unreadCount : totalUnreadCount) > 0;
  const requireLogin = (to) => router.push(isAuthenticated ? to : { pathname: "/login", params: { from: to } });

  return (
    <View pointerEvents="box-none" style={[styles.bar, { paddingTop: insets.top + 10 }, !floating && styles.barSolid, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change delivery location"
        onPress={() => router.push({ pathname: "/address-selector", params: { from: path } })}
        style={[styles.location, floating && styles.locationFloating]}
      >
        <View style={[styles.pin, floating ? styles.pinFloating : { backgroundColor: `${accent}15` }]}>
          <MapPin size={16} color={accent} strokeWidth={2.5} />
        </View>
        <View style={{ flexShrink: 1, paddingVertical: 2 }}>
          <View style={styles.titleRow}>
            <Text numberOfLines={1} style={[styles.title, floating && { fontSize: 13, fontWeight: "600" }]}>{title}</Text>
            <ChevronDown size={14} color={floating ? "#a1a1a1" : "#101828"} strokeWidth={2.5} style={{ opacity: floating ? 1 : 0.7 }} />
          </View>
          <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text>
        </View>
      </Pressable>

      <View style={styles.actions}>
        <Pressable accessibilityLabel="Switch Module" onPress={() => router.dismissTo("/")} style={[btn, styles.modules]}>
          <LayoutGrid size={16} color="#FF6A00" strokeWidth={2.5} />
        </Pressable>
        <Pressable
          accessibilityLabel="Open wallet"
          onPress={() => requireLogin(source === "quick" ? "/quick/wallet" : `/wallet?from=${source}`)}
          style={[btn, walletBalance != null && { width: "auto", flexDirection: "row", gap: 6, paddingHorizontal: 10 }]}
        >
          <Wallet size={18} color="#364153" strokeWidth={2} />
          {walletBalance != null ? <Text style={styles.balance}>{walletBalance}</Text> : null}
        </Pressable>
        <Pressable
          accessibilityLabel="Open notifications"
          onPress={() => (notificationsPath ? requireLogin(notificationsPath) : setOpen(true))}
          style={btn}
        >
          <Bell size={18} color="#364153" strokeWidth={2} />
          {hasUnread ? <View style={styles.dot} /> : null}
        </Pressable>
      </View>
      <NotificationPopover visible={open} onClose={() => setOpen(false)} top={insets.top + 58} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  barSolid: { backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  location: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 },
  locationFloating: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.97)",
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 12,
    boxShadow: "0px 8px 28px rgba(15,23,42,0.14)",
  },
  pin: { width: 32, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  pinFloating: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#FFF4ED" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  title: { flexShrink: 1, maxWidth: 150, fontSize: 14, lineHeight: 20, fontWeight: "800", letterSpacing: -0.35, color: "#101828" },
  subtitle: { marginTop: 1, maxWidth: 170, fontSize: 10, lineHeight: 15, color: "#6a7282" },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
  btn: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#f3f4f6" },
  btnFloating: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.97)", boxShadow: "0px 8px 28px rgba(15,23,42,0.14)" },
  modules: { backgroundColor: "#fff7ed", borderWidth: 1, borderColor: "rgba(255,214,168,0.5)" },
  balance: { fontSize: 12, fontWeight: "700", color: "#101828" },
  dot: { position: "absolute", top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF6A00", borderWidth: 1, borderColor: "#fff" },
  popover: { position: "absolute", right: 12, width: 320, borderRadius: 16, overflow: "hidden", backgroundColor: "#fff", boxShadow: "0px 25px 50px -12px rgba(0,0,0,0.35)" },
  popHead: { flexDirection: "row", alignItems: "center", gap: 8, padding: 16, backgroundColor: "#f9fafb", borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  popTitle: { fontSize: 16, fontWeight: "700", color: "#101828" },
  popBadge: { fontSize: 10, fontWeight: "600", color: "#e7000b", backgroundColor: "#ffe2e2", paddingHorizontal: 8, paddingVertical: 1, borderRadius: 8, overflow: "hidden" },
  popAll: { fontSize: 12, fontWeight: "700", color: "#e7000b" },
  popRow: { flexDirection: "row", gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: "#f9fafb" },
  popIcon: { marginTop: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: "#ffe2e2", alignItems: "center", justifyContent: "center" },
  popRowTop: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  popRowTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: "#101828" },
  popTime: { fontSize: 10, color: "#99a1af" },
  popText: { fontSize: 12, lineHeight: 19, color: "#6a7282" },
  popEmpty: { padding: 32, alignItems: "center", gap: 8 },
  popEmptyText: { fontSize: 12, fontWeight: "500", color: "#99a1af" },
});
