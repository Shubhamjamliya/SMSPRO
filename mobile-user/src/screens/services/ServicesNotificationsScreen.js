// Web Notifications (/services/notifications) of the Home Services module.
import { router } from "expo-router";
import { Bell, Trash2, X } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { useAction, useLoad } from "../../components/kit";
import { Bones, H, HsButton, HsHeader, idOf, LoadError } from "../../components/services/ui";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { AppImage, Dialog, Screen, Text, toast } from "../../components/ui";
import useHsCart from "./useHsCart";

const PAGE = 20;
const FILTERS = [
  ["all", "All"],
  ["jobs", "Bookings", ["booking_", "job_", "worker_", "visit_", "work_", "journey_", "vendor_"]],
  ["payments", "Payments", ["payment_", "refund_", "wallet_"]],
];
const LOOKS = [
  [["payment", "refund", "wallet"], "💰", "#10B981"],
  [["booking", "job", "work", "visit", "journey", "vendor", "scrap"], "📋", "#3B82F6"],
  [["alert", "general"], "🔔", H.brand],
];
const has = (type, words) => words.some((w) => String(type || "").toLowerCase().includes(w));
const lookOf = (type) => LOOKS.find(([words]) => has(type, words)) || [null, "📢", "#6B7280"];
const pictureOf = (n) => n.imageUrl || n.image || n.data?.imageUrl || n.data?.image;
const timeOf = (n) => (n.createdAt ? new Date(n.createdAt).toLocaleString("en-IN") : "");
const bookingOf = (n) => (n.bookingId ? idOf(n.bookingId) : n.action === "view_booking" || n.relatedType === "booking" ? idOf(n.relatedId) : "");

function Row({ n, onPress }) {
  const [, emoji, color] = lookOf(n.type);
  const picture = pictureOf(n);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, !n.isRead && { borderLeftWidth: 3.5, borderLeftColor: color }, pressed && { opacity: 0.85 }]}>
      <View style={[styles.emoji, { backgroundColor: `${color}15` }]}><Text style={{ fontSize: 13, lineHeight: 19 }}>{emoji}</Text></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 15, fontWeight: n.isRead ? "600" : "700", color: H.text }}>{n.title}</Text>
          {n.isRead ? null : <View style={styles.unread} />}
        </View>
        <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 11, lineHeight: 15, fontWeight: "500", color: H.sub }}>{n.message}</Text>
        <Text style={{ marginTop: 6, fontSize: 9, lineHeight: 13, fontWeight: "700", color: H.muted }}>{timeOf(n)}</Text>
      </View>
      {picture ? <AppImage src={picture} width={41} placeholderType="none" style={styles.thumb} /> : null}
    </Pressable>
  );
}

function Details({ n, busy, onClose, onOpen }) {
  const [shown, setShown] = useState(n);
  if (n && n !== shown) setShown(n);
  const v = n || shown;
  return (
    <Dialog visible={Boolean(n)} onClose={onClose} style={styles.dialog}>
      {v ? (
        <>
          <View style={styles.dialogHead}>
            <Text heading style={{ flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: "600", color: H.text }}>Notification Details</Text>
            <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose}><X size={14} color={H.sub} /></Pressable>
          </View>
          <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 11, padding: 15 }}>
            {pictureOf(v) ? <AppImage src={pictureOf(v)} width={340} contentFit="contain" placeholderType="none" style={styles.picture} /> : null}
            <View>
              <Text heading style={{ fontSize: 13, lineHeight: 18, fontWeight: "600", color: H.text }}>{v.title}</Text>
              <Text style={{ marginTop: 4, fontSize: 10, lineHeight: 15, fontWeight: "700", color: H.muted }}>{timeOf(v)}</Text>
            </View>
            <Text style={styles.message}>{v.message}</Text>
            {v.actionUrl || bookingOf(v) || v.action === "view_wallet" ? <HsButton title="View Related Page" busy={busy} onPress={() => onOpen(v)} style={{ height: 34, borderRadius: 8 }} textStyle={{ fontSize: 11.5 }} /> : null}
          </ScrollView>
        </>
      ) : null}
    </Dialog>
  );
}

