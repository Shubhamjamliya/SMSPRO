// Bell with the unread count, in the corner of the booking pages (web NotificationBell).
import { router, useFocusEffect } from "expo-router";
import { Bell } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { Text } from "../ui";
import { H } from "./ui";

export default function HsBell() {
  const [unread, setUnread] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      hs.getNotifications().then((res) => live && setUnread(res?.unreadCount || 0)).catch(() => {});
      return () => {
        live = false;
      };
    }, []),
  );
  return (
    <Pressable accessibilityLabel="Notifications" hitSlop={6} onPress={() => router.push("/services/notifications")} style={styles.bell}>
      <Bell size={14} color={H.text} />
      {unread > 0 ? <View style={styles.badge}><Text style={{ fontSize: 9, lineHeight: 12, fontWeight: "700", color: "#fff" }}>{unread > 9 ? "9+" : unread}</Text></View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: H.card },
  badge: { position: "absolute", top: -2, right: -2, minWidth: 14, height: 14, paddingHorizontal: 3, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: H.red },
});
