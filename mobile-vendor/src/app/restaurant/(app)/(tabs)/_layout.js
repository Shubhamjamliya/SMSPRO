// Restaurant bottom tabs: Orders, Menu, Finance, More.
import { Tabs } from "expo-router";
import { IndianRupee, Menu, ShoppingBag, UtensilsCrossed } from "lucide-react-native";
import { useRoleTheme } from "../../../../components/kit";

export default function RestaurantTabs() {
  const theme = useRoleTheme();
  const icon = (Icon) => {
    const TabIcon = ({ color, size }) => <Icon color={color} size={size} />;
    return TabIcon;
  };
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.primary }}>
      <Tabs.Screen name="index" options={{ title: "Orders", tabBarIcon: icon(ShoppingBag) }} />
      <Tabs.Screen name="menu" options={{ title: "Menu", tabBarIcon: icon(UtensilsCrossed) }} />
      <Tabs.Screen name="finance" options={{ title: "Finance", tabBarIcon: icon(IndianRupee) }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon(Menu) }} />
    </Tabs>
  );
}
