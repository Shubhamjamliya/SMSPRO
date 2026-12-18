// Web construction/user/pages/Notifications.jsx: the shared inbox in the Construction and AMC look.
import { Bell, BellOff, ChevronRight, HardHat, Trash2, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { flavorByKey } from "../../api/construction";
import { Bones, ConPage, DarkButton, EmptyState, PAD, plural, PRIMARY, S } from "../../components/construction/ui";
import { Text } from "../../components/ui";
import { useUserNotifications } from "../../context/UserNotificationContext";
import { goTo, useAppBack } from "../../navigation/back";
import { openLink } from "../../navigation/links";

function ago(value) {
  const ms = new Date(value || "").getTime();
  if (Number.isNaN(ms)) return "";
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const isOurs = (item) => item.category === "construction";
const hasLink = (link) => /^https?:\/\//i.test(link) || (/^\/(?!\/)/.test(link) && !/[\\\s]/.test(link));

export default function NotificationsScreen({ flavorKey }) {
  const flavor = flavorByKey(flavorKey);
  const insets = useSafeAreaInsets();
  const back = useAppBack();
  const [filter, setFilter] = useState("all");
  const { items, unreadCount, inboxLoading, refreshInbox, markAsRead, dismiss, dismissAll } = useUserNotifications();
  useEffect(() => {
    refreshInbox(100);
  }, [refreshInbox]);

  const ours = items.filter(isOurs);
  const mixed = ours.length > 0 && ours.length < items.length;
  const rows = mixed && filter === "construction" ? ours : items;
  const first = inboxLoading && !items.length;
  const open = (item) => {
    if (!item.read) markAsRead(item.id);
    if (hasLink(item.link)) openLink(item.link);
  };

  const body = first ? (
    <View style={{ padding: 16 }}><Bones height={80} gap={10} radius={24} /></View>
  ) : (
    <FlatList
      data={rows}
      keyExtractor={(item) => item.id}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={inboxLoading} onRefresh={() => refreshInbox(100)} colors={[PRIMARY]} />}
      contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: 16, paddingBottom: insets.bottom + 24, gap: 10 }}
      ListHeaderComponent={
        mixed ? (
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 2 }}>
            {[["all", `All (${items.length})`], ["construction", `Construction (${ours.length})`]].map(([key, label]) => {
              const on = filter === key;
              return (
                <Pressable key={`${key}-${on}`} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={6} onPress={() => setFilter(key)} style={[styles.chip, on && { backgroundColor: S[900], borderColor: S[900] }]}>
                  <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: on ? "#fff" : S[600] }}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null
      }
      ListEmptyComponent={
        <EmptyState
          icon={BellOff}
          title="No notifications yet"
          detail="Site visit updates, quotations, milestone progress, and important announcements will show up here."
          action={<DarkButton title="Back to home" onPress={() => goTo(flavor.home)} style={{ borderRadius: 14, paddingVertical: 8 }} />}
        />
      }
      renderItem={({ item }) => <Item item={item} onPress={() => open(item)} onDismiss={() => dismiss(item.id)} />}
    />
  );

  return (
    <ConPage
      title="Notifications"
      subtitle={first ? "Loading…" : unreadCount > 0 ? `${unreadCount} unread` : items.length ? plural(items.length, "notification") : "All caught up"}
      onBack={back}
      nav={false}
      list={body}
      right={
        items.length ? (
          <Pressable accessibilityRole="button" hitSlop={6} onPress={dismissAll} style={styles.clear}>
            <Trash2 size={14} color={S[600]} />
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[600] }}>Clear all</Text>
          </Pressable>
        ) : null
      }
    />
  );
}

function Item({ item, onPress, onDismiss }) {
  const ours = isOurs(item);
  const Icon = ours ? HardHat : Bell;
  return (
    <Pressable key={String(item.read)} accessibilityRole="button" onPress={onPress} style={[styles.item, !item.read && { borderColor: "rgba(255,210,48,0.9)", backgroundColor: "#fffdf7" }]}>
      <View style={[styles.icon, { backgroundColor: ours ? "#fef3c6" : S[100] }]}>
        <Icon size={18} color={ours ? "#bb4d00" : S[600]} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
            {item.read ? null : <View accessibilityLabel="Unread" style={styles.unread} />}
            <Text heading numberOfLines={2} style={{ flex: 1, fontSize: 14, lineHeight: 19.25, fontWeight: "800", color: S[900] }}>{item.title}</Text>
          </View>
          <Text style={{ fontSize: 11, lineHeight: 20, fontWeight: "500", color: S[400] }}>{ago(item.createdAt)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" hitSlop={10} onPress={onDismiss} style={{ padding: 4, marginLeft: -4 }}>
            <X size={14} color={S[400]} />
          </Pressable>
        </View>
        {item.message ? <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: S[600] }}>{item.message}</Text> : null}
        {hasLink(item.link) ? (
          <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "800", color: "#bb4d00" }}>View details</Text>
            <ChevronRight size={14} color="#bb4d00" />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: 999, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 4 },
  clear: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 10, paddingVertical: 6 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 14 },
  icon: { marginTop: 2, width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  unread: { marginTop: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: "#fe9a00" },
});
