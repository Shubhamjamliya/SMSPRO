// Port of Frontend/src/modules/DeliveryV2/pages/NotificationsV2.jsx: the delivery notification
// inbox (GET /food/notifications/inbox) with mark-as-read and clear all. Pushes received while the
// app is open are added to the same server inbox by the backend.
import { router } from "expo-router";
import { Bell, Clock, Trash2 } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { dismissAllNotifications, getInbox, markNotificationRead } from "../api/delivery";
import { Page, SLATE, Text, useLoad } from "../components/kit";
import { colors } from "../theme/tokens";

const ACCENT = "#EB590E";

const timeLabel = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
};

const normalize = (rows = []) =>
  (Array.isArray(rows) ? rows : []).map((item, i) => ({
    id: String(item?._id || item?.id || `n-${i}`),
    title: String(item?.title || "Notification").trim(),
    message: String(item?.message || item?.body || "").trim(),
    read: Boolean(item?.isRead ?? item?.read),
    createdAt: item?.createdAt || item?.updatedAt,
  }));

export default function NotificationsScreen() {
  const { data, setData, loading, refreshing, refresh } = useLoad(async () => {
    const res = await getInbox();
    return { items: normalize(res?.items), unread: Number(res?.unreadCount || 0) };
  }, [], { initial: { items: [], unread: 0 } });
  const items = data?.items || [];
  const unread = items.filter((i) => !i.read).length;

  const markRead = (id) => {
    const item = items.find((i) => i.id === id);
    if (!item || item.read) return;
    setData((prev) => ({ ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, read: true } : i)) }));
    markNotificationRead(id).catch(() => {});
  };

  const clearAll = () => {
    setData({ items: [], unread: 0 });
    dismissAllNotifications().catch(() => refresh());
  };

  return (
    <Page
      title="Notifications"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/profile"))}
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {unread > 0 ? (
            <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}>
              <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>{unread}</Text>
            </View>
          ) : null}
          {items.length ? (
            <Pressable onPress={clearAll} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }} accessibilityLabel="Clear all">
              <Trash2 size={16} color="#DC2626" />
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#DC2626" }}>Clear all</Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      {loading && !items.length ? (
        <Text style={{ textAlign: "center", color: SLATE[600], paddingVertical: 48 }}>Loading notifications...</Text>
      ) : !items.length ? (
        <View style={{ alignItems: "center", paddingVertical: 48, gap: 12 }}>
          <Bell size={32} color={SLATE[300]} />
          <Text style={{ color: SLATE[600] }}>No notifications</Text>
        </View>
      ) : (
        items.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => markRead(item.id)}
            style={{ borderWidth: 1, borderColor: item.read ? SLATE[200] : "#FECACA", backgroundColor: item.read ? "#fff" : "rgba(254,242,242,0.5)", borderRadius: 10, padding: 12, marginBottom: 8 }}
          >
            <Text style={{ fontSize: 14, fontWeight: "500" }}>{item.title}</Text>
            <Text style={{ fontSize: 14, color: SLATE[700], marginTop: 2 }}>{item.message || "Delivery notification"}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
              <Clock size={13} color={SLATE[500]} />
              <Text style={{ fontSize: 12, color: SLATE[500] }}>{timeLabel(item.createdAt)}</Text>
            </View>
          </Pressable>
        ))
      )}
      {!items.length ? null : <Text style={{ textAlign: "center", fontSize: 11, color: colors.muted, marginTop: 8 }}>Tap a notification to mark it as read</Text>}
    </Page>
  );
}