export default function ServicesNotificationsScreen() {
  useHsCart(); // fills the cart badge of the nav bar
  const { data, setData, loading, refreshing, refresh, error } = useLoad(async () => {
    const res = await hs.getNotifications({ page: 1, limit: PAGE });
    return { rows: res?.data || [], page: 1, pages: res?.pagination?.pages || 1 };
  });
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [asking, setAsking] = useState(false);
  const [busy, run] = useAction();
  const all = data?.rows || [];
  const words = FILTERS.find(([id]) => id === filter)[2];
  const rows = words ? all.filter((n) => has(n.type, words)) : all;
  const patch = (fn) => setData((d) => ({ ...d, rows: fn(d.rows) }));

  const follow = (n) => run(async () => {
    const booking = bookingOf(n);
    if (n.actionUrl) {
      if (/^https?:\/\//i.test(n.actionUrl)) await Linking.openURL(n.actionUrl);
    } else if (booking) {
      const res = await hs.getBooking(booking);
      if (!res?.data) throw new Error("Booking not found");
      router.push(`/services/booking/${booking}`);
    } else if (n.action === "view_wallet") router.push("/wallet?from=services");
    setSelected(null);
  }, { errorFallback: "Booking not found" });

  const press = (n) => {
    if (!n.isRead) {
      hs.markNotificationRead(idOf(n))
        .then(() => patch((list) => list.map((x) => (idOf(x) === idOf(n) ? { ...x, isRead: true } : x))))
        .catch(() => {});
    }
    if (!pictureOf(n) && (bookingOf(n) || n.action === "view_wallet")) follow(n);
    else setSelected(n);
  };
  const readAll = () => run(async () => {
    await hs.markAllNotificationsRead();
    patch((list) => list.map((n) => ({ ...n, isRead: true })));
  }, { success: "All marked as read", errorFallback: "Failed to mark all as read" });
  const clear = () => run(async () => {
    await hs.clearNotifications();
    setData({ rows: [], page: 1, pages: 1 });
    toast.success("All notifications cleared");
  }, { errorFallback: "Failed to clear" }).finally(() => setAsking(false));
  const more = () => {
    if (!data || busy || data.page >= data.pages) return;
    run(async () => {
      const page = data.page + 1;
      const res = await hs.getNotifications({ page, limit: PAGE });
      setData((d) => {
        const known = new Set(d.rows.map(idOf));
        return { rows: [...d.rows, ...(res?.data || []).filter((n) => !known.has(idOf(n)))], page, pages: res?.pagination?.pages || d.pages };
      });
    });
  };

  const head = (
    <>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 9 }}>
        {FILTERS.map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: filter === id }} onPress={() => setFilter(id)} style={[styles.tab, filter === id && { borderColor: H.brand, backgroundColor: H.brand }]}>
            <Text style={{ fontSize: 11.5, lineHeight: 15, fontWeight: "700", color: filter === id ? "#fff" : H.text }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {all.length ? (
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 11, marginTop: 7, marginBottom: 2 }}>
          <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={readAll}><Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", color: H.sub }}>Mark All as Read</Text></Pressable>
          <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => setAsking(true)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Trash2 size={11} color={H.brand} />
            <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", color: H.brand }}>Clear All</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );

  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="Notifications" box={0} size={13} compact />
      {error && !data ? <LoadError text="Could not load notifications." onRetry={refresh} /> : (
        <FlatList
          data={rows}
          keyExtractor={idOf}
          renderItem={({ item }) => <Row n={item} onPress={() => press(item)} />}
          ListHeaderComponent={head}
          ListEmptyComponent={loading && !data ? <Bones style={{ padding: 0 }} shapes={[["100%", 74, 8], ["100%", 74, 8], ["100%", 74, 8]]} /> : (
            <View style={styles.empty}>
              <Bell size={45} color={H.muted} style={{ marginBottom: 11 }} />
              <Text style={{ marginBottom: 4, fontSize: 13, lineHeight: 19, fontWeight: "700", color: H.text }}>No notifications</Text>
              <Text style={{ fontSize: 11, lineHeight: 15, fontWeight: "500", color: H.sub }}>You&apos;re all caught up!</Text>
            </View>
          )}
          contentContainerStyle={{ gap: 9, paddingHorizontal: 13, paddingTop: 15, paddingBottom: NAV_CLEARANCE }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}
          onEndReached={more}
          onEndReachedThreshold={0.4}
        />
      )}
      <Details n={selected} busy={busy} onClose={() => setSelected(null)} onOpen={follow} />
      <Dialog visible={asking} onClose={() => setAsking(false)} style={[styles.dialog, { maxWidth: 384, alignItems: "center", padding: 19 }]}>
        <View style={styles.bin}><Trash2 size={19} color="#fb2c36" /></View>
        <Text heading style={{ fontSize: 13, lineHeight: 19, fontWeight: "600", color: H.text }}>Clear All Notifications?</Text>
        <Text style={{ marginTop: 4, marginBottom: 19, fontSize: 11.5, lineHeight: 15, fontWeight: "500", color: H.sub }}>This action cannot be undone.</Text>
        <View style={{ flexDirection: "row", gap: 9 }}>
          <HsButton title="Cancel" color="#f3f4f6" onPress={() => setAsking(false)} style={styles.choice} textStyle={{ fontSize: 11.5, color: H.sub }} />
          <HsButton title="Yes, Clear All" color="#fb2c36" busy={busy} onPress={clear} style={styles.choice} textStyle={{ fontSize: 11.5 }} />
        </View>
      </Dialog>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tab: { paddingHorizontal: 13, paddingVertical: 5.5, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  card: { flexDirection: "row", gap: 11, padding: 11, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  emoji: { width: 30, height: 30, marginTop: 2, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  unread: { width: 7.5, height: 7.5, marginTop: 4, borderRadius: 4, backgroundColor: "#ff6900" },
  thumb: { width: 41, height: 41, borderRadius: 8, borderWidth: 1, borderColor: H.border },
  empty: { alignItems: "center", marginTop: 0, padding: 22, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  dialog: { padding: 0, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", overflow: "hidden" },
  dialogHead: { flexDirection: "row", alignItems: "center", padding: 13, borderBottomWidth: 1, borderBottomColor: H.border, backgroundColor: "#fcfcfd" },
  picture: { width: "100%", height: 220, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#f9fafb" },
  message: { padding: 11, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#f9fafb", fontSize: 11.5, lineHeight: 18, fontWeight: "500", color: H.sub },
  bin: { width: 37, height: 37, marginBottom: 11, borderRadius: 8, borderWidth: 1, borderColor: "#FDCFD1", backgroundColor: "#FEEAEB", alignItems: "center", justifyContent: "center" },
  choice: { flex: 1, height: 33, paddingHorizontal: 8, borderRadius: 8 },
});
