// Web DeliveryHomeV2 bottom <nav>: Feed, Pocket, History, Profile, active tab in an orange-50 pill,
// padded by the bottom safe area so it sits above the Android system navigation bar.
import { router, Tabs } from "expo-router";
import { History, LayoutGrid, User, Wallet } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../../components/kit";
import { SLATE, colors } from "../../../theme/tokens";

const ITEMS = {
  feed: { label: "Feed", Icon: LayoutGrid },
  pocket: { label: "Pocket", Icon: Wallet },
  history: { label: "History", Icon: History },
  profile: { label: "Profile", Icon: User },
};

// expo-router's custom tabBar gets `state` but not always `navigation`, so switch tabs through the router.
function DeliveryTabBar({ state }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(12, insets.bottom + 4) }]}>
      {state.routes.map((route, index) => {
        const item = ITEMS[route.name];
        if (!item) return null;
        const active = state.index === index;
        const { Icon } = item;
        const onPress = () => {
          if (!active) router.navigate(`/${route.name}`);
        };
        return (
          <Pressable key={route.key} onPress={onPress} style={[styles.item, active && styles.itemOn]} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={item.label}>
            <Icon size={20} color={active ? colors.primary : SLATE[400]} strokeWidth={active ? 2.5 : 2} />
            <Text style={{ fontSize: 10, fontWeight: active ? "700" : "500", color: active ? colors.primary : SLATE[400] }}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <DeliveryTabBar {...props} />}>
      <Tabs.Screen name="feed" />
      <Tabs.Screen name="pocket" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingTop: 8,
    backgroundColor: "rgba(255,255,255,0.97)",
    borderTopWidth: 1,
    borderTopColor: SLATE[200],
    boxShadow: "0px -8px 24px rgba(15,23,42,0.06)",
  },
  item: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: 12 },
  itemOn: { backgroundColor: "#FFF7ED" },
});
